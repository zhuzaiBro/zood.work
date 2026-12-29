"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert, App, Button, Card, Empty, Popconfirm, Result, Segmented, Skeleton, Space, Tag } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { useUser, useAuthResolved } from "@/store/userStore";
import { platformRequest } from "@/lib/platform/http";
import { kindLabel, noteTime, noteToken, statusLabel, useCourseNotes, type ReviewStatus } from "@/lib/learn/courseNotes";

const path = "/api/platform/admin/course-notes";

export default function CourseNotesPage() {
  const user = useUser();
  const resolved = useAuthResolved();
  const [status, setStatus] = useState<ReviewStatus>("pending");
  if (!user && !resolved) return <Skeleton active />;
  if (!user) return (
    <Result status="403" title="请先登录管理员账号"
      extra={<Link href="/login?redirect=/admin/course-notes">去登录</Link>} />
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-2xl font-semibold">笔记与讨论审核</h1>
      <Segmented<ReviewStatus> value={status} onChange={setStatus}
        options={(Object.keys(statusLabel) as ReviewStatus[]).map((value) => ({ value, label: statusLabel[value] }))} />
      <ReviewQueue key={`${user.id}:${status}`} status={status} viewerId={user.id} />
    </div>
  );
}

function ReviewQueue({ status, viewerId }: { status: ReviewStatus; viewerId: string }) {
  const { message } = App.useApp();
  const { notes, load, hasMore, error, loading } = useCourseNotes(`${path}?status=${status}`, viewerId);
  const [saving, setSaving] = useState("");

  async function review(id: string, next: "approved" | "rejected") {
    if (saving) return;
    setSaving(id);
    try {
      await platformRequest(`${path}/${id}`, {
        method: "PATCH", token: await noteToken(viewerId), body: { status: next },
      });
      message.success(next === "approved" ? "审核通过，已公开" : "已拒绝，内容仍仅作者可见");
    } catch (e) {
      message.error(e instanceof Error ? e.message : "审核失败，请稍后重试");
    } finally {
      await load();
      setSaving("");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-slate-600">通过后所有人可见，未通过的内容仅作者可见。</span>
        <Button icon={<ReloadOutlined />} loading={loading} disabled={!!saving} onClick={() => void load()}>刷新</Button>
      </div>
      {error && <Alert showIcon type="error" message={error} />}
      {loading && !notes.length && <Card><Skeleton active /></Card>}
      {!loading && !error && !notes.length && <Card><Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={status === "pending" ? "暂无待审核的笔记或讨论" : "暂无审核记录"} /></Card>}
      {notes.map((note) => (
        <Card key={note.id}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Tag color={note.kind === "note" ? "blue" : "purple"}>{note.replyTo ? "回复" : kindLabel[note.kind]}</Tag>
            <strong className="break-all">{note.author}</strong>
            <span className="text-sm text-slate-500">{noteTime(note.createdAt)} 提交</span>
          </div>
          <p className="mt-2 text-sm text-slate-500">{note.courseTitle} / {note.lessonTitle}</p>
          {note.replyTo && <blockquote className="mt-4 border-l-2 border-slate-300 pl-3 text-slate-500 [overflow-wrap:anywhere]">回复原文 · {note.replyTo}</blockquote>}
          <p className="my-4 whitespace-pre-wrap text-base leading-7 [overflow-wrap:anywhere]">{note.body}</p>
          {status === "pending" ? (
            <Space>
              <Popconfirm title="通过后将在课程页公开这条内容" okText="通过并公开" cancelText="取消"
                disabled={!!saving || loading} onConfirm={() => review(note.id, "approved")}>
                <Button type="primary" loading={saving === note.id} disabled={!!saving || loading}>通过并公开</Button>
              </Popconfirm>
              <Popconfirm title="拒绝后仅作者可见" okText="确认拒绝" cancelText="取消"
                disabled={!!saving || loading} onConfirm={() => review(note.id, "rejected")}>
                <Button disabled={!!saving || loading}>拒绝</Button>
              </Popconfirm>
            </Space>
          ) : <span className="text-sm text-slate-500">{note.reviewedAt && noteTime(note.reviewedAt)} · {statusLabel[note.status]}</span>}
        </Card>
      ))}
      {hasMore && <Button block loading={loading} disabled={!!saving} onClick={() => void load(notes.length)}>加载更多</Button>}
    </div>
  );
}
