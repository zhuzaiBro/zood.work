"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  CodeOutlined,
  DownOutlined,
  LeftOutlined,
  LockOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PaperClipOutlined,
  PlayCircleFilled,
  ReadOutlined,
  RightOutlined,
} from "@ant-design/icons";
import styles from "@/app/learn/player.module.css";
import dynamic from "next/dynamic";
import { browserSession } from "@/lib/auth/session";
import { firstBufferedFrame, readBookmark, resumePosition, type CourseProgress } from "@/lib/learn/courseProgress";
import { playbackWatchdog, preferNativeHls } from "@/lib/learn/playback";
import { platformRequest } from "@/lib/platform/client";
import type { NoteDraft } from "@/lib/learn/courseNotes";
import {
  initialLessonId,
  lessonAccess,
  planCourseLoad,
  type CourseLoadState,
} from "@/lib/learn/courseLoadPlan";
import { useAuth } from "@/hooks/useAuth";
import { videoApiUrl } from "@/lib/videoApi";
import CoursePlayerLoading from "@/app/learn/loading";
import { extractLessonCodeExamples } from "@/lib/lessonCodeExamples";
import {
  hasLessonDocument,
  isDocumentOnlyLesson,
} from "@/lib/lessonContent";

const CodeBlock = dynamic(() => import("@/components/CodeBlock"));
const CourseNotes = dynamic(() => import("@/components/CourseNotes"), {
  loading: () => <div role="status" className="p-4 text-sm text-slate-500">正在加载笔记和讨论…</div>,
});
const LessonMarkdown = dynamic(() => import("@/components/LessonMarkdown"));
const LessonDocumentViewer = dynamic(() => import("@/components/LessonDocumentViewer"), {
  loading: () => <div role="status" className="p-5 text-sm text-slate-500">正在加载讲义…</div>,
});

type PlaybackAttempt = {
  number: number;
  play: boolean;
  directOpening?: boolean;
  muted?: boolean;
};

type PlaybackStatus = "loading" | "buffering" | "ready" | { error: string };

function VideoFeedback({ status, reload }: {
  status: Exclude<PlaybackStatus, "ready">;
  reload: () => void;
}) {
  const [slow, setSlow] = useState(false);
  const error = typeof status === "object" ? status.error : null;
  useEffect(() => {
    if (error) return;
    const timer = window.setTimeout(() => setSlow(true), 6000);
    return () => window.clearTimeout(timer);
  }, [error]);

  return (
    <div className={styles.feedback} data-phase={typeof status === "object" ? "error" : status} role="status" aria-live="polite">
      {!error && <span className={styles.spinner} aria-hidden />}
      <div className={styles.message}>
        {error || (slow ? "加载时间较长，可继续等待" : status === "loading" ? "正在加载视频" : "正在缓冲")}
        {(slow || error) && (
          <button type="button" onClick={reload} className="pointer-events-auto px-3 py-2 font-semibold text-white underline underline-offset-4">
            重新加载
          </button>
        )}
      </div>
    </div>
  );
}

interface Lesson {
  id: string;
  title: string;
  description?: string | null;
  duration?: string;
  durationSeconds?: number;
  isFree: boolean;
  hasVideo?: boolean;
  hasDocument?: boolean;
  isLocked: boolean;
  coursewareName?: string | null;
  coursewareUrl?: string | null;
  contentHtml?: string | null;
  contentMarkdown?: string | null;
  videoUrl?: string | null;
  videoId?: string | null; // 外部 Video Manager API 的视频 ID
  accessReason?: "login" | "purchase" | null;
}

interface Chapter {
  id: string;
  title: string;
  lessons: Lesson[];
}

interface CourseDetail {
  id: string;
  title: string;
  description?: string | null;
  coverImageUrl?: string | null;
  tags?: string[];
  price: number;
  isFree: boolean;
  hasAccess: boolean;
  accessSource?: "free" | "admin" | "enrollment" | "none";
  status: string;
  createdAt?: string | null;
}

interface CoursePlayerProps {
  courseId?: string;
  courseTitle?: string;
  requestedLessonId?: string;
  openNotes?: boolean;
}

interface LocalLessonProgress {
  courseId?: string;
  lessonId: string;
  videoId?: string;
  currentSeconds: number;
  durationSeconds?: number;
  updatedAt: string;
}

const progressStorageKey = (courseId: string, owner: string) =>
  `zood.lesson-progress.${courseId}.${owner || "guest"}`;

async function fetchProgress(courseId: string, token: string, lessonId?: string) {
  const params = new URLSearchParams({ courseId });
  if (lessonId) params.set("lessonId", lessonId);
  try {
    return await platformRequest<CourseProgress>(`/api/platform/me/progress?${params}`, { token });
  } catch {
    // Keep the same-origin fallback for networks that block the API host.
    try {
      const response = await fetch(`/api/learning/progress?${params}`, { cache: "no-store" });
      return response.ok ? await response.json() as CourseProgress : null;
    } catch {
      return null;
    }
  }
}

const formatLessonDuration = (seconds: number | null): string | undefined => {
  if (!seconds || seconds <= 0) return undefined;

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  }

  return `${minutes}:${secs.toString().padStart(2, "0")}`;
};

const lessonDuration = (lesson: Lesson) =>
  lesson.duration || formatLessonDuration(lesson.durationSeconds ?? null);

const fetchCourseFromPlatform = async (
  targetCourseId: string,
  token: string | null,
): Promise<{ course: CourseDetail; chapters: Chapter[] }> => {
  return platformRequest<{ course: CourseDetail; chapters: Chapter[] }>(
    `/api/platform/courses/${targetCourseId}?view=player`,
    { token, cache: "no-store" },
  );
};

const fetchFirstPublishedCourseFromPlatform = async (
  token: string | null,
): Promise<{ course: CourseDetail; chapters: Chapter[] } | null> => {
  const { courses } = await platformRequest<{ courses: Array<{ id: string }> }>(
    "/api/platform/courses?status=published",
    token ? { token, cache: "no-store" } : {},
  );
  const firstCourse = courses?.[0];
  if (!firstCourse?.id) return null;
  return fetchCourseFromPlatform(firstCourse.id, token);
};

export default function CoursePlayer({
  courseId,
  courseTitle,
  requestedLessonId,
  openNotes,
}: CoursePlayerProps) {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [activeTab, setActiveTab] = useState(openNotes ? "notes" : "catalog");
  const noteDrafts = useRef(new Map<string, NoteDraft>());
  const [selectedChapter, setSelectedChapter] = useState<string>("all");
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(
    new Set()
  );
  const [currentLesson, setCurrentLesson] = useState<Lesson | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [learningWorkspaceTab, setLearningWorkspaceTab] = useState("courseware");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [purchasePhone, setPurchasePhone] = useState("");
  const [purchaseWechat, setPurchaseWechat] = useState("");
  const [purchaseNote, setPurchaseNote] = useState("");
  const [purchaseError, setPurchaseError] = useState("");
  const [purchaseSuccess, setPurchaseSuccess] = useState("");
  const [isSubmittingPurchase, setIsSubmittingPurchase] = useState(false);

  // 视频播放器相关状态
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerAnchorRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [isMiniPlayer, setIsMiniPlayer] = useState(false);
  const [miniPlayerDismissed, setMiniPlayerDismissed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playerStatus, setPlayerStatus] = useState<PlaybackStatus>("loading");
  const [canStartVideo, setCanStartVideo] = useState(false);
  const [attempt, setAttempt] = useState<PlaybackAttempt>({ number: 0, play: false });
  const startPlayback = useRef<(() => void) | null>(null);
  const appliedCourseLoadRef = useRef<CourseLoadState | null>(null);
  const courseRequestRef = useRef<{
    key: string;
    owner: string;
    progress: Promise<CourseProgress | null>;
    promise: Promise<{ course: CourseDetail; chapters?: Chapter[] } | null>;
  } | null>(null);
  const [owner, setOwner] = useState("");
  const localPositions = useRef(new Map<string, LocalLessonProgress>());
  const pendingResumeTimeRef = useRef(0);
  const lessonSelectionRef = useRef(0);

  const tabs = [
    { id: "catalog", label: "课程目录" },
    { id: "notes", label: "笔记/讨论" },
    { id: "details", label: "课程详情" },
  ];

  const isPaidCourse = Boolean(course && !course.isFree);
  const hasCourseAccess = Boolean(course?.hasAccess);
  const shouldShowPurchaseButton = isAuthenticated && isPaidCourse && !hasCourseAccess;
  const accessBadgeText =
    course?.accessSource === "admin"
      ? "管理员预览"
      : course?.accessSource === "enrollment"
        ? "平台已开通"
        : "已开通";
  const coursePrice = Number(course?.price ?? 0);
  const loginRedirectPath = course && currentLesson
    ? `/learn?courseId=${course.id}&lessonId=${currentLesson.id}${activeTab === "notes" ? "&tab=notes" : ""}`
    : "/learn";
  const loginHref = `/login?redirect=${encodeURIComponent(loginRedirectPath)}`;
  const access = lessonAccess(currentLesson, course?.status === "published", Boolean(owner && (isAuthenticated || isAuthLoading)));
  const requiresLoginToWatch = access === "login" && !isAuthLoading;
  const codeExamples = useMemo(
    () => extractLessonCodeExamples(currentLesson?.contentMarkdown),
    [currentLesson?.contentMarkdown],
  );
  const isCurrentDocumentOnly = Boolean(
    currentLesson && isDocumentOnlyLesson(currentLesson),
  );
  const documentChapters = useMemo(
    () =>
      chapters
        .map((chapter) => ({
          id: chapter.id,
          title: chapter.title,
          lessons: chapter.lessons
            .filter((lesson) => hasLessonDocument(lesson))
            .map((lesson) => ({
              id: lesson.id,
              title: lesson.title,
              description: lesson.description,
              contentMarkdown: lesson.contentMarkdown?.trim() ?? "",
              isLocked: lesson.accessReason === "purchase",
              accessReason: (lesson.accessReason === "purchase"
                ? "purchase"
                : null) as "purchase" | null,
              coursewareName: lesson.coursewareName,
              coursewareUrl: lesson.coursewareUrl,
            })),
        }))
        .filter((chapter) => chapter.lessons.length > 0),
    [chapters],
  );
  const learningWorkspaceTabs = useMemo(() => {
    if (isCurrentDocumentOnly) return [];

    const tabs: { id: string; label: string }[] = [];

    if (currentLesson?.coursewareUrl) {
      tabs.push({ id: "courseware", label: "课件资料" });
    }

    if (codeExamples.length > 0) {
      tabs.push({ id: "code", label: `代码学习 (${codeExamples.length})` });
    }

    if (currentLesson?.contentMarkdown) {
      tabs.push({ id: "lesson", label: "课时讲义" });
    }

    return tabs;
  }, [
    codeExamples.length,
    currentLesson?.contentMarkdown,
    currentLesson?.coursewareUrl,
    isCurrentDocumentOnly,
  ]);

  const toggleChapter = (chapterId: string) => {
    const newExpanded = new Set(expandedChapters);
    if (newExpanded.has(chapterId)) {
      newExpanded.delete(chapterId);
    } else {
      newExpanded.add(chapterId);
    }
    setExpandedChapters(newExpanded);
  };

  const handleChapterFilterChange = (chapterId: string) => {
    setSelectedChapter(chapterId);
    if (chapterId !== "all") {
      setExpandedChapters(new Set([chapterId]));
    }
  };

  const flattenLessons = (chapterList: Chapter[]) =>
    chapterList.flatMap((chapter) => chapter.lessons);

  const findChapterIdByLessonId = (chapterList: Chapter[], lessonId: string) => {
    for (const chapter of chapterList) {
      if (chapter.lessons.some((lesson) => lesson.id === lessonId)) {
        return chapter.id;
      }
    }
    return null;
  };

  const expandChapterForLesson = (chapterList: Chapter[], lessonId: string) => {
    const chapterId = findChapterIdByLessonId(chapterList, lessonId) ?? chapterList[0]?.id;
    if (chapterId) {
      setSelectedChapter((filter) => filter === "all" ? filter : chapterId);
      setExpandedChapters(new Set([chapterId]));
    }
  };

  const getLocalProgress = (id: string, account: string, lessonId?: string) => {
    if (lessonId && localPositions.current.has(lessonId)) return localPositions.current.get(lessonId);
    try {
      const raw = localStorage.getItem(progressStorageKey(id, account));
      if (!raw) return null;
      const saved = JSON.parse(raw) as LocalLessonProgress;
      return !lessonId || lessonId === saved.lessonId ? saved : null;
    } catch {
      return null;
    }
  };

  const saveLocalProgress = (lesson: Lesson, seconds: number, durationSeconds?: number) => {
    if (!course) return;
    const payload: LocalLessonProgress = {
      courseId: course.id,
      lessonId: lesson.id,
      videoId: lesson.videoId ?? undefined,
      currentSeconds: Math.max(0, Math.floor(seconds)),
      durationSeconds: durationSeconds ? Math.floor(durationSeconds) : undefined,
      updatedAt: new Date().toISOString(),
    };
    if (courseRequestRef.current?.owner !== owner) return;
    localPositions.current.set(lesson.id, payload);
    try {
      localStorage.setItem(progressStorageKey(course.id, owner), JSON.stringify(payload));
    } catch {
      // Private browsing may disable storage. Keep the in-memory bookmark.
    }
  };

  const persistProgress = async (body: Record<string, unknown>) => {
    if (!owner || !course) return;
    try {
      const session = await browserSession();
      if (session?.user.id !== owner) return;
      await platformRequest("/api/platform/me/progress", {
        method: "POST",
        body: { courseId: course.id, ...body },
        token: session.access_token,
      });
    } catch {
      console.warn("进度暂未同步，已保留在本机");
    }
  };

  const applyResumeTime = (video: HTMLVideoElement) => {
    if (video.readyState < 1 || !Number.isFinite(video.duration)) return;
    const seconds = resumePosition(pendingResumeTimeRef.current, video.duration);
    pendingResumeTimeRef.current = 0;
    if (seconds && Math.abs(video.currentTime - seconds) > 0.5) {
      video.currentTime = firstBufferedFrame(seconds, video.buffered);
    }
  };

  const presentLesson = (lesson: Lesson, chapterList: Chapter[], seconds: number) => {
    pendingResumeTimeRef.current = resumePosition(seconds, lesson.durationSeconds);
    setCurrentLesson(lesson);
    setAttempt({ number: 0, play: false });
    expandChapterForLesson(chapterList, lesson.id);
    setIsPlaying(false);
    setCanStartVideo(false);
    setPlayerStatus("loading");
  };

  // The directory and video respond immediately. A late bookmark can never
  // replace a manual choice or seek after playback has begun.
  const openLesson = (
    lesson: Lesson,
    chapterList: Chapter[],
    id: string,
    initial = false,
  ) => {
    const selection = ++lessonSelectionRef.current;
    const request = courseRequestRef.current;
    const account = request?.owner ?? "";
    const local = getLocalProgress(id, account, initial ? undefined : lesson.id);
    const matchesLocal = local?.lessonId === lesson.id && local.videoId === (lesson.videoId ?? undefined);
    presentLesson(lesson, chapterList, matchesLocal ? local.currentSeconds : 0);
    if (!request || !account || (!initial && (!lesson.videoId || lesson.isLocked))) return;

    void readBookmark(request.progress, initial ? undefined : lesson.id, async (lessonId) => {
      if (selection !== lessonSelectionRef.current) return null;
      const session = await browserSession();
      return session?.user.id === account ? fetchProgress(id, session.access_token, lessonId) : null;
    }).then((bookmark) => {
      if (!bookmark || request !== courseRequestRef.current || selection !== lessonSelectionRef.current) return;
      if (local && Date.parse(local.updatedAt) >= Date.parse(bookmark.last_watched_at)) return;
      const target = flattenLessons(chapterList).find((item) => item.id === bookmark.lesson_id);
      if (!target || target.isLocked || (bookmark.video_id && target.videoId !== bookmark.video_id)) return;
      if (target.id !== lesson.id) {
        presentLesson(target, chapterList, bookmark.current_seconds);
        return;
      }
      pendingResumeTimeRef.current = resumePosition(bookmark.current_seconds, target.durationSeconds);
      const video = videoRef.current;
      if (video?.dataset.lesson === lesson.id && video.paused) applyResumeTime(video);
    }).catch(() => { /* Local progress remains usable when offline. */ });
  };

  const selectLessonById = (lessonId: string) => {
    const lesson = flattenLessons(chapters).find((item) => item.id === lessonId);
    if (lesson) handleLessonClick(lesson);
  };

  const handleLessonClick = (lesson: Lesson) => {
    const stage = stageRef.current;
    if (stage && stage.getBoundingClientRect().top < 80) stage.scrollIntoView({ block: "start" });
    if (!course) return;
    if (lesson.id === currentLesson?.id && !lesson.isLocked) {
      lessonSelectionRef.current++;
      return;
    }

    openLesson(lesson, chapters, course.id);
    if (lesson.isLocked || lesson.accessReason) {
      if (lesson.accessReason === "purchase" && shouldShowPurchaseButton) handleOpenPurchaseModal();
      return;
    }

    // A PDF attached to a video is not a document-only lesson. Opening the
    // video must not overwrite a saved playback position with zero.
    if (isDocumentOnlyLesson(lesson)) {
      saveLocalProgress(lesson, 0);
      void persistProgress({ lessonId: lesson.id, currentSeconds: 0, watchSeconds: 0 });
    }
  };

  const resetPurchaseForm = () => {
    setPurchasePhone("");
    setPurchaseWechat("");
    setPurchaseNote("");
    setPurchaseError("");
    setPurchaseSuccess("");
  };

  const handleOpenPurchaseModal = () => {
    setPurchaseModalOpen(true);
    setPurchaseError("");
    setPurchaseSuccess("");
  };

  const handleClosePurchaseModal = () => {
    if (isSubmittingPurchase) return;
    setPurchaseModalOpen(false);
    resetPurchaseForm();
  };

  const handleSubmitPurchaseRequest = async () => {
    const phone = purchasePhone.trim();
    const wechat = purchaseWechat.trim();

    if (!course?.id) {
      setPurchaseError("课程信息还没有加载完成，请稍后再试");
      return;
    }

    if (!phone) {
      setPurchaseError("请填写手机号");
      return;
    }

    if (!wechat) {
      setPurchaseError("请填写微信号");
      return;
    }

    setIsSubmittingPurchase(true);
    setPurchaseError("");
    setPurchaseSuccess("");

    try {
      const response = await fetch("/api/course-purchase-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: course.id,
          phone,
          wechat,
          note: purchaseNote.trim() || null,
        }),
      });
      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(body.error || "提交失败，请稍后再试");
      }

      setPurchaseSuccess("提交成功，我会尽快通过微信或手机号联系你完成支付。");
      setPurchasePhone("");
      setPurchaseWechat("");
      setPurchaseNote("");
    } catch (error) {
      setPurchaseError(error instanceof Error ? error.message : "提交失败，请稍后再试");
    } finally {
      setIsSubmittingPurchase(false);
    }
  };

  // 格式化时间
  // 本地 session 足够直连一次课程接口。profile 未返回时也可以开始，
  // 成功后不再请求同源 /api/courses。文档目录先按本地进度画出，远端进度随后补齐。
  useEffect(() => {
    let active = true;
    let timeoutId: number | null = null;

    const fetchCourseViaApi = async (targetCourseId: string) => {
      const response = await fetch(`/api/courses/${targetCourseId}`, {
        cache: "no-store",
      });

      if (!response.ok) {
        let errorMessage = "获取课程失败";
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
          console.error("获取课程失败:", errorData);
        } catch (e) {
          console.error("解析错误响应失败:", e);
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      return (await response.json()) as {
        course: CourseDetail;
        chapters?: Chapter[];
      };
    };

    const fetchFirstCourseViaApi = async () => {
      let listResponse = await fetch("/api/courses/list?status=published");

      if (!listResponse.ok) {
        console.warn("获取已发布课程失败，尝试获取所有课程...");
        listResponse = await fetch("/api/courses/list");
      }

      if (!listResponse.ok) {
        const errorData = await listResponse.json();
        console.error("获取课程列表失败:", errorData);
        throw new Error(errorData.error || "获取课程列表失败");
      }

      const { courses } = await listResponse.json();
      const firstCourse = courses?.[0];
      if (!firstCourse?.id) return null;

      return fetchCourseViaApi(firstCourse.id);
    };

    const loadCoursePayload = async (requestedId: string, token: string | null) => {
      try {
        if (!requestedId) return await fetchFirstPublishedCourseFromPlatform(token);
        return await fetchCourseFromPlatform(requestedId, token);
      } catch (directError) {
        console.warn("直连课程接口失败，回退到同源 API:", directError);
        return requestedId
          ? await fetchCourseViaApi(requestedId)
          : await fetchFirstCourseViaApi();
      }
    };

    const fetchCourseData = async () => {
      const session = await browserSession();
      const token = session?.access_token ?? null;
      const account = session?.user.id ?? "";
      if (!active) return;

      const requestedId = courseId ?? "";
      const action = planCourseLoad({
        courseId: requestedId,
        hasSessionToken: Boolean(token),
        authLoading: isAuthLoading,
        loaded: courseRequestRef.current?.owner === account ? appliedCourseLoadRef.current : null,
      });
      if (action.type !== "fetch") return;

      const key = `${requestedId}:${action.mode}:${account}`;
      if (courseRequestRef.current?.key !== key) {
        const requestToken = action.mode === "auth" ? token : null;
        const promise = loadCoursePayload(requestedId, requestToken).catch((error) => {
          if (courseRequestRef.current?.key === key) courseRequestRef.current = null;
          throw error;
        });
        const progress = !requestToken ? Promise.resolve(null)
          : requestedId ? fetchProgress(requestedId, requestToken)
          : promise.then((data) => data ? fetchProgress(data.course.id, requestToken) : null, () => null);
        courseRequestRef.current = { key, owner: account, promise, progress };
      }
      const request = courseRequestRef.current;
      if (!request) return;

      if (!appliedCourseLoadRef.current) {
        setIsLoading(true);
        setError(null);
      }

      timeoutId = window.setTimeout(() => {
        if (!active) return;
        if (appliedCourseLoadRef.current?.courseId === requestedId) return;
        console.error("获取课程数据超时");
        setError("请求超时，请检查网络连接或稍后重试");
        setIsLoading(false);
      }, 10000);

      try {
        const data = await request.promise;
        if (!active || courseRequestRef.current?.key !== key) return;

        lessonSelectionRef.current++;
        if (!data?.course) {
          setCourse(null);
          setChapters([]);
          setIsLoading(false);
          return;
        }

        const loadedCourseId = data.course.id;
        localPositions.current.clear();
        setOwner(account);
        appliedCourseLoadRef.current = {
          courseId: requestedId,
          mode: action.mode,
          isFree: Boolean(data.course.isFree),
        };
        const nextChapters = data.chapters || [];
        setCourse(data.course);
        setChapters(nextChapters);
        setError(null);

        const local = getLocalProgress(loadedCourseId, account);
        const lessons = flattenLessons(nextChapters);
        const lessonId = initialLessonId(lessons.map((lesson) => lesson.id), local?.lessonId);
        const requested = lessons.find((lesson) => lesson.id === requestedLessonId);
        const saved = lessons.find((lesson) => lesson.id === lessonId);
        const trial = !account && saved?.isLocked && lessons.find((lesson) => lesson.isFree && lesson.videoId && !lesson.isLocked);
        const initial = requested || trial || saved;
        if (initial) openLesson(initial, nextChapters, loadedCourseId, !requested);
        else setCurrentLesson(null);
        setIsLoading(false);
      } catch (err: any) {
        if (!active) return;
        console.error("获取课程数据失败:", err);
        if (appliedCourseLoadRef.current?.courseId === requestedId) return;
        setError(err.message || "加载课程失败");
        setChapters([]);
        setIsLoading(false);
      } finally {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
      }
    };

    void fetchCourseData();

    return () => {
      active = false;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, requestedLessonId, user?.id, isAuthenticated, isAuthLoading]);

  useEffect(() => {
    const video = videoRef.current;
    const lesson = currentLesson;
    const videoId = lesson?.videoId;
    if (!video || !lesson || !videoId || (access !== "preview" && access !== "play")) return;

    const controller = new AbortController();
    const { signal } = controller;
    let hls: import("hls.js").default | undefined;
    let started = false;
    const fallback = attempt.number > 0;
    let wantsPlayback = attempt.play;
    let bufferTimer: number | undefined;
    let previewOpenedAt = 0;
    let nativeAttached = false;
    let waitingForMedia = false;
    const fail = (error: string, recoverable = true) => {
      if (signal.aborted) return;
      controller.abort();
      window.clearTimeout(bufferTimer);
      setCanStartVideo(false);
      setIsPlaying(false);
      if (recoverable && !fallback) {
        // A new element keeps late error/pause events from the old source
        // out of this attempt. Paid lessons request a fresh scoped URL.
        pendingResumeTimeRef.current ||= video.currentTime;
        setPlayerStatus("loading");
        setAttempt({ number: 1, play: wantsPlayback, directOpening: waitingForMedia, muted: video.muted });
      } else {
        video.pause();
        hls?.stopLoad();
        setPlayerStatus({ error });
      }
    };
    const watchdog = playbackWatchdog(
      signal,
      fallback,
      () => hls?.inFlightFragments.main.frag?.stats.loaded ?? 0,
      () => {
        // A WebView can defer media loading until a real user gesture.
        if (nativeAttached && video.paused && !wantsPlayback && video.networkState === 1) ready();
        else fail("视频加载超时");
      },
    );
    const ready = () => {
      watchdog.stop();
      window.clearTimeout(bufferTimer);
      setPlayerStatus("ready");
    };
    const watch = () => {
      if (!document.hidden) watchdog.start(waitingForMedia);
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) watchdog.stop();
      else if (video.readyState < 2 || (!video.paused && video.readyState < 3)) watch();
    }, { signal });
    const waiting = () => {
      if (video.paused) return;
      watch();
      window.clearTimeout(bufferTimer);
      bufferTimer = window.setTimeout(() => {
        if (!video.paused && video.readyState < 3) {
          setPlayerStatus((prev) => prev === "ready" ? "buffering" : prev);
        }
      }, 250);
    };
    video.addEventListener("waiting", waiting, { signal });
    video.addEventListener("playing", ready, { signal });
    // A paused preview is ready at its first frame. Once Play was tapped,
    // keep the indicator up until playback actually starts.
    const frameReady = () => {
      if (video.paused && video.readyState >= 2) ready();
    };
    video.addEventListener("loadeddata", frameReady, { signal });
    video.addEventListener("canplay", frameReady, { signal });
    video.addEventListener("seeked", frameReady, { signal });
    let lastTick = 0;
    let watched = 0;
    let lastSaved = 0;
    let lastPosition = -1;

    const save = (force = false) => {
      const position = Math.floor(video.currentTime);
      const now = Date.now();
      if (!started || position < 1 || !Number.isFinite(position)) return;
      if (!force && now - lastSaved < 10000) return;
      const watchSeconds = Math.floor(watched);
      if (lastPosition === position && !watchSeconds) return;
      watched -= watchSeconds;
      lastPosition = position;
      lastSaved = now;
      const durationSeconds = Number.isFinite(video.duration) ? video.duration : lesson.durationSeconds;
      saveLocalProgress(lesson, position, durationSeconds);
      // The media endpoint already meters each fragment, including native HLS.
      void persistProgress({
        lessonId: lesson.id, videoId, currentSeconds: position, durationSeconds,
        watchSeconds, segmentName: `lesson:${lesson.id}`,
      });
    };

    video.addEventListener("play", () => {
      lessonSelectionRef.current++;
      started = true;
      wantsPlayback = true;
      watch();
      if (video.readyState < 2) setPlayerStatus("loading");
      if (hls) {
        hls.config.maxBufferLength = 16;
        hls.config.maxMaxBufferLength = 30;
      }
      lastTick = Date.now();
      setIsPlaying(true);
    }, { signal });
    video.addEventListener("timeupdate", () => {
      if (video.paused || video.ended) return;
      if (!video.seeking && video.readyState >= 3 && video.currentTime > 0) watchdog.stop();
      const now = Date.now();
      if (lastTick) watched += Math.min(5, Math.max(0, (now - lastTick) / 1000));
      lastTick = now;
      save();
    }, { signal });
    const onPause = () => {
      if (video.error) return;
      wantsPlayback = false;
      lastTick = 0;
      setIsPlaying(false);
      ready();
      save(true);
    };
    video.addEventListener("pause", onPause, { signal });
    video.addEventListener("ended", onPause, { signal });
    video.addEventListener("seeking", () => {
      lessonSelectionRef.current++;
    }, { signal });
    let hlsStart = 0;
    video.addEventListener("loadedmetadata", () => {
      // HLS.js seeks when its fragment is buffered. An earlier seek from
      // loadedmetadata would suppress its timestamp adjustment.
      if (hlsStart && pendingResumeTimeRef.current === hlsStart) pendingResumeTimeRef.current = 0;
      else applyResumeTime(video);
    }, { signal });
    window.addEventListener("pagehide", () => save(true), { signal });

    const getPlayUrl = async () => {
      const base = videoApiUrl(`/api/videos/${videoId}`);
      if (access === "preview") return `${base}/preview/index.m3u8`;

      const session = await browserSession();
      if (signal.aborted) return;
      if (!session || session.user.id !== owner) return fail("请先登录后观看视频", false);
      const response = await fetch(`${base}/play`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
        signal,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.playUrl) {
        return fail(body.message || "获取播放地址失败", response.status >= 500 || response.status === 408);
      }
      return body.playUrl as string;
    };

    const play = () => {
      if (signal.aborted) return;
      // Refresh an expired direct preview URL within the user's gesture.
      if (previewOpenedAt && !video.currentTime && Date.now() - previewOpenedAt > 90_000) {
        previewOpenedAt = Date.now();
        video.load();
      }
      wantsPlayback = true;
      watch();
      if (video.readyState < 2) setPlayerStatus("loading");
      void video.play().catch((error) => {
        if (signal.aborted || error.name === "AbortError") return;
        if (error.name === "NotAllowedError") {
          wantsPlayback = false;
          setIsPlaying(false);
          ready();
        } else {
          fail("无法开始播放，请重试");
        }
      });
    };
    startPlayback.current = play;
    const attached = () => {
      if (signal.aborted) return;
      // Give the first fragment its own window after authorization / manifest loading.
      watchdog.stop();
      watch();
      setCanStartVideo(true);
      if (attempt.play) play();
    };
    const load = async () => {
      setIsPlaying(false);
      setCanStartVideo(false);
      setPlayerStatus("loading");
      if (attempt.muted) video.muted = true;
      watch();
      const native = Boolean(video.canPlayType("application/vnd.apple.mpegurl"));
      const useNative = preferNativeHls(
        native,
        Boolean(window.MediaSource || "ManagedMediaSource" in window),
        navigator.vendor?.startsWith("Apple") && !navigator.maxTouchPoints && !/Mobile/.test(navigator.userAgent),
        fallback,
      );
      const [playUrl, module] = await Promise.all([
        getPlayUrl(),
        useNative ? null : import("hls.js").catch(() => null),
      ]);
      if (signal.aborted || !playUrl) return;
      const source = new URL(playUrl, window.location.href);
      const useOpening = !pendingResumeTimeRef.current &&
        (!fallback || (attempt.directOpening && access === "preview"));
      if (!module?.default.isSupported()) {
        if (!native) return fail("当前浏览器不支持 HLS 播放", false);
        if (useOpening) {
          source.searchParams.set("startup", "native");
          if (access === "preview") previewOpenedAt = Date.now();
        }
        nativeAttached = true;
        video.addEventListener("error", () => fail("视频加载失败"), { signal });
        video.addEventListener("suspend", () => {
          if (video.paused && !wantsPlayback && video.readyState === 1 && video.networkState === 1) ready();
        }, { signal });
        video.src = source.href;
        attached();
        return;
      }

      const Hls = module.default;
      hlsStart = pendingResumeTimeRef.current;
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startPosition: hlsStart || -1,
        // Load just enough to show the selected frame until playback begins.
        maxBufferLength: 1,
        maxMaxBufferLength: 1,
      });
      // Some mobile WebViews parse the playlist but never start fetching
      // media. Only in that gap, use the native trial's direct first URL.
      // Once any fragment starts, keep the regular timeout and original fallback.
      const directPreview = useOpening && access === "preview" && native && "ManagedMediaSource" in window;
      let fragmentRequested = false;
      hls.once(Hls.Events.FRAG_LOADING, () => {
        fragmentRequested = true;
        if (!waitingForMedia) return;
        waitingForMedia = false;
        watchdog.stop();
        watch();
      });
      hls.once(Hls.Events.MANIFEST_PARSED, () => {
        waitingForMedia = Boolean(directPreview && !fragmentRequested);
        attached();
      });
      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        // Also cover a cloud bookmark arriving after the manifest was loaded.
        if (signal.aborted || started || video.readyState >= 2) return;
        const frame = firstBufferedFrame(video.currentTime, video.buffered);
        if (frame > video.currentTime) video.currentTime = frame;
      });
      let recovered = false;
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (signal.aborted) return;
        // Repeating a missing intro or an expired ticket cannot repair it.
        if (!fallback && [401, 403, 404, 410].includes(data.response?.code ?? 0)) {
          return fail("视频加载失败");
        }
        if (!data.fatal) return;
        if (fallback && !recovered && data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          recovered = true;
          hls?.recoverMediaError();
          return;
        }
        fail("视频加载失败");
      });
      if (useOpening) source.searchParams.set("startup", "1");
      hls.loadSource(source.href);
      hls.attachMedia(video);
    };

    void load().catch((error) => {
      if (!signal.aborted) {
        fail(error instanceof TypeError ? "网络异常，视频加载失败" : error.message || "视频加载失败");
      }
    });
    return () => {
      controller.abort();
      startPlayback.current = null;
      window.clearTimeout(bufferTimer);
      save(true);
      hls?.destroy();
      video.pause();
      if (video.hasAttribute("src")) {
        video.removeAttribute("src");
        video.load();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLesson?.id, currentLesson?.videoId, access, owner, attempt]);

  useEffect(() => {
    if (learningWorkspaceTabs.length === 0) return;

    if (!learningWorkspaceTabs.some((tab) => tab.id === learningWorkspaceTab)) {
      setLearningWorkspaceTab(learningWorkspaceTabs[0].id);
    }
  }, [learningWorkspaceTab, learningWorkspaceTabs]);

  const canShowPlayer =
    Boolean(currentLesson) &&
    !isCurrentDocumentOnly &&
    !requiresLoginToWatch &&
    access !== "purchase";

  const showFloatingPlayer = canShowPlayer && isMiniPlayer && !miniPlayerDismissed;
  const showMiniPlayer = showFloatingPlayer && currentLesson?.hasVideo && canStartVideo;
  const showFloatingLessonShortcut = showFloatingPlayer && !currentLesson?.hasVideo;

  useEffect(() => {
    setIsMiniPlayer(false);
    setMiniPlayerDismissed(false);
  }, [currentLesson?.id]);

  useEffect(() => {
    const anchor = playerAnchorRef.current;
    if (!anchor || !canShowPlayer) return;

    const observer = new IntersectionObserver(([entry]) => {
      const passed = entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 80);
      setIsMiniPlayer((visible) => passed && (visible || isPlaying || !currentLesson?.hasVideo));
      if (!passed) setMiniPlayerDismissed(false);
    }, { rootMargin: "-80px 0px 0px" });

    observer.observe(anchor);
    return () => observer.disconnect();
  }, [canShowPlayer, currentLesson?.id, currentLesson?.hasVideo, isPlaying]);

  // 只滚动目录，避免切课时把视频推到视口外。
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !active) return;
    const top = active.offsetTop;
    if (top < list.scrollTop || top + active.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - (list.clientHeight - active.offsetHeight) / 2;
    }
  }, [activeTab, currentLesson?.id, isSidebarCollapsed, selectedChapter]);

  const scrollToMainPlayer = () => {
    setMiniPlayerDismissed(false);
    playerAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const allLessons = flattenLessons(chapters);
  const filteredChapters =
    selectedChapter === "all"
      ? chapters
      : chapters.filter((ch) => ch.id === selectedChapter);
  const filteredLessons = flattenLessons(filteredChapters);
  const lessonOffset = allLessons.indexOf(filteredLessons[0]);
  const currentChapterId = currentLesson
    ? findChapterIdByLessonId(chapters, currentLesson.id)
    : null;
  const currentChapter = currentChapterId
    ? chapters.find((chapter) => chapter.id === currentChapterId) ?? null
    : null;
  const currentLessonIndex = currentLesson
    ? allLessons.findIndex((lesson) => lesson.id === currentLesson.id)
    : -1;
  const currentLessonPosition =
    currentLessonIndex >= 0 ? currentLessonIndex + 1 : null;
  const previousLesson =
    currentLessonIndex > 0 ? allLessons[currentLessonIndex - 1] : null;
  const nextLesson =
    currentLessonIndex >= 0 && currentLessonIndex < allLessons.length - 1
      ? allLessons[currentLessonIndex + 1]
      : null;
  const totalLessonCount = allLessons.length;
  const currentDuration = currentLesson && lessonDuration(currentLesson);
  const description = currentLesson?.description?.trim();
  const hasDescription = description && description !== currentLesson?.title.trim();

  if (isLoading) {
    return <CoursePlayerLoading />;
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700"
          >
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`${styles.page} ${isSidebarCollapsed ? styles.collapsed : ""}`}>
      <div className={styles.toolbar}>
        <Link
          href="/courses"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 text-sm text-slate-600 transition hover:text-brand-700"
          aria-label="返回课程列表"
        >
          <LeftOutlined className="text-xs" />
          <span className="hidden sm:inline">课程列表</span>
        </Link>
        <span aria-hidden className="hidden text-slate-300 sm:block">/</span>
        <h1 className="min-w-0 flex-1 truncate text-base font-bold sm:text-lg" title={course?.title}>
          {course?.title}
        </h1>
        {isCurrentDocumentOnly && (
          <a href="#course-catalog" className="shrink-0 py-2 text-sm font-medium text-brand-700 lg:hidden">
            目录
          </a>
        )}
        {(course?.isFree || (isPaidCourse && hasCourseAccess)) && (
          <span className="shrink-0 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
            {course?.isFree ? "免费课程" : accessBadgeText}
          </span>
        )}
        {shouldShowPurchaseButton && (
          <button
            type="button"
            onClick={handleOpenPurchaseModal}
            className="shrink-0 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            立即购买{coursePrice > 0 ? ` ¥${coursePrice}` : ""}
          </button>
        )}
      </div>

      <div className={styles.layout}>
        <div ref={stageRef} className={styles.stage}>
          {!currentLesson ? (
            <div className="flex aspect-video items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-600">
              请从课程目录选择课时
            </div>
          ) : isCurrentDocumentOnly ? (
            <LessonDocumentViewer
              chapters={documentChapters}
              activeLessonId={currentLesson.id}
              onSelectLesson={selectLessonById}
              blocked={currentLesson.accessReason === "purchase"}
              blockTitle="当前课时需要先开通课程权限"
              blockDescription="开通课程后即可阅读完整文档内容。"
              loginHref={loginHref}
              onPurchase={handleOpenPurchaseModal}
              showPurchaseButton={shouldShowPurchaseButton}
            />
          ) : (
            <div className="rounded-[14px] bg-white shadow-sm ring-1 ring-slate-200">
              <div ref={playerAnchorRef} className="relative aspect-video w-full">
                <div
                  className={`aspect-video overflow-hidden bg-slate-950 ${
                    showMiniPlayer
                      ? "fixed bottom-24 right-3 z-30 w-[min(22rem,calc(100vw-1.5rem))] rounded-xl shadow-2xl sm:right-6"
                      : "relative w-full rounded-t-[14px]"
                  }`}
                >
                  {showMiniPlayer && (
                    <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 to-transparent px-2.5 pb-6 pt-2">
                      <span className="min-w-0 flex-1 truncate text-xs text-white">{currentLesson.title}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={scrollToMainPlayer}
                          className="rounded-md bg-white/15 px-2 py-1 text-[11px] font-medium text-white backdrop-blur transition hover:bg-white/25"
                          title="回到播放器"
                        >
                          回到播放器
                        </button>
                        <button
                          type="button"
                          onClick={() => setMiniPlayerDismissed(true)}
                          className="rounded-md bg-white/15 p-1 text-white backdrop-blur transition hover:bg-white/25"
                          aria-label="关闭小窗"
                          title="关闭小窗"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  )}
                  <video
                    key={`${currentLesson.id}:${attempt.number}`}
                    data-lesson={currentLesson.id}
                    ref={videoRef}
                    crossOrigin="anonymous"
                    className="h-full w-full bg-black object-contain"
                    aria-label={currentLesson.title}
                    controls={canShowPlayer && canStartVideo && playerStatus !== "loading"}
                    playsInline
                    preload="metadata"
                  />
                  {(access === "preview" || access === "play") && playerStatus !== "ready" && (
                    <VideoFeedback
                      key={`feedback:${currentLesson.id}:${attempt.number}`}
                      status={playerStatus}
                      reload={() => {
                        pendingResumeTimeRef.current ||= videoRef.current?.currentTime || 0;
                        setPlayerStatus("loading");
                        setCanStartVideo(false);
                        setAttempt({ number: attempt.number + 1, play: isPlaying, muted: videoRef.current?.muted });
                      }}
                    />
                  )}
                  {canShowPlayer && currentLesson.hasVideo && canStartVideo && typeof playerStatus !== "object" && !isPlaying && (
                    <button
                      type="button"
                      onClick={() => startPlayback.current?.()}
                      className={`absolute left-1/2 top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition hover:scale-105 focus-visible:outline-brand-400 sm:size-14 ${playerStatus === "ready" ? "bg-white/95 text-brand-600 shadow-lg hover:bg-white" : "text-white hover:bg-white/10"}`}
                      aria-label="播放当前视频"
                    >
                      <svg className="ml-1 size-7" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                        <path d="M6 4.5a1 1 0 0 1 1.5-.87l13 7.5a1 1 0 0 1 0 1.74l-13 7.5A1 1 0 0 1 6 19.5z" />
                      </svg>
                    </button>
                  )}
                  {(requiresLoginToWatch || access === "purchase") && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 px-4 text-center text-white">
                      <LockOutlined className="text-2xl text-slate-400" />
                      <p className="font-semibold sm:text-lg">
                        {requiresLoginToWatch ? (isPaidCourse ? "这是付费课时，请先登录" : "请先登录后观看") : "开通课程后即可学习本节内容"}
                      </p>
                      {requiresLoginToWatch && isPaidCourse && (
                        <p className="text-xs text-slate-300">登录后可查看开通状态，已开通可直接学习</p>
                      )}
                      {shouldShowPurchaseButton && !requiresLoginToWatch ? (
                        <button
                          type="button"
                          onClick={handleOpenPurchaseModal}
                          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold hover:bg-brand-500"
                        >
                          立即购买{coursePrice > 0 ? ` ¥${coursePrice}` : ""}
                        </button>
                      ) : (
                        <Link href={loginHref} className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold hover:bg-brand-500">
                          {requiresLoginToWatch ? "去登录" : "登录后开通"}
                        </Link>
                      )}
                    </div>
                  )}
                  {!currentLesson.hasVideo && !currentLesson.accessReason && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950 text-center text-white">
                      <ReadOutlined className="text-2xl text-slate-400" />
                      <p className="font-medium">当前课时暂无视频</p>
                      {learningWorkspaceTabs.length > 0 && (
                        <p className="text-sm text-slate-300">请查看下方的学习资料</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className={styles.caption}>
                <div className="min-w-0 flex-1">
                  <h2 className="line-clamp-2 break-words text-base font-bold leading-6 sm:text-lg" title={currentLesson.title}>
                    {currentLesson.title}
                  </h2>
                  <div className="mt-1 flex items-center gap-2 text-xs tabular-nums text-slate-500">
                    {currentLessonPosition && (
                      <span className="shrink-0">第 {currentLessonPosition} / {totalLessonCount} 节</span>
                    )}
                    {currentChapter && <span className="truncate">{currentChapter.title}</span>}
                    {currentDuration && <span className="shrink-0">{currentDuration}</span>}
                    {currentLesson.isFree && isPaidCourse && <span className="shrink-0 text-emerald-700">免费试听</span>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => previousLesson && void handleLessonClick(previousLesson)}
                    disabled={!previousLesson}
                    aria-label="上一节"
                    title={previousLesson?.title}
                    className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 transition hover:border-brand-200 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 sm:h-9 sm:px-3"
                  >
                    <LeftOutlined className="text-xs" />
                    <span className={styles.stepLabel}>上一节</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => nextLesson && void handleLessonClick(nextLesson)}
                    disabled={!nextLesson}
                    aria-label="下一节"
                    title={nextLesson?.title}
                    className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg bg-brand-600 text-sm font-medium text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40 sm:h-9 sm:px-3"
                  >
                    <span className={styles.stepLabel}>下一节</span>
                    <RightOutlined className="text-xs" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        <aside id="course-catalog" aria-label="课程导航" className={styles.sidebar}>
          <div className="flex h-12 shrink-0 items-center justify-center border-b border-slate-100 px-2">
            {!isSidebarCollapsed && (
              <div className="flex h-full min-w-0 flex-1 justify-around gap-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`whitespace-nowrap border-b-2 text-[13px] font-semibold transition min-[1350px]:text-sm ${
                      activeTab === tab.id
                        ? "border-brand-600 text-brand-700"
                        : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed((value) => !value)}
              className={`h-9 items-center justify-center gap-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand-700 lg:flex lg:w-9 ${
                isSidebarCollapsed ? "flex w-full" : "hidden"
              }`}
              aria-expanded={!isSidebarCollapsed}
              aria-label={isSidebarCollapsed ? "展开学习栏" : "收起学习栏"}
              title={isSidebarCollapsed ? "展开学习栏" : "收起学习栏"}
            >
              {isSidebarCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              {isSidebarCollapsed && <span className="text-sm lg:hidden">展开课程目录</span>}
            </button>
          </div>

          {isSidebarCollapsed ? (
            <div ref={listRef} className={`${styles.list} grid grid-cols-6 justify-items-center gap-1 p-2 lg:flex lg:flex-col lg:items-center`}>
              {filteredLessons.map((lesson, index) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => void handleLessonClick(lesson)}
                  aria-current={currentLesson?.id === lesson.id ? "step" : undefined}
                  aria-label={lesson.title}
                  title={lesson.title}
                  className="size-9 shrink-0 rounded-lg text-xs font-medium tabular-nums text-slate-600 hover:bg-slate-100 aria-[current=step]:bg-brand-600 aria-[current=step]:text-white"
                >
                  {String(lessonOffset + index + 1).padStart(2, "0")}
                </button>
              ))}
            </div>
          ) : activeTab === "notes" ? (
            <div className={styles.list} key={`${user?.id}:${currentLesson?.id}`}>
              {currentLesson && course ? (
                <CourseNotes
                  courseId={course.id}
                  lessonId={currentLesson.id}
                  lessonTitle={currentLesson.title}
                  loginHref={loginHref}
                  viewerId={user?.id}
                  drafts={noteDrafts}
                />
              ) : <p className="p-4 text-sm text-slate-500">请先选择课时</p>}
            </div>
          ) : activeTab === "details" ? (
            <div className={`${styles.list} space-y-3 p-4 text-sm`}>
              <h2 className="font-semibold">{course?.title}</h2>
              <p className="text-xs text-slate-500">{chapters.length} 章 · {totalLessonCount} 节课</p>
              {course?.description && (
                <p className="whitespace-pre-line break-words leading-6 text-slate-600">{course.description}</p>
              )}
              {course?.tags?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {course.tags.map((tag) => (
                    <span key={tag} className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">{tag}</span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2.5">
                <div className="relative min-w-0">
                  <select
                    value={selectedChapter}
                    onChange={(event) => handleChapterFilterChange(event.target.value)}
                    aria-label="筛选章节"
                    className="h-8 w-full cursor-pointer appearance-none truncate rounded-md border border-slate-200 bg-white pl-2.5 pr-7 text-xs font-medium text-slate-700 hover:border-brand-300 focus-visible:outline-brand-600"
                  >
                    <option value="all">全部章节</option>
                    {chapters.map((chapter) => (
                      <option key={chapter.id} value={chapter.id}>{chapter.title}</option>
                    ))}
                  </select>
                  <DownOutlined className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-500" />
                </div>
                <span className="shrink-0 text-xs text-slate-500">
                  {filteredChapters.length} 章 · {filteredLessons.length} 节课
                </span>
              </div>
              <div ref={listRef} className={styles.list}>
                {filteredChapters.map((chapter) => (
                  <div key={chapter.id} className="border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => toggleChapter(chapter.id)}
                      aria-expanded={expandedChapters.has(chapter.id)}
                      className="flex min-h-11 w-full items-center gap-2 bg-slate-50/80 px-4 py-2 text-left hover:bg-slate-100"
                    >
                      <span className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-semibold">{chapter.title}</span>
                      <span className="shrink-0 text-xs text-slate-500">{chapter.lessons.length} 节</span>
                      <DownOutlined className={`text-[11px] text-slate-500 transition-transform ${expandedChapters.has(chapter.id) ? "rotate-180" : ""}`} />
                    </button>
                    {expandedChapters.has(chapter.id) && chapter.lessons.map((lesson, index) => {
                      const active = currentLesson?.id === lesson.id;
                      const documentOnly = !lesson.hasVideo && (lesson.hasDocument || isDocumentOnlyLesson(lesson));
                      const number = String(index + 1).padStart(2, "0");
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => void handleLessonClick(lesson)}
                          aria-current={active ? "step" : undefined}
                          title={lesson.title}
                          className={`flex min-h-11 w-full items-center gap-2.5 border-l-[3px] py-2.5 pl-3 pr-4 text-left text-sm transition ${
                            active
                              ? "border-brand-600 bg-brand-50 font-medium text-brand-700"
                              : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-brand-700"
                          }`}
                        >
                          <span className={`w-5 shrink-0 text-center tabular-nums ${active ? "text-base" : "text-xs text-slate-500"}`}>
                            {active ? (documentOnly ? <ReadOutlined /> : <PlayCircleFilled />) : number}
                          </span>
                          <span className="line-clamp-2 min-w-0 flex-1 break-words">
                            {lesson.title.startsWith(number + ". ") ? lesson.title.slice(number.length + 2) : lesson.title}
                          </span>
                          <span className={`flex shrink-0 items-center gap-1.5 text-xs tabular-nums ${active ? "text-brand-600" : "text-slate-500"}`}>
                            {documentOnly ? "文档" : lessonDuration(lesson)}
                            {lesson.isFree && isPaidCourse && !documentOnly && <span className="text-emerald-700">试听</span>}
                            {!documentOnly && lesson.coursewareUrl && <PaperClipOutlined aria-label="课件" />}
                            {!documentOnly && lesson.contentMarkdown?.includes("```") && <CodeOutlined aria-label="代码" />}
                            {(lesson.isLocked || lesson.accessReason === "login") && (
                              <LockOutlined aria-label={lesson.accessReason === "login" ? "需登录" : "需开通课程"} />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </>
          )}
        </aside>
        {currentLesson && !isCurrentDocumentOnly && (hasDescription || learningWorkspaceTabs.length > 0) && (
          <section aria-label="本节学习资料" className={`${styles.materials} min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm`}>
            {hasDescription && (
              <p className="break-words px-5 py-4 text-sm leading-6 text-slate-600">{description}</p>
            )}
            {learningWorkspaceTabs.length > 0 && (
              <div className="flex flex-wrap gap-x-5 border-b border-slate-100 px-5">
                {learningWorkspaceTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={learningWorkspaceTab === tab.id}
                    onClick={() => setLearningWorkspaceTab(tab.id)}
                    className={`border-b-2 py-3 text-sm font-semibold transition ${
                      learningWorkspaceTab === tab.id
                        ? "border-brand-600 text-brand-700"
                        : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
            {learningWorkspaceTab === "courseware" && currentLesson.coursewareUrl && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                <h3 className="min-w-0 break-words font-semibold">{currentLesson.coursewareName || "当前课时课件"}</h3>
                <div className="flex gap-2">
                  <a
                    href={currentLesson.coursewareUrl}
                    target="_blank"
                    rel="noreferrer"
                    download
                    className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    下载课件
                  </a>
                  <a
                    href={currentLesson.coursewareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    新窗口打开
                  </a>
                </div>
              </div>
            )}
            {learningWorkspaceTab === "code" && codeExamples.map((example) => (
              <div key={example.id} className="min-w-0 overflow-hidden p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="font-semibold">{example.title}</h3>
                  <span className="text-xs text-slate-500">{example.language}</span>
                </div>
                <CodeBlock className={`language-${example.language}`}>{example.code}</CodeBlock>
              </div>
            ))}
            {learningWorkspaceTab === "lesson" && currentLesson.contentMarkdown && (
              <div className="document-prose prose prose-slate max-w-none p-5 prose-headings:scroll-mt-24 prose-pre:overflow-x-auto">
                <LessonMarkdown>{currentLesson.contentMarkdown}</LessonMarkdown>
              </div>
            )}
          </section>
        )}
      </div>

      {showFloatingLessonShortcut && currentLesson && (
        <div className="fixed bottom-24 right-3 z-30 flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-xl bg-slate-900 p-2 text-sm text-white shadow-lg sm:right-6">
          <button type="button" onClick={scrollToMainPlayer} className="truncate px-2">
            返回课时 · {currentLesson.title}
          </button>
          <button type="button" onClick={() => setMiniPlayerDismissed(true)} aria-label="关闭悬浮播放" className="size-8 shrink-0">
            ×
          </button>
        </div>
      )}


      {purchaseModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-sm">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-gray-100 px-6 py-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-brand-600">付费课程咨询</p>
                  <h2 className="mt-1 text-2xl font-bold text-gray-950">提交购买意向</h2>
                  <p className="mt-2 text-sm leading-6 text-gray-500">
                    目前暂未接入线上支付，提交后我会主动联系你完成支付和开通。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClosePurchaseModal}
                  className="rounded-full p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                  aria-label="关闭购买咨询"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div className="rounded-xl border border-brand-100 bg-brand-50 px-4 py-3">
                <p className="text-sm font-semibold text-gray-900">{course?.title}</p>
                <p className="mt-1 text-sm text-gray-600">
                  课程价格：{coursePrice > 0 ? `¥${coursePrice}` : "待确认"}
                </p>
              </div>

              <label className="block">
                <span className="text-sm font-semibold text-gray-800">手机号 *</span>
                <input
                  value={purchasePhone}
                  onChange={(event) => setPurchasePhone(event.target.value)}
                  placeholder="请输入手机号"
                  className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>

              <label className="block">
                <span className="text-sm font-semibold text-gray-800">微信号 *</span>
                <input
                  value={purchaseWechat}
                  onChange={(event) => setPurchaseWechat(event.target.value)}
                  placeholder="请输入微信号"
                  className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>

              <label className="block">
                <span className="text-sm font-semibold text-gray-800">备注</span>
                <textarea
                  value={purchaseNote}
                  onChange={(event) => setPurchaseNote(event.target.value)}
                  placeholder="可填写想咨询的问题、方便联系的时间等"
                  rows={3}
                  className="mt-2 w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>

              {purchaseError && (
                <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
                  {purchaseError}
                </div>
              )}

              {purchaseSuccess && (
                <div className="rounded-xl border border-green-100 bg-green-50 px-4 py-3 text-sm text-green-700">
                  {purchaseSuccess}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
              <button
                type="button"
                onClick={handleClosePurchaseModal}
                disabled={isSubmittingPurchase}
                className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSubmitPurchaseRequest}
                disabled={isSubmittingPurchase}
                className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmittingPurchase ? "提交中..." : "提交购买意向"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
