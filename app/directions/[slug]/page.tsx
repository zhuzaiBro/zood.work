import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { careerDirections } from '@/lib/career-directions';

export const dynamicParams = false;

export function generateStaticParams() {
  return careerDirections.map(({ slug }) => ({ slug }));
}

type PageProps = { params: Promise<{ slug: string }> };

async function getDirection(params: PageProps['params']) {
  const { slug } = await params;
  return careerDirections.find(direction => direction.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { role: title, intro: description, scene, sceneAlt, slug } = await getDirection(params);
  const url = '/directions/' + slug;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images: [{ url: scene, width: 720, height: 480, alt: sceneAlt }] },
    twitter: { card: 'summary_large_image', title, description, images: [scene] },
  };
}

function ProductPage() {
  return (
    <>
      <h3 className="text-2xl font-bold tracking-tight text-slate-950">把手冲咖啡装进通勤包</h3>
      <p className="mt-4">出门少带一件占地方的器具。这个滤杯收起时厚约 2 厘米，能放进包的侧袋。到办公室后，把它完全展开，稳稳架在马克杯上，放入一张 01 号锥形滤纸，就可以冲一杯自己的咖啡。</p>
      <p className="mt-3">用完取出滤纸，手洗滤杯，晾干后再折叠收纳。</p>
      <dl className="my-6 grid grid-cols-3 gap-2 border-y border-slate-200 py-4 text-sm">
        <div><dt className="text-slate-600">折叠厚度</dt><dd className="mt-1 font-semibold text-slate-950">约 2 厘米</dd></div>
        <div><dt className="text-slate-600">适配滤纸</dt><dd className="mt-1 font-semibold text-slate-950">01 号锥形</dd></div>
        <div><dt className="text-slate-600">日常清洁</dt><dd className="mt-1 font-semibold text-slate-950">手洗晾干</dd></div>
      </dl>
      <div lang="en">
        <h4 className="text-xl font-semibold leading-snug tracking-tight text-slate-950">Foldaway Pour-Over Dripper</h4>
        <p className="mt-3">Make room for good coffee, even on a commute. This dripper folds down to about 2 cm thick and slips into a side pocket. At your desk, open it fully, rest it securely on your mug and add a size 01 cone filter. You’re ready to brew.</p>
        <p className="mt-3">After your last cup, discard the paper filter, wash the dripper by hand and let it air-dry before folding it away.</p>
      </div>
    </>
  );
}

function RetailProposal() {
  return (
    <>
      <h3 className="text-2xl font-bold tracking-tight text-slate-950">给榆巷咖啡的试售邀约</h3>
      <p className="mt-2 text-sm text-slate-600">榆巷咖啡是一家虚构的独立咖啡店，每周六会请客人来店试喝当季咖啡豆。</p>
      <div lang="en" className="my-5 space-y-3 border-y border-slate-200 py-5">
        <h4 className="text-lg font-semibold leading-snug text-slate-950">A two-week pour-over trial for Elm Lane Coffee</h4>
        <p>Hi Maya,</p>
        <p>At Saturday’s tasting, two guests asked how to brew your house beans at home. Could we put a foldaway dripper next to those beans for your next two tastings? I’ll bring a demo unit and filters so guests can try the same setup they’d take home.</p>
        <p>I’d leave 12 drippers with you for 14 days, with no upfront payment. At US$20 per sale, Elm Lane keeps US$8 and pays us US$12. On day 14 we’ll count what sold together. I’ll send a prepaid return label for the rest.</p>
        <p>Would Tuesday at 10 a.m. work for a 15-minute brew with your baristas?</p>
        <p>Thanks,<br />Lin</p>
      </div>
      <h4 className="text-lg font-semibold text-slate-950">店主拿到的试售条件</h4>
      <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-slate-400">
        <li>12 只可售滤杯，另配 1 只演示样品和滤纸，试售 14 天。</li>
        <li>每卖出 1 只，门店留 8 美元，品牌收 12 美元。售出 7 只，门店留 56 美元。</li>
        <li>第 14 天双方盘点，只结算已售数量。剩余库存由品牌承担退运费。</li>
      </ul>
    </>
  );
}

const careNote = '取出滤纸，手洗滤杯，晾干后再折叠收纳。';

const buyerQuestions = [
  {
    question: '该买哪种滤纸？', englishQuestion: 'Which filters fit?',
    answer: '选 01 号锥形滤纸。先把滤杯完全展开并平稳架好，再放入滤纸。',
    englishAnswer: 'Use a size 01 cone filter. Open the dripper fully and set it securely on your mug before inserting the filter.',
    section: '冲泡', note: '完全展开滤杯，稳稳架在杯上，放入 01 号锥形滤纸。',
  },
  {
    question: '折起来有多厚？', englishQuestion: 'How small does it pack?',
    answer: '完全折叠后厚约 2 厘米。如果打算放进侧袋，可以先量一下袋内的空间。',
    englishAnswer: 'It folds to about 2 cm thick. If you plan to carry it in a side pocket, check the space inside your pocket first.',
    section: '收纳', note: '滤杯完全折叠后厚约 2 厘米。',
  },
  {
    question: '用完怎么清洁？', englishQuestion: 'How do I clean it?',
    answer: '取出用过的滤纸，手洗滤杯。等它晾干后再折起来放进包里。',
    englishAnswer: 'Discard the used filter, wash the dripper by hand and let it air-dry before folding or packing it.',
    section: '清洁', note: careNote,
  },
  {
    question: '能放进洗碗机吗？', englishQuestion: 'Is it dishwasher-safe?',
    answer: '手册只给出了手洗方法，未说明是否适用洗碗机。建议先按手册手洗，再晾干收纳。',
    englishAnswer: 'The guide specifies hand washing and doesn’t say whether the dripper is dishwasher-safe. Please wash it by hand and let it air-dry.',
    section: '清洁', note: careNote,
  },
];

function ProductQuestions() {
  return (
    <>
      <h3 className="text-2xl font-bold tracking-tight text-slate-950">买家会怎么问？</h3>
      <p className="mb-5 mt-2 text-sm text-slate-600">点开下面四个问题中的一个，查看中英文答复和对应的手册原文。</p>
      <div className="divide-y divide-slate-200 border-y border-slate-200">
        {buyerQuestions.map((item, index) => (
          <details key={item.question} name="buyer-question" open={index === 0} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded py-4 text-slate-950 focus-visible:outline-2 focus-visible:outline-blue-700 [&::-webkit-details-marker]:hidden">
              <span><span className="block font-semibold">{item.question}</span><span lang="en" className="block text-sm text-slate-600">{item.englishQuestion}</span></span>
              <span aria-hidden="true" className="text-2xl font-light leading-none text-blue-700 group-open:hidden">+</span>
              <span aria-hidden="true" className="hidden text-2xl font-light leading-none text-blue-700 group-open:inline">−</span>
            </summary>
            <div className="space-y-2 pb-5">
              <p>{item.answer}</p>
              <p lang="en" className="text-slate-600">{item.englishAnswer}</p>
              <blockquote className="mt-3 border-l-2 border-sky-300 pl-3 text-sm text-slate-600">手册 · {item.section}<span className="mt-1 block text-slate-700">{item.note}</span></blockquote>
            </div>
          </details>
        ))}
      </div>
    </>
  );
}

const sampleContents = {
  'foldaway-product-page': ProductPage,
  'coffee-retail-pilot': RetailProposal,
  'bilingual-product-faq': ProductQuestions,
};

export default async function CareerDirectionPage({ params }: PageProps) {
  const direction = await getDirection(params);
  const { example } = direction;
  const Content = sampleContents[example.slug];
  return (
    <div className="mx-auto max-w-6xl px-5 pb-16 pt-5 text-slate-800 sm:px-8 sm:pt-8">
      <Link href="/#career-directions" className="inline-flex min-h-11 items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-700">
        <span aria-hidden="true">←</span> 返回首页选方向
      </Link>
      <header className="mb-7 mt-3 border-b border-slate-200 pb-7 sm:mb-9 sm:pb-9">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl">{direction.role}</h1>
        <p className="mt-2 text-lg text-slate-700">{direction.intro}</p>
        <div className="mt-5 grid gap-5 text-sm leading-7 sm:grid-cols-2 sm:gap-10 sm:text-base">
          <div><h2 className="font-bold text-slate-950">日常工作</h2><p className="mt-1">{direction.dayToDay}</p></div>
          <div><h2 className="font-bold text-slate-950">从哪里入手</h2><p className="mt-1">{direction.firstStep}</p></div>
        </div>
      </header>
      <section id="work-example" aria-labelledby="example-title" className="grid scroll-mt-[calc(var(--site-header-height)+1rem)] items-start gap-6 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] lg:gap-10">
        <div className="min-w-0 lg:sticky lg:top-[calc(var(--site-header-height)+1.5rem)]">
          <p className="text-sm font-semibold text-blue-700">原创教学作品示例</p>
          <h2 id="example-title" className="mb-4 mt-2 text-2xl font-bold leading-tight tracking-tight text-slate-950 sm:text-3xl">{example.title}</h2>
          <Image src={example.image} alt={example.alt} width={1080} height={720}
            sizes="(min-width: 1024px) 425px, (min-width: 640px) 640px, 100vw"
            className="aspect-[3/2] w-full rounded-2xl object-cover" />
        </div>
        <article aria-labelledby="example-title" className="min-w-0 rounded-2xl border border-slate-200 bg-white px-5 py-6 text-base leading-7 sm:px-8 sm:py-8">
          <Content />
          <div className="mt-6 border-t border-slate-200 pt-3">
            <Link href={direction.practiceHref} className="inline-flex min-h-11 items-center gap-2 rounded font-semibold text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-blue-700">
              {direction.practice}<span aria-hidden="true">→</span>
            </Link>
          </div>
        </article>
      </section>
    </div>
  );
}
