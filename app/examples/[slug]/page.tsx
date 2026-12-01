import { notFound, permanentRedirect } from 'next/navigation';
import { careerDirections } from '@/lib/career-directions';

export const dynamicParams = false;

export function generateStaticParams() {
  return careerDirections.map(direction => ({ slug: direction.example.slug }));
}

export default async function PreviousExamplePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const direction = careerDirections.find(item => item.example.slug === slug);
  if (!direction) notFound();
  permanentRedirect('/directions/' + direction.slug + '#work-example');
}
