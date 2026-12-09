export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  /** Free-form category / tag */
  category: string;
  date: string;
  readTime: string;
  coverImage: string;
  content: string;
  /** 'markdown' for static posts, 'html' for Tiptap-created posts */
  contentType?: 'markdown' | 'html';
  author?: string;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
  views?: number;
}

export const BLOG_POSTS: BlogPost[] = [];

export function getAllBlogPosts(): BlogPost[] {
  return [...BLOG_POSTS];
}

export const getBlogPost = (slug: string): BlogPost | undefined => {
  return BLOG_POSTS.find(post => post.slug === slug);
};

export const getBlogPostsByCategory = (category: string): BlogPost[] => {
  return category === 'All' ? [...BLOG_POSTS] : BLOG_POSTS.filter(post => post.category === category);
};
