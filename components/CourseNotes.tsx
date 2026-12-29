"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { platformRequest } from "@/lib/platform/http";
import {
  kindLabel, noteTime, noteToken, statusLabel, useCourseNotes,
  type CourseNote, type NoteDraft, type NoteKind,
} from "@/lib/learn/courseNotes";

type Props = {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  viewerId?: string;
  loginHref: string;
  drafts: RefObject<Map<string, NoteDraft>>;
};

export default function CourseNotes({ courseId, lessonId, lessonTitle, viewerId, loginHref, drafts }: Props) {
  const path = `/api/platform/courses/${courseId}/notes`;
  const { notes, loading, hasMore, load, error } = useCourseNotes(`${path}?lessonId=${lessonId}`, viewerId);
  // Keep unsent text only for this player session, scoped to account and lesson.
  const key = `${viewerId}:${lessonId}`;
  const [draft] = useState(() => drafts.current.get(key));
  const [kind, setKind] = useState<NoteKind>(draft?.kind ?? "note");
  const [body, setBody] = useState(draft?.body ?? "");
  const [reply, setReply] = useState<CourseNote | null>(draft?.reply ?? null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const [sent, setSent] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (body) drafts.current.set(key, { kind, body, reply });
    else drafts.current.delete(key);
  }, [body, drafts, key, kind, reply]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!viewerId || !body.trim() || sending) return;
    setSending(true);
    setProblem("");
    try {
      await platformRequest(path, {
        method: "POST", token: await noteToken(viewerId),
        body: { lessonId, kind, body: body.trim(), parentId: reply?.id },
      });
      if (drafts.current.get(key)?.body === body) drafts.current.delete(key);
      setBody("");
      setReply(null);
      setSent(true);
      await load();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "发送失败，请重试");
    } finally {
      setSending(false);
    }
  }

  function startReply(note: CourseNote) {
    setReply(note);
    setKind("discussion");
    setSent(false);
    editor.current?.focus({ preventScroll: true });
    editor.current?.closest("form")?.scrollIntoView({ block: "nearest" });
  }

  return (
    <section className="min-w-0 px-3.5 py-3 text-sm [overflow-wrap:anywhere]" aria-label="本节笔记与讨论">
      <h2 className="mb-3 flex items-baseline gap-2 font-semibold text-slate-900">
        <span className="shrink-0 text-xs font-normal text-slate-500">本节</span>
        <span className="line-clamp-2">{lessonTitle}</span>
      </h2>
      {viewerId ? (
        <form onSubmit={submit} className="space-y-2">
          <fieldset className="flex gap-1 rounded-lg bg-slate-100 p-1" disabled={sending} aria-label="内容类型">
            {(["note", "discussion"] as const).map((item) => (
              <button key={item} type="button" aria-pressed={item === kind}
                onClick={() => { setKind(item); setReply(null); setSent(false); }}
                className="flex-1 rounded-md py-1.5 text-xs font-medium text-slate-600 aria-pressed:bg-white aria-pressed:text-brand-700 aria-pressed:shadow-sm">
                {item === "note" ? "写笔记" : "发讨论"}
              </button>
            ))}
          </fieldset>
          {reply && (
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="truncate">回复 {reply.author} · {reply.body}</span>
              <button type="button" disabled={sending} className="shrink-0 text-brand-700" onClick={() => setReply(null)}>取消</button>
            </div>
          )}
          <div className="rounded-xl border border-slate-200 bg-white focus-within:border-brand-500">
            <textarea ref={editor} rows={3} maxLength={2000} value={body} required disabled={sending}
              onChange={(e) => { setBody(e.target.value); setSent(false); setProblem(""); }}
              aria-label={reply ? "回复内容" : kindLabel[kind] + "内容"}
              placeholder={reply ? "写下你的回复…" : kind === "note" ? "记下这节课的要点或心得…" : "提出一个问题，或分享你的做法…"}
              className="block w-full resize-y rounded-t-xl bg-transparent px-3 py-2 text-sm leading-6 outline-none placeholder:text-slate-400" />
            <div className="flex items-center justify-between px-2.5 pb-2">
              <span className="text-xs tabular-nums text-slate-500">{body.length} / 2000</span>
              <button type="submit" className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                disabled={!body.trim() || sending}>{sending ? "提交中…" : "提交审核"}</button>
            </div>
          </div>
          <p role="status" className="text-xs leading-5 text-slate-500">
            {sent ? "已提交审核，目前仅自己可见" : "审核通过后公开，审核前仅自己可见"}
          </p>
          {problem && <p role="alert" className="text-xs text-brand-700">{problem}</p>}
        </form>
      ) : (
        <p className="rounded-lg bg-slate-50 px-3 py-3 text-xs leading-5 text-slate-600">
          <Link className="font-semibold text-brand-700 hover:underline" href={loginHref}>登录</Link> 后可写笔记、提问和回复
        </p>
      )}
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <h3 className="font-semibold">本节交流</h3>
        <button type="button" onClick={() => void load()} disabled={loading} className="py-1 text-xs text-slate-500 hover:text-brand-700">
          {loading ? "加载中…" : "刷新"}
        </button>
      </div>
      {error && <p role="alert" className="py-3 text-xs text-brand-700">{error}</p>}
      {!notes.length && !error && !loading && (
        <p className="py-6 text-center text-xs text-slate-500">本节还没有公开的笔记或讨论</p>
      )}
      <div className="divide-y divide-slate-100">
        {notes.map((note) => (
          <article key={note.id} className="space-y-2 py-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{note.replyTo ? "回复" : kindLabel[note.kind]}</span>
              <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">{note.mine ? "我" : note.author}</span>
              <time dateTime={note.createdAt} className="text-slate-500">{noteTime(note.createdAt)}</time>
            </div>
            {note.replyTo && <blockquote className="line-clamp-2 border-l-2 border-slate-200 pl-2 text-xs leading-5 text-slate-500">{note.replyTo}</blockquote>}
            <p className="whitespace-pre-wrap leading-6 text-slate-800">{note.body}</p>
            {note.status !== "approved" ? (
              <p className="text-xs text-amber-800">{statusLabel[note.status]} · 仅自己可见</p>
            ) : viewerId && (
              <div className="flex justify-between text-xs text-slate-500">
                <span>{note.mine ? "已公开" : ""}</span>
                <button type="button" className="font-medium hover:text-brand-700" disabled={sending} onClick={() => startReply(note)}>回复</button>
              </div>
            )}
          </article>
        ))}
      </div>
      {hasMore && <button type="button" onClick={() => void load(notes.length)} disabled={loading}
        className="w-full py-3 text-xs text-slate-600 hover:text-brand-700">加载更多</button>}
    </section>
  );
}
