import React from 'react';
import { Link } from 'react-router-dom';
import { useSeoMeta } from '../hooks/useSeoMeta';

const NotFound: React.FC = () => {
  useSeoMeta({
    title: 'Page Not Found | Holis Botanicals',
    description: 'The page you are looking for could not be found.',
    url: '/404',
    robots: 'noindex, nofollow',
  });

  return (
    <div className="min-h-screen pt-24 flex items-center justify-center bg-background px-4">
      <div className="max-w-md w-full text-center bg-white rounded-3xl shadow-xl p-10">
        <p className="text-6xl font-bold text-primary mb-2">404</p>
        <h1 className="text-2xl font-bold text-secondary mb-3">Page not found</h1>
        <p className="text-text-muted mb-8 text-sm">
          Sorry, we couldn&apos;t find the page you were looking for. It may have moved or no longer exists.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/" className="px-6 py-3 rounded-xl bg-primary text-white font-bold hover:bg-primary/90 transition-colors">
            Back to home
          </Link>
          <Link to="/blog" className="px-6 py-3 rounded-xl border border-primary/30 text-primary font-bold hover:bg-primary/5 transition-colors">
            Read our blog
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
