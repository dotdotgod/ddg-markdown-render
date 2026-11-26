import { notFound } from 'next/navigation';
import { loadPost } from '../../../lib/content';

export default async function Post({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const data = loadPost((await params).slug, (await searchParams).q ?? '');
  if (!data) notFound();
  return <><h1>{data.title}</h1><p>{data.description}</p><p>Query: {data.query}</p></>;
}
