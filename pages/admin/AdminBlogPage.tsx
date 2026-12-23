import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  RefreshCw,
  Search,
  Eye,
  Pencil,
  Trash2,
  FileText,
  ImageOff,
  CheckCircle2,
} from 'lucide-react';
import { useSeoMeta } from '../../hooks/useSeoMeta';
import { useAuth } from '../../context/AuthContext';
import { useModal } from '../../context/ModalContext';
import { API_BASE } from '../../lib/constants';
import { getCategoryColor } from '../../lib/categoryColors';
import { broadcastContentChange } from '../../utils/contentSync';
import type { BlogPost } from '../../lib/blogData';
import Button from '../../components/Button';
import Skeleton from '../../components/skeleton-loaders/Skeleton';

const AdminBlogPage: React.FC = () => {
  useSeoMeta({
    title: 'Manage Blog Posts | Admin',
    description: 'Restricted access.',
    url: '/admin/blog',
    noindex: true,
  });

  const navigate = useNavigate();
  const { token } = useAuth();
  const { showConfirm, showAlert } = useModal();

  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/blog?_t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Failed to load blog posts (${res.status})`);
      const rows: unknown = await res.json();
      setPosts(Array.isArray(rows) ? (rows as BlogPost[]) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load blog posts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(posts.map((p) => p.category)))],
    [posts],
  );

  const filtered = useMemo(() => {
    let list = posts;
    if (categoryFilter !== 'All') {
      list = list.filter((p) => p.category === categoryFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q),
      );
    }
    return list;
  }, [posts, categoryFilter, search]);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleDelete = async (post: BlogPost) => {
    const confirmed = await showConfirm({
      title: 'Delete Post',
      message: `Delete "${post.title}" permanently? This cannot be undone.`,
      confirmLabel: 'Delete',
      cancelLabel: 'Keep post',
      destructive: true,
    });
    if (!confirmed) return;

    setDeletingSlug(post.slug);
    try {
      const res = await fetch(`${API_BASE}/api/blog/${post.slug}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        await showAlert({
          title: 'Delete Failed',
          message: data.error || 'Could not delete post.',
        });
        return;
      }
      broadcastContentChange({ resource: 'blog' });
      await loadPosts();
      flash(`Deleted "${post.title}" — live blog updated.`);
    } catch {
      await showAlert({
        title: 'Network Error',
        message: 'Could not connect to the server.',
      });
    } finally {
      setDeletingSlug(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text">Blog Posts</h1>
          <p className="text-sm text-text-muted mt-1">
            Create, edit, preview, and manage articles published on the Wellness Journal.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadPosts()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-white text-sm font-medium text-text-muted hover:text-primary hover:border-primary/40 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Button size="sm" onClick={() => navigate('/admin/blog/create')} className="gap-2">
            <PlusCircle className="w-4 h-4" />
            New Post
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="mb-6 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts by title, excerpt, or slug…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All Categories' : c}
            </option>
          ))}
        </select>
      </div>

      {loading && posts.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white border border-border rounded-2xl p-4 flex items-center gap-4">
              <Skeleton className="w-20 h-14 rounded-lg shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : !loading && error && posts.length === 0 ? (
        <div className="bg-white border border-red-200 rounded-2xl p-8 text-center">
          <p className="text-sm text-red-700 mb-4">{error}</p>
          <Button size="sm" onClick={() => void loadPosts()}>
            Retry
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-border rounded-2xl p-12 text-center">
          <FileText className="w-10 h-10 text-text-muted/40 mx-auto mb-3" />
          <p className="text-text font-semibold mb-1">No posts found</p>
          <p className="text-sm text-text-muted mb-5">
            {posts.length === 0 ? 'Publish your first article to get started.' : 'Try a different filter.'}
          </p>
          {posts.length === 0 && (
            <Button size="sm" onClick={() => navigate('/admin/blog/create')} className="gap-2">
              <PlusCircle className="w-4 h-4" />
              Create First Post
            </Button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-border rounded-2xl overflow-hidden shadow-xs divide-y divide-border">
          {filtered.map((post) => (
            <div
              key={post.slug}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:bg-background/60 transition-colors"
            >
              <div className="w-full sm:w-28 h-36 sm:h-18 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                {post.coverImage ? (
                  <img src={post.coverImage} alt={post.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300">
                    <ImageOff className="w-5 h-5" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${getCategoryColor(post.category)}`}>
                    {post.category}
                  </span>
                  <span className="text-xs text-text-muted">
                    {post.date} · {post.readTime}
                  </span>
                  {typeof post.views === 'number' && (
                    <span className="text-xs text-text-muted">· {post.views.toLocaleString()} views</span>
                  )}
                </div>
                <h3 className="font-bold text-text text-base truncate">{post.title}</h3>
                <p className="text-xs text-text-muted truncate mt-0.5">{post.excerpt}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`/blog/${post.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium text-text hover:bg-background transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </a>
                <Link
                  to={`/admin/blog/edit/${post.slug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium text-primary hover:bg-primary/5 hover:border-primary/40 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </Link>
                <button
                  type="button"
                  disabled={deletingSlug === post.slug}
                  onClick={() => void handleDelete(post)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingSlug === post.slug ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminBlogPage;
