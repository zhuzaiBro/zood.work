import { pageMetadata } from '@/lib/site-positioning';
import { commercePlatformFor } from '@/lib/interview/commercePlatforms';
import CommercePracticeLabel from '@/components/interview/CommercePracticeLabel';
import { notFound } from 'next/navigation';
import { PlatformError } from '@/lib/platform/client';
import Image from 'next/image';
import Link from 'next/link';
import { getCollectionPageData, type Collection, type Question } from '@/lib/interview/getCollectionPageData';
import ReferralShareButton from '@/components/interview/ReferralShareButton';
import QuestionCollectionBrowser, { type CollectionQuestionItem } from '@/components/interview/QuestionCollectionBrowser';

export const revalidate = 300;
export const dynamic = 'force-static';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { collection } = await getCollectionPageData(id).catch(() => ({ collection: null }));
  return pageMetadata({
    path: `/interview/${encodeURIComponent(id)}`,
    title: collection?.title || '面试题集',
    description: collection?.description || '按岗位练习面试题，查看参考回答和追问。',
  });
}

export default async function CollectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let collection: Collection | null = null;
  let questions: Question[] = [];
  try {
    const loaded = await getCollectionPageData(id);
    collection = loaded.collection;
    questions = loaded.questions ?? [];
  } catch (error) {
    if (!(error instanceof PlatformError) || error.status !== 404) {
      console.error('Load interview collection failed:', error);
    }
  }

  if (!collection) {
    notFound();
  }

  const browserQuestions: CollectionQuestionItem[] = questions.map((question) => ({
    id: question.id,
    title: question.title,
    difficulty: question.difficulty,
    isVip: Boolean(question.is_vip || (question.vip_level_required ?? 0) > 0),
    tags: (question.interview_question_tags ?? []).map((tagRel) => ({
      id: tagRel.interview_tags.id,
      name: tagRel.interview_tags.name,
    })),
  }));
  const platform = commercePlatformFor(collection.id);
  const icon = platform?.icon ?? collection.icon;
  const firstQuestion = browserQuestions[0] ?? null;

  return (
    <div className="min-h-screen bg-zinc-50 pb-12">
      {/* Header */}
      <div className="bg-zinc-50 pt-20 mt-[-5rem]">
        <div className="container mx-auto px-4 py-8">
          <div className="mb-8">
            <Link href="/interview" className="inline-flex items-center text-gray-500 hover:text-gray-900 transition-colors">
              <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              返回列表
            </Link>
          </div>

          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="w-24 h-24 flex-shrink-0 rounded-2xl bg-gradient-to-br from-brand-50 to-zinc-50 flex items-center justify-center overflow-hidden border border-gray-100 shadow-inner">
              {icon ? (
                icon.startsWith('http') || icon.startsWith('/') ? (
                  <Image
                    src={icon}
                    alt=""
                    width={96}
                    height={96}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-4xl">{icon}</span>
                )
              ) : (
                <div className="w-full h-full bg-brand-100" />
              )}
            </div>
            
            <div className="flex-grow space-y-4">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">{collection.title}</h1>
                {platform && <div className="mb-2 text-slate-600"><CommercePracticeLabel platform={platform} showIcon={false} /></div>}
                <p className="text-gray-600 leading-relaxed text-lg">{collection.description}</p>
              </div>
              
              <div className="flex flex-wrap gap-3">
                {firstQuestion ? (
                  <Link href={`/question/${firstQuestion.id}`} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 font-semibold text-white shadow-sm transition hover:bg-brand-700 hover:shadow">
                    开始刷题
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                  </Link>
                ) : null}
                {/* <button className="px-6 py-2 bg-white text-gray-700 border border-gray-200 rounded-full font-medium hover:bg-gray-50 transition-colors">
                  在线测验
                </button> */}
                <Link 
                  href="/mock-interview"
                  className="rounded-lg border border-gray-200 bg-white px-5 py-2.5 font-semibold text-gray-700 transition-colors hover:bg-gray-50"
                >
                  模拟面试
                </Link>
                <ReferralShareButton
                  sharePath={`/interview/${collection.id}`}
                  title={collection.title}
                  collectionId={collection.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-5 py-2.5 font-semibold text-gray-700 transition-colors hover:bg-gray-50"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="container mx-auto px-4 py-8">
        <QuestionCollectionBrowser questions={browserQuestions} />
      </div>
    </div>
  );
}
