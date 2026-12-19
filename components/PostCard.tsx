import Link from "next/link";
import { formatDate } from "@/lib/utils";

export interface Post {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  banner?: string | null;
  created_at: string | null;
  author: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
}

export default function PostCard({ post }: { post: Post }) {
  return (
    <Link href={`/posts/${post.slug}`} className="group block">
      <article className="overflow-hidden rounded-2xl border border-zinc-200 bg-white transition hover:shadow-sm">
        {post.banner ? (
          <div className="aspect-[2/1] w-full overflow-hidden bg-zinc-100">
            <img
              src={post.banner}
              loading="lazy"
              alt={`${post.title} 封面`}
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
        <div className="p-6">
          <h2 className="mb-2 text-xl font-bold text-zinc-950 group-hover:text-brand-700">
            {post.title}
          </h2>

          {post.excerpt && (
            <p className="mb-4 line-clamp-3 leading-7 text-zinc-600">{post.excerpt}</p>
          )}

          <div className="flex items-center justify-between text-sm text-zinc-500">
            <div className="flex items-center gap-2">
              {post.author?.avatar_url && (
                <img
                  src={post.author.avatar_url}
                  alt={post.author.display_name || post.author.username}
                  className="w-8 h-8 rounded-full bg-white"
                />
              )}
              <span>
                {post.author?.display_name || post.author?.username || "匿名"}
              </span>
            </div>

            {post.created_at && (
              <time dateTime={post.created_at}>
                {formatDate(post.created_at)}
              </time>
            )}
          </div>
        </div>
      </article>
    </Link>
  );
}
