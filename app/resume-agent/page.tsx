import { pageMetadata } from '@/lib/site-positioning';
import ResumeOptimizerClient from "@/components/resume/ResumeOptimizerClient";

export const metadata = pageMetadata({
  path: '/resume-agent',
  title: '简历优化｜AI 求职助手',
  description: '上传或粘贴简历，按目标岗位优化工作经历，预览三种排版，导出 HTML 或打印为 PDF。',
});

export default function ResumeAgentPage() {
  return (
    <div className="min-h-[calc(100vh-var(--site-header-height))] bg-zinc-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <h1 className="sr-only">简历优化</h1>
        <ResumeOptimizerClient />
      </div>
    </div>
  )
}
