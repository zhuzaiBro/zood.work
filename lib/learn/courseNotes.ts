"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { browserSession } from "@/lib/auth/session";
import { platformRequest } from "@/lib/platform/http";

export type NoteKind = "note" | "discussion";
export type ReviewStatus = "pending" | "approved" | "rejected";
export type CourseNote = {
  id: string;
  courseTitle: string;
  lessonTitle: string;
  kind: NoteKind;
  body: string;
  author: string;
  mine: boolean;
  status: ReviewStatus;
  createdAt: string;
  reviewedAt: string | null;
  replyTo: string | null;
};
export type NoteDraft = { kind: NoteKind; body: string; reply: CourseNote | null };

export const kindLabel = { note: "笔记", discussion: "讨论" };
export const statusLabel = { pending: "待审核", approved: "已公开", rejected: "未通过" };

export function noteTime(value: string) {
  return new Date(value).toLocaleString("zh-CN", {
    month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  });
}

// Never use another session's token while switching accounts.
export async function noteToken(viewerId?: string) {
  if (!viewerId) return null;
  const session = await browserSession();
  if (session?.user.id !== viewerId) throw new Error("登录状态已变更，请刷新页面");
  return session.access_token;
}

type NotePage = { notes: CourseNote[]; hasMore: boolean };

export function useCourseNotes(path: string, viewerId?: string) {
  const [notes, setNotes] = useState<CourseNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);

  const load = useCallback(async (offset = 0) => {
    const seq = ++request.current;
    setLoading(true);
    setError("");
    try {
      const page = await platformRequest<NotePage>(`${path}&offset=${offset}`, {
        cache: "no-store", token: await noteToken(viewerId),
      });
      if (request.current !== seq) return;
      setNotes((previous) => {
        if (!offset) return page.notes;
        const ids = new Set(previous.map((n) => n.id));
        return [...previous, ...page.notes.filter((n) => !ids.has(n.id))];
      });
      setHasMore(page.hasMore);
    } catch (e) {
      if (request.current === seq) setError(e instanceof Error ? e.message : "加载失败，请重试");
    } finally {
      if (request.current === seq) setLoading(false);
    }
  }, [path, viewerId]);

  useEffect(() => { void load(); }, [load]);
  return { notes, hasMore, loading, error, load };
}
