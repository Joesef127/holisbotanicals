import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { BlogPost } from '../../lib/blogData';
import DOMPurify from 'dompurify';
import Button from '../Button';

interface BlogPostBodyProps {
  post: BlogPost;
}

const BlogPostBody: React.FC<BlogPostBodyProps> = ({ post }) => {
  const navigate = useNavigate();
  const isMenopause = /menopaus|menoset|women|female|hot flash/i.test(`${post.category} ${post.title}`);
  const product = isMenopause
    ? { name: 'Menoset', path: '/menoset', blurb: 'Menoset is a NAFDAC-registered herbal formulation from Holis Botanicals designed to support women through menopause.' }
    : { name: 'Prostanone', path: '/prostanone', blurb: 'Prostanone, from Holis Botanicals, combines eight clinically-studied plant compounds in a NAFDAC-registered formulation designed for Nigerian men.' };

  return (
    <motion.article
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, delay: 0.1 }}
      className="max-w-4xl xl:max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-20"
    >
      {post.contentType === 'html' ? (
        <div className="blog-content" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(post.content) }} />
      ) : (
        <div className="blog-content">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
        </div>
      )}

      {/* CTA */}
      <div className="mt-14 bg-linear-to-br from-primary/5 to-accent/10 border border-primary/20 rounded-2xl p-8 text-center">
        <h3 className="text-xl font-bold text-secondary mb-2">Explore {product.name} by Holis Botanicals</h3>
        <p className="text-text-muted mb-6 text-sm max-w-md mx-auto">
          {product.blurb}
        </p>
        <Button
          size="sm"
          onClick={() => { navigate(product.path) }}
          className="inline-flex items-center gap-2 bg-primary text-white px-8 py-3 rounded-xl font-bold hover:bg-primary/90 transition-colors"
        >
          Learn About {product.name}
        </Button>
      </div>
    </motion.article>
  );
}
export default BlogPostBody;
