import React from 'react';
import type { BlogPost } from '../../lib/blogData';
import BlogCard from './BlogCard';

interface BlogArticleGridProps {
  posts: BlogPost[];
  totalPostCount: number;
}

const BlogArticleGrid: React.FC<BlogArticleGridProps> = ({ posts, totalPostCount }) => (
  <section className="py-16">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
      {posts.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-text-muted">
            {totalPostCount === 0
              ? 'No posts yet.'
              : 'No articles in this category yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {posts.map((post, i) => (
            <BlogCard key={post.slug} post={post} delay={i * 0.08} />
          ))}
        </div>
      )}
    </div>
  </section>
);

export default BlogArticleGrid;
