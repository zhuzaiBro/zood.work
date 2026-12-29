export interface LessonProgress {
  lesson_id: string;
  video_id: string | null;
  current_seconds: number;
  last_watched_at: string;
}

export interface CourseProgress {
  progress: LessonProgress | null;
  progresses: LessonProgress[];
}

// The course endpoint returns the latest 200 bookmarks. A lesson beyond
// that window (or a failed snapshot) can still be looked up individually.
export async function readBookmark(
  snapshot: Promise<CourseProgress | null>,
  lessonId: string | undefined,
  lookup: (lessonId: string) => Promise<CourseProgress | null>,
) {
  const data = await snapshot;
  if (!lessonId) return data?.progress ?? null;
  const row = data?.progresses.find((p) => p.lesson_id === lessonId);
  if (row) return row;
  if (data && data.progresses.length < 200) return null;
  const result = await lookup(lessonId);
  return result?.progress?.lesson_id === lessonId ? result.progress : null;
}

export function resumePosition(seconds: number, duration?: number) {
  if (!Number.isFinite(seconds) || seconds <= 5 || (duration && seconds >= duration - 5)) return 0;
  return seconds;
}

// Bookmarks use whole seconds. An fMP4 fragment for 6s may start at
// 6.045s, leaving a paused player on a frame that can never be decoded.
export function firstBufferedFrame(seconds: number, buffered: TimeRanges) {
  if (seconds <= 0) return seconds;
  for (let i = 0; i < buffered.length; i++) {
    if (seconds >= buffered.end(i)) continue;
    const start = buffered.start(i);
    return start > seconds && start - seconds <= 0.25 ? start : seconds;
  }
  return seconds;
}
