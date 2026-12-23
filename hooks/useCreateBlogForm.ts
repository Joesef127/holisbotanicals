import { useState, useEffect, useRef } from 'react';
import { API_BASE } from '../lib/constants';
import { broadcastContentChange } from '../utils/contentSync';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useParams } from 'react-router-dom';
import { useModal } from '../context/ModalContext';
import {
  generateSlug,
  calculateReadTime,
} from '../lib/blogStorage';
import { BLOG_TEMPLATES, type BlogTemplate } from '../lib/blogTemplates';

const EMPTY_FORM = {
  title: '',
  excerpt: '',
  category: '',
  coverImage: '',
  content: '',
  author: 'Holis Botanicals',
};

export type CreateBlogFormErrors = Partial<Record<keyof typeof EMPTY_FORM, string>>;

const useCreateBlogForm = () => {
  const navigate = useNavigate();
  const { slug: editSlug } = useParams<{ slug?: string }>();
  const isEditing = Boolean(editSlug);
  const { showConfirm } = useModal();
  const { token } = useAuth();

  const availableCategories = Array.from(
    new Set([] as string[]) // Categories will be derived dynamically in the editor
  );

  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<CreateBlogFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const [imageMode, setImageMode] = useState<'url' | 'file'>('url');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileWarning, setFileWarning] = useState('');

  const [showTemplates, setShowTemplates] = useState(false);
  const [editorKey, setEditorKey] = useState(0);

  useEffect(() => {
    if (!editSlug) return;
    fetch(`${API_BASE}/api/blog/${editSlug}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.ok ? r.json() : null)
      .then((post: { title: string; excerpt: string; category: string; coverImage: string; content: string; author?: string } | null) => {
        if (!post) return;
        setForm({
          title: post.title,
          excerpt: post.excerpt,
          category: post.category,
          coverImage: post.coverImage,
          content: post.content,
          author: post.author ?? 'Holis Botanicals',
        });
        setEditorKey(k => k + 1);
      })
      .catch(() => {});
  }, [editSlug]);

  const readTime = calculateReadTime(form.content);

  const set = (field: keyof typeof EMPTY_FORM, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
    setIsDirty(true);
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: undefined }));
  };

  const validate = (): boolean => {
    const next: CreateBlogFormErrors = {};
    if (!form.title.trim()) next.title = 'Title is required.';
    if (!form.content || form.content === '<p></p>') next.content = 'Blog body cannot be empty.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileWarning('');
    setSaveError('');
    if (file.size > 2 * 1024 * 1024) {
      setFileWarning('Image is larger than 2 MB. Please choose a smaller image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    try {
      const data = new FormData();
      data.append('file', file);
      const res = await fetch(`${API_BASE}/api/blog/upload`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: data,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) throw new Error(json.error ?? `Upload failed (${res.status})`);
      set('coverImage', json.url as string);
    } catch (err) {
      setFileWarning(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const loadTemplate = (tpl: BlogTemplate) => {
    setForm({
      title: tpl.title,
      excerpt: tpl.excerpt,
      category: tpl.category,
      coverImage: tpl.coverImage,
      content: tpl.content,
      author: tpl.author || 'Holis Botanicals',
    });
    setIsDirty(true);
    setEditorKey(k => k + 1);
    setErrors({});
    setShowTemplates(false);
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    setSaveError('');

    const slug = isEditing && editSlug ? editSlug : generateSlug(form.title);
    const body = {
      slug,
      title: form.title.trim(),
      excerpt: form.excerpt.trim(),
      category: form.category.trim() || 'General',
      date: new Date().toISOString().slice(0, 10),
      readTime,
      coverImage: form.coverImage.trim(),
      content: form.content,
      contentType: 'html',
      author: form.author.trim() || 'Holis Botanicals',
    };

    try {
      const url = isEditing ? `${API_BASE}/api/blog/${editSlug}` : `${API_BASE}/api/blog`;
      const method = isEditing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        credentials: 'include',
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error('Save failed:', err);
        setSaveError(err?.error ?? `Could not save the post (error ${res.status}). Please try again.`);
      } else {
        setIsDirty(false);
        broadcastContentChange({ resource: 'blog' });
        navigate('/admin/blog');
      }
    } catch (err) {
      console.error('Save failed:', err);
      setSaveError('Could not reach the server. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editSlug) return;
    const confirmed = await showConfirm({
      title: 'Delete post',
      message: 'Are you sure you want to delete this post? This cannot be undone.',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep post',
      destructive: true,
    });
    if (!confirmed) return;
    await fetch(`${API_BASE}/api/blog/${editSlug}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    broadcastContentChange({ resource: 'blog' });
    navigate('/admin/blog');
  };

  const handleBackNavigation = async () => {
    if (isDirty) {
      const ok = await showConfirm({
        title: 'Unsaved changes',
        message: 'You have unsaved changes. Are you sure you want to leave?',
        confirmLabel: 'Leave',
        cancelLabel: 'Stay',
        destructive: true,
      });
      if (!ok) return;
    }
    navigate('/admin/blog');
  };

  return {
    form,
    errors,
    saving,
    saveError,
    previewMode,
    setPreviewMode,
    isDirty,
    imageMode,
    setImageMode,
    fileInputRef,
    fileWarning,
    setFileWarning,
    showTemplates,
    setShowTemplates,
    editorKey,
    readTime,
    availableCategories,
    isEditing,
    editSlug,
    set,
    handleFileUpload,
    loadTemplate,
    handleSave,
    handleDelete,
    handleBackNavigation,
  };
};

export default useCreateBlogForm;
