import { pageMetadata } from '@/lib/site-positioning';
import JobAgentClient from "@/components/jobs/JobAgentClient";

export const metadata = pageMetadata({
  path: '/jobs/agent',
  title: '岗位助手｜按技能和工作方式找出海岗位',
  description: '输入目标岗位、技能和工作方式，查找适合你的 AI出海、增长运营和远程工作机会。',
});

export default function JobAgentPage() {
  return <JobAgentClient />;
}
