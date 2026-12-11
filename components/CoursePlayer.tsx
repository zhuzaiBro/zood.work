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
import Hls from "hls.js";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { browserAccessToken } from "@/lib/auth/session";
import { platformRequest } from "@/lib/platform/client";
import {
  initialLessonId,
  planCourseLoad,
  type CourseLoadState,
} from "@/lib/learn/courseLoadPlan";
import type { Database } from "@/types/database.types";
import { useAuth } from "@/hooks/useAuth";
import { videoApiUrl } from "@/lib/videoApi";
import CodeBlock from "@/components/CodeBlock";
import LessonDocumentViewer from "@/components/LessonDocumentViewer";
import CoursePlayerLoading from "@/app/learn/loading";
import { extractLessonCodeExamples } from "@/lib/lessonCodeExamples";
import {
  hasLessonDocument,
  isDocumentOnlyLesson,
} from "@/lib/lessonContent";

interface Lesson {
  id: string;
  title: string;
  description?: string | null;
  duration?: string;
  durationSeconds?: number;
  isFree: boolean;
  hasVideo?: boolean;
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
}

interface LessonProgress {
  lesson_id: string;
  video_id: string | null;
  current_seconds: number;
  duration_seconds: number | null;
  last_watched_at: string;
}

interface LocalLessonProgress {
  courseId?: string;
  lessonId: string;
  videoId?: string;
  currentSeconds: number;
  durationSeconds?: number;
  updatedAt: string;
}

type CourseRow = Database["public"]["Tables"]["courses"]["Row"];
type ChapterRow = Database["public"]["Tables"]["chapters"]["Row"];
type LessonRow = Database["public"]["Tables"]["lessons"]["Row"];

const progressStorageKey = (courseId?: string) =>
  `zood.lesson-progress.${courseId || "default"}`;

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

const mapCourseRow = (course: CourseRow): CourseDetail => ({
  id: course.id,
  title: course.title,
  description: course.description,
  coverImageUrl: course.cover_image_url,
  price: Number(course.price) || 0,
  isFree: course.is_free,
  hasAccess: course.is_free,
  accessSource: course.is_free ? "free" : "none",
  status: course.status,
  createdAt: course.created_at,
});

const mapChaptersAndLessons = (
  chapterRows: ChapterRow[],
  lessonRows: LessonRow[],
  courseRow: CourseRow,
  viewerLoggedIn: boolean,
): Chapter[] =>
  chapterRows.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    lessons: lessonRows
      .filter((lesson) => lesson.chapter_id === chapter.id)
      .map((lesson) => {
        const isLessonFree = Boolean(lesson.is_free);
        const hasVideo = Boolean(lesson.video_id?.trim());
        const canWatchVideo =
          hasVideo && viewerLoggedIn && (courseRow.is_free || isLessonFree);
        const accessReason = !hasVideo
          ? null
          : !viewerLoggedIn
            ? "login"
            : canWatchVideo
              ? null
              : "purchase";

        return {
          id: lesson.id,
          title: lesson.title,
          description: lesson.description,
          coursewareName: lesson.courseware_name,
          coursewareUrl: lesson.courseware_url,
          contentHtml: lesson.content_html,
          contentMarkdown: lesson.content_markdown,
          duration: formatLessonDuration(lesson.duration),
          durationSeconds: lesson.duration ?? undefined,
          isFree: isLessonFree,
          hasVideo,
          isLocked: hasVideo && !canWatchVideo,
          accessReason,
          videoUrl: canWatchVideo ? lesson.video_url : null,
          videoId: canWatchVideo ? lesson.video_id : null,
        };
      }),
  }));

const fetchCourseFromPlatform = async (
  targetCourseId: string,
  token: string | null,
): Promise<{ course: CourseDetail; chapters: Chapter[] }> => {
  return platformRequest<{ course: CourseDetail; chapters: Chapter[] }>(
    `/api/platform/courses/${targetCourseId}`,
    token ? { token, cache: "no-store" } : {},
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
}: CoursePlayerProps) {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [activeTab, setActiveTab] = useState("catalog");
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
  const [duration, setDuration] = useState(0);
  const [playerStatus, setPlayerStatus] = useState("");
  const [isVideoReady, setIsVideoReady] = useState(false);
  const hlsRef = useRef<Hls | null>(null);
  const appliedCourseLoadRef = useRef<CourseLoadState | null>(null);
  const courseRequestRef = useRef<{
    key: string;
    promise: Promise<{ course: CourseDetail; chapters?: Chapter[] } | null>;
  } | null>(null);
  const pendingResumeTimeRef = useRef(0);
  const resumeAppliedLessonRef = useRef<string | null>(null);
  const lastProgressSaveAtRef = useRef(0);

  const tabs = [
    { id: "catalog", label: "课程目录" },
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
  const loginRedirectPath = courseId
    ? `/learn?courseId=${encodeURIComponent(courseId)}`
    : "/learn";
  const loginHref = `/login?redirect=${encodeURIComponent(loginRedirectPath)}`;
  const requiresLoginToWatch =
    !isAuthLoading &&
    Boolean(currentLesson?.hasVideo) &&
    (!isAuthenticated || currentLesson?.accessReason === "login");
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

  const clearVideoPlayer = () => {
    const video = videoRef.current;
    setIsVideoReady(false);
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
  };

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

  const getLocalProgress = (
    lessonId?: string,
    targetCourseId = courseId
  ): LocalLessonProgress | null => {
    if (typeof window === "undefined") return null;

    try {
      const raw = window.localStorage.getItem(progressStorageKey(targetCourseId));
      if (!raw) return null;

      const parsed = JSON.parse(raw) as LocalLessonProgress;
      if (lessonId && parsed.lessonId !== lessonId) return null;
      return parsed;
    } catch {
      return null;
    }
  };

  const saveLocalProgress = (
    lesson: Lesson,
    currentSeconds: number,
    durationSeconds?: number
  ) => {
    if (typeof window === "undefined") return;

    const payload: LocalLessonProgress = {
      courseId,
      lessonId: lesson.id,
      videoId: lesson.videoId ?? undefined,
      currentSeconds: Math.max(0, Math.floor(currentSeconds)),
      durationSeconds: durationSeconds ? Math.floor(durationSeconds) : undefined,
      updatedAt: new Date().toISOString(),
    };

    window.localStorage.setItem(progressStorageKey(courseId), JSON.stringify(payload));
  };

  const saveDocumentLessonProgress = async (lesson: Lesson) => {
    saveLocalProgress(lesson, 0);

    if (!isAuthenticated) return;

    try {
      await fetch("/api/learning/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          lessonId: lesson.id,
          currentSeconds: 0,
          watchSeconds: 0,
        }),
      });
    } catch (error) {
      console.warn("保存文档课时进度失败:", error);
    }
  };

  const loadRemoteProgress = async (
    targetCourseId?: string,
    lessonId?: string
  ): Promise<LessonProgress | null> => {
    const params = new URLSearchParams();
    if (targetCourseId) params.set("courseId", targetCourseId);
    if (lessonId) params.set("lessonId", lessonId);

    const response = await fetch(`/api/learning/progress?${params.toString()}`, {
      cache: "no-store",
    });

    if (!response.ok) return null;

    const body = await response.json();
    return (body.progress ?? null) as LessonProgress | null;
  };

  const restoreInitialLesson = async (
    targetCourseId: string | undefined,
    chapterList: Chapter[]
  ) => {
    const allLessons = flattenLessons(chapterList);
    if (allLessons.length === 0) return;

    const localProgress = getLocalProgress(undefined, targetCourseId);
    let remoteProgress: LessonProgress | null = null;

    try {
      remoteProgress = await loadRemoteProgress(targetCourseId);
    } catch (error) {
      console.warn("读取远端学习进度失败，使用本地缓存兜底:", error);
    }

    const remoteTime = remoteProgress?.last_watched_at
      ? new Date(remoteProgress.last_watched_at).getTime()
      : 0;
    const localTime = localProgress?.updatedAt
      ? new Date(localProgress.updatedAt).getTime()
      : 0;
    const useRemote = Boolean(remoteProgress?.lesson_id && remoteTime >= localTime);
    const targetLessonId = useRemote ? remoteProgress?.lesson_id : localProgress?.lessonId;
    const targetLesson =
      allLessons.find((lesson) => lesson.id === targetLessonId) ?? allLessons[0];

    pendingResumeTimeRef.current = useRemote
      ? remoteProgress?.current_seconds ?? 0
      : localProgress?.currentSeconds ?? 0;
    resumeAppliedLessonRef.current = null;
    expandChapterForLesson(chapterList, targetLesson.id);
    setCurrentLesson(targetLesson);
  };

  const selectLessonById = (lessonId: string) => {
    const lesson = flattenLessons(chapters).find((item) => item.id === lessonId);
    if (lesson) {
      void handleLessonClick(lesson);
    }
  };

  const handleLessonClick = async (lesson: Lesson) => {
    const stage = stageRef.current;
    if (stage && stage.getBoundingClientRect().top < 80) {
      stage.scrollIntoView({ block: "start" });
    }
    if (lesson.id === currentLesson?.id && !lesson.isLocked) return;

    const needsVideoLogin =
      Boolean(lesson.hasVideo) &&
      (!isAuthenticated || lesson.accessReason === "login");
    const needsVideoPurchase =
      Boolean(lesson.hasVideo) &&
      lesson.accessReason === "purchase" &&
      lesson.isLocked;

    if (needsVideoPurchase && shouldShowPurchaseButton) {
      setCurrentLesson(lesson);
      handleOpenPurchaseModal();
      return;
    }

    if (needsVideoLogin) {
      pendingResumeTimeRef.current = 0;
      resumeAppliedLessonRef.current = null;
      setCurrentLesson(lesson);
      setIsPlaying(false);
      setIsVideoReady(false);
      setDuration(0);
      setPlayerStatus("登录后即可观看当前课程视频");
      expandChapterForLesson(chapters, lesson.id);
      saveLocalProgress(lesson, 0);
      if (isDocumentOnlyLesson(lesson) || hasLessonDocument(lesson)) {
        void saveDocumentLessonProgress(lesson);
      }
      return;
    }

    if (needsVideoPurchase) {
      pendingResumeTimeRef.current = 0;
      resumeAppliedLessonRef.current = null;
      setCurrentLesson(lesson);
      setIsPlaying(false);
      setIsVideoReady(false);
      setDuration(0);
      setPlayerStatus("当前课时需要先开通课程权限");
      expandChapterForLesson(chapters, lesson.id);
      saveLocalProgress(lesson, 0);
      if (isDocumentOnlyLesson(lesson) || hasLessonDocument(lesson)) {
        void saveDocumentLessonProgress(lesson);
      }
      return;
    }

    if (!lesson.isLocked) {
      const localProgress = getLocalProgress(lesson.id);

      try {
        const remoteProgress = await loadRemoteProgress(courseId, lesson.id);
        const remoteTime = remoteProgress?.last_watched_at
          ? new Date(remoteProgress.last_watched_at).getTime()
          : 0;
        const localTime = localProgress?.updatedAt
          ? new Date(localProgress.updatedAt).getTime()
          : 0;

        pendingResumeTimeRef.current =
          remoteProgress && remoteTime >= localTime
            ? remoteProgress.current_seconds
            : localProgress?.currentSeconds ?? 0;
      } catch (error) {
        console.warn("读取课时进度失败，使用本地缓存:", error);
        pendingResumeTimeRef.current = localProgress?.currentSeconds ?? 0;
      }

      resumeAppliedLessonRef.current = null;
      setCurrentLesson(lesson);
      expandChapterForLesson(chapters, lesson.id);
      if (isDocumentOnlyLesson(lesson) || hasLessonDocument(lesson)) {
        void saveDocumentLessonProgress(lesson);
      }
      // 重置播放状态
      setIsPlaying(false);
      setIsVideoReady(false);
      setDuration(0);
    } else if (shouldShowPurchaseButton) {
      setCurrentLesson(lesson);
      handleOpenPurchaseModal();
    } else {
      pendingResumeTimeRef.current = 0;
      resumeAppliedLessonRef.current = null;
      setCurrentLesson(lesson);
      setIsPlaying(false);
      setIsVideoReady(false);
      setDuration(0);
      setPlayerStatus("当前课时需要先开通课程权限");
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
  const formatTime = (seconds: number): string => {
    if (isNaN(seconds)) return "0:00";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, "0")}:${s
        .toString()
        .padStart(2, "0")}`;
    }
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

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
      const token = await browserAccessToken();
      if (!active) return;

      const requestedId = courseId ?? "";
      const action = planCourseLoad({
        courseId: requestedId,
        hasSessionToken: Boolean(token),
        authLoading: isAuthLoading,
        loaded: appliedCourseLoadRef.current,
      });
      if (action.type !== "fetch") return;

      const key = `${requestedId}:${action.mode}`;
      if (courseRequestRef.current?.key !== key) {
        const requestToken = action.mode === "auth" ? token : null;
        const promise = loadCoursePayload(requestedId, requestToken).catch((error) => {
          if (courseRequestRef.current?.key === key) courseRequestRef.current = null;
          throw error;
        });
        courseRequestRef.current = { key, promise };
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

        if (!data?.course) {
          setCourse(null);
          setChapters([]);
          setIsLoading(false);
          return;
        }

        const loadedCourseId = data.course.id;
        appliedCourseLoadRef.current = {
          courseId: requestedId,
          mode: action.mode,
          isFree: Boolean(data.course.isFree),
        };
        const nextChapters = data.chapters || [];
        setCourse(data.course);
        setChapters(nextChapters);
        setError(null);

        if (nextChapters.length > 0) {
          const localProgress = getLocalProgress(undefined, loadedCourseId);
          const lessons = flattenLessons(nextChapters);
          const lessonId = initialLessonId(
            lessons.map((lesson) => lesson.id),
            localProgress?.lessonId,
          );
          const initial = lessons.find((lesson) => lesson.id === lessonId) ?? null;
          if (initial) {
            pendingResumeTimeRef.current = localProgress?.currentSeconds ?? 0;
            resumeAppliedLessonRef.current = null;
            expandChapterForLesson(nextChapters, initial.id);
            setCurrentLesson(initial);
          }
        }

        setIsLoading(false);
        if (nextChapters.length > 0) {
          void restoreInitialLesson(loadedCourseId, nextChapters);
        }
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
  }, [courseId, isAuthenticated, isAuthLoading]);

  const saveLessonProgress = async (
    lesson: Lesson,
    currentSeconds: number,
    durationSeconds?: number,
    force = false,
    watchSeconds = 0,
    segmentName?: string
  ) => {
    if (!lesson.videoId || currentSeconds < 1) return;

    const now = Date.now();
    if (!force && watchSeconds <= 0 && now - lastProgressSaveAtRef.current < 10000) return;
    lastProgressSaveAtRef.current = now;

    saveLocalProgress(lesson, currentSeconds, durationSeconds);

    try {
      await fetch("/api/learning/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          lessonId: lesson.id,
          videoId: lesson.videoId,
          currentSeconds,
          durationSeconds,
          watchSeconds,
          segmentName,
        }),
      });
    } catch (error) {
      console.warn("保存学习进度失败:", error);
    }
  };

  // 通过外部 Video Manager API 获取签名 m3u8，并用 hls.js 播放
  useEffect(() => {
    const video = videoRef.current;
    const videoId = currentLesson?.videoId;
    const lessonId = currentLesson?.id;

    if (!video || !lessonId || !currentLesson || isAuthLoading || !currentLesson.hasVideo) {
      setPlayerStatus("");
      return;
    }

    if (!isAuthenticated || currentLesson.accessReason === "login") {
      clearVideoPlayer();
      setPlayerStatus("登录后即可观看当前课程视频");
      return;
    }

    if (currentLesson.isLocked) {
      clearVideoPlayer();
      setPlayerStatus("当前课时需要先开通课程权限");
      return;
    }

    if (!videoId) {
      clearVideoPlayer();
      setPlayerStatus("");
      return;
    }

    let cancelled = false;
    const reportedSegments = new Set<string>();
    let watchedSecondsSinceLastLog = 0;
    let lastWatchTick = 0;
    let watchLogIntervalId: number | null = null;

    const destroyHls = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute("src");
      video.load();
    };

    const applyResumeTime = () => {
      if (resumeAppliedLessonRef.current === lessonId) return;

      const resumeSeconds = pendingResumeTimeRef.current;
      const safeDuration = Number.isFinite(video.duration) ? video.duration : 0;

      if (resumeSeconds > 5 && (!safeDuration || resumeSeconds < safeDuration - 5)) {
        video.currentTime = resumeSeconds;
        setPlayerStatus(`已恢复到 ${formatTime(resumeSeconds)}`);
        window.setTimeout(() => {
          if (!cancelled) setPlayerStatus("");
        }, 1800);
      }

      resumeAppliedLessonRef.current = lessonId;
    };

    const flushWatchLog = async (token: string, force = false) => {
      if (!force && watchedSecondsSinceLastLog < 15) return;
      if (watchedSecondsSinceLastLog <= 0) return;

      const watchSeconds = Math.floor(watchedSecondsSinceLastLog);
      watchedSecondsSinceLastLog = 0;
      const segmentName = `lesson:${lessonId}`;

      saveLessonProgress(
        currentLesson,
        video.currentTime,
        video.duration || duration,
        true,
        watchSeconds,
        segmentName
      );

      try {
        await fetch(videoApiUrl(`/api/videos/${videoId}/segments`), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ segmentName, watchSeconds }),
        });
      } catch (error) {
        console.warn("上报视频观看时长失败:", error);
      }
    };

    const updateTime = () => {
      const nextTime = video.currentTime;

      if (!video.paused && !video.ended) {
        const now = Date.now();
        if (lastWatchTick > 0) {
          const deltaSeconds = Math.min(5, Math.max(0, (now - lastWatchTick) / 1000));
          watchedSecondsSinceLastLog += deltaSeconds;
        }
        lastWatchTick = now;
      }

      saveLessonProgress(currentLesson, nextTime, video.duration || duration);
    };
    const updateDuration = () => {
      if (video.duration && !isNaN(video.duration)) {
        setDuration(video.duration);
      }
      applyResumeTime();
    };
    const handlePlay = () => {
      lastWatchTick = Date.now();
      setIsPlaying(true);
    };
    const handlePause = () => {
      lastWatchTick = 0;
      setIsPlaying(false);
      saveLessonProgress(currentLesson, video.currentTime, video.duration || duration, true);
    };
    const handleEnded = () => {
      lastWatchTick = 0;
      setIsPlaying(false);
      saveLessonProgress(currentLesson, video.currentTime, video.duration || duration, true);
    };

    const reportSegment = async (token: string, segmentName: string) => {
      if (!segmentName || reportedSegments.has(segmentName)) return;
      reportedSegments.add(segmentName);

      try {
        await fetch(videoApiUrl(`/api/videos/${videoId}/segments`), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ segmentName }),
        });
      } catch (error) {
        console.warn("上报视频切片失败:", error);
      }
    };

    const setupPlayer = async () => {
      destroyHls();
      setIsVideoReady(false);
      setPlayerStatus("正在获取播放授权...");
      const token = await browserAccessToken();
      if (!token) {
        clearVideoPlayer();
        setPlayerStatus("请先登录后观看视频");
        return;
      }

      try {
        const response = await fetch(
          videoApiUrl(`/api/videos/${videoId}/play?token=${encodeURIComponent(token)}`),
          { headers: { Accept: "application/json" } }
        );
        const body = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(body.message || body.code || "获取播放地址失败");
        }

        if (cancelled) return;

        const playUrl = body.playUrl as string;
        if (!playUrl) {
          throw new Error("视频 API 未返回 playUrl");
        }

        video.addEventListener("timeupdate", updateTime);
        video.addEventListener("loadedmetadata", updateDuration);
        video.addEventListener("durationchange", updateDuration);
        video.addEventListener("play", handlePlay);
        video.addEventListener("pause", handlePause);
        video.addEventListener("ended", handleEnded);
        video.addEventListener("loadeddata", updateDuration);

        if (token) {
          watchLogIntervalId = window.setInterval(() => {
            flushWatchLog(token);
          }, 15000);
        }

        if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = playUrl;
          setIsVideoReady(true);
          setPlayerStatus("");
          return;
        }

        if (!Hls.isSupported()) {
          setPlayerStatus("当前浏览器不支持 HLS 播放");
          return;
        }

        const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
        hlsRef.current = hls;
        hls.loadSource(playUrl);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setIsVideoReady(true);
          setPlayerStatus("");
        });

        hls.on(Hls.Events.FRAG_LOADED, (_event, data) => {
          const segmentName =
            data.frag?.relurl ||
            data.frag?.url?.split("?")[0]?.split("/").pop() ||
            "";
          if (token) reportSegment(token, segmentName);
          if (token) flushWatchLog(token);
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          console.warn("HLS 播放错误:", data);
          if (!data.fatal) return;

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            setPlayerStatus("网络异常，正在重试...");
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            setPlayerStatus("媒体异常，正在恢复...");
            hls.recoverMediaError();
          } else {
            setPlayerStatus(`播放失败: ${data.details}`);
            destroyHls();
          }
        });
      } catch (error: any) {
        setPlayerStatus(error.message || "播放失败");
      }
    };

    setupPlayer();

    return () => {
      cancelled = true;
      video.removeEventListener("timeupdate", updateTime);
      video.removeEventListener("loadedmetadata", updateDuration);
      video.removeEventListener("durationchange", updateDuration);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("loadeddata", updateDuration);
      if (watchLogIntervalId) {
        window.clearInterval(watchLogIntervalId);
      }
      saveLessonProgress(
        currentLesson,
        video.currentTime,
        video.duration || duration,
        true,
        Math.floor(watchedSecondsSinceLastLog),
        `lesson:${lessonId}`
      );
      destroyHls();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentLesson?.id,
    currentLesson?.videoId,
    currentLesson?.accessReason,
    isAuthenticated,
    isAuthLoading,
  ]);

  const handleStartPlayback = async () => {
    const video = videoRef.current;
    if (!video || !currentLesson?.hasVideo || !isVideoReady) return;

    setPlayerStatus("");
    try {
      await video.play();
    } catch {
      setPlayerStatus("播放失败，请再点一次");
    }
  };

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
    currentLesson?.accessReason !== "purchase";

  const showFloatingPlayer = canShowPlayer && isMiniPlayer && !miniPlayerDismissed;
  const showMiniPlayer = showFloatingPlayer && currentLesson?.hasVideo && isVideoReady;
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
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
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
          className="inline-flex h-10 shrink-0 items-center gap-1.5 text-sm text-slate-600 transition hover:text-blue-700"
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
          <a href="#course-catalog" className="shrink-0 py-2 text-sm font-medium text-blue-700 lg:hidden">
            目录
          </a>
        )}
        {!isAuthenticated && !requiresLoginToWatch && (
          <Link
            href={loginHref}
            className="hidden rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 sm:block"
          >
            登录后看视频
          </Link>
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
            className="shrink-0 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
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
                    ref={videoRef}
                    className="h-full w-full bg-black object-contain"
                    aria-label={currentLesson.title}
                    controls={canShowPlayer && currentLesson.hasVideo}
                    playsInline
                    preload="metadata"
                  />
                  {playerStatus && canShowPlayer && (
                    <div role="status" className="pointer-events-none absolute left-3 top-3 rounded-md bg-black/70 px-3 py-1.5 text-xs text-white">
                      {playerStatus}
                    </div>
                  )}
                  {canShowPlayer && currentLesson.hasVideo && isVideoReady && !isPlaying && (
                    <button
                      type="button"
                      onClick={handleStartPlayback}
                      className="absolute left-1/2 top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-blue-600 shadow-lg transition hover:scale-105 hover:bg-white focus-visible:outline-blue-400 sm:size-14"
                      aria-label="播放当前视频"
                    >
                      <svg className="ml-1 size-7" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                        <path d="M6 4.5a1 1 0 0 1 1.5-.87l13 7.5a1 1 0 0 1 0 1.74l-13 7.5A1 1 0 0 1 6 19.5z" />
                      </svg>
                    </button>
                  )}
                  {(requiresLoginToWatch || currentLesson.accessReason === "purchase") && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 px-4 text-center text-white">
                      <LockOutlined className="text-2xl text-slate-400" />
                      <p className="font-semibold sm:text-lg">
                        {requiresLoginToWatch ? "登录后即可观看视频课程" : "开通课程后即可观看本节视频"}
                      </p>
                      {shouldShowPurchaseButton && !requiresLoginToWatch ? (
                        <button
                          type="button"
                          onClick={handleOpenPurchaseModal}
                          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold hover:bg-blue-500"
                        >
                          立即购买{coursePrice > 0 ? ` ¥${coursePrice}` : ""}
                        </button>
                      ) : (
                        <Link href={loginHref} className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold hover:bg-blue-500">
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
                    className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 transition hover:border-blue-200 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 sm:h-9 sm:px-3"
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
                    className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg bg-blue-600 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 sm:h-9 sm:px-3"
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
              <div className="flex h-full flex-1 gap-5 pl-2">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`border-b-2 text-sm font-semibold transition ${
                      activeTab === tab.id
                        ? "border-blue-600 text-blue-700"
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
              className={`h-9 items-center justify-center gap-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-700 lg:flex lg:w-9 ${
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
                  className="size-9 shrink-0 rounded-lg text-xs font-medium tabular-nums text-slate-600 hover:bg-slate-100 aria-[current=step]:bg-blue-600 aria-[current=step]:text-white"
                >
                  {String(lessonOffset + index + 1).padStart(2, "0")}
                </button>
              ))}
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
                    className="h-8 w-full cursor-pointer appearance-none truncate rounded-md border border-slate-200 bg-white pl-2.5 pr-7 text-xs font-medium text-slate-700 hover:border-blue-300 focus-visible:outline-blue-600"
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
                      const documentOnly = isDocumentOnlyLesson(lesson);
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
                              ? "border-blue-600 bg-blue-50 font-medium text-blue-700"
                              : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-blue-700"
                          }`}
                        >
                          <span className={`w-5 shrink-0 text-center tabular-nums ${active ? "text-base" : "text-xs text-slate-500"}`}>
                            {active ? (documentOnly ? <ReadOutlined /> : <PlayCircleFilled />) : number}
                          </span>
                          <span className="line-clamp-2 min-w-0 flex-1 break-words">
                            {lesson.title.startsWith(number + ". ") ? lesson.title.slice(number.length + 2) : lesson.title}
                          </span>
                          <span className={`flex shrink-0 items-center gap-1.5 text-xs tabular-nums ${active ? "text-blue-600" : "text-slate-500"}`}>
                            {documentOnly ? "文档" : lessonDuration(lesson)}
                            {lesson.isFree && isPaidCourse && !documentOnly && <span className="text-emerald-700">试听</span>}
                            {!documentOnly && lesson.coursewareUrl && <PaperClipOutlined aria-label="课件" />}
                            {!documentOnly && lesson.contentMarkdown?.includes("```") && <CodeOutlined aria-label="代码" />}
                            {lesson.hasVideo && (lesson.isLocked || lesson.accessReason === "login") && (
                              <LockOutlined aria-label={lesson.accessReason === "login" ? "视频需登录" : "需开通课程"} />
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
                        ? "border-blue-600 text-blue-700"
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
                    className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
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
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ code: CodeBlock as any }}>
                  {currentLesson.contentMarkdown}
                </ReactMarkdown>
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
                  <p className="text-sm font-semibold text-blue-600">付费课程咨询</p>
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
              <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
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
                  className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </label>

              <label className="block">
                <span className="text-sm font-semibold text-gray-800">微信号 *</span>
                <input
                  value={purchaseWechat}
                  onChange={(event) => setPurchaseWechat(event.target.value)}
                  placeholder="请输入微信号"
                  className="mt-2 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </label>

              <label className="block">
                <span className="text-sm font-semibold text-gray-800">备注</span>
                <textarea
                  value={purchaseNote}
                  onChange={(event) => setPurchaseNote(event.target.value)}
                  placeholder="可填写想咨询的问题、方便联系的时间等"
                  rows={3}
                  className="mt-2 w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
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
                className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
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
