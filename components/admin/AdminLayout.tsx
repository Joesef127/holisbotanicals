import React, { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAllPackages } from '../../hooks/usePackages';
import { useTestimonials } from '../../hooks/useTestimonials';
import { images } from '@/lib';
import AdminSidebar from './AdminSidebar';
import ThemeToggle from '../ThemeToggle';

const SIDEBAR_STORAGE_KEY = 'holis_admin_sidebar_collapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export const AdminLayout: React.FC = () => {
  const { adminEmail, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { packages } = useAllPackages();
  const { testimonials: prosReviews } = useTestimonials('prostanone');
  const { testimonials: menoReviews } = useTestimonials('menoset');

  const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col lg:flex-row">
      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-border px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open sidebar"
          className="p-2 -ml-2 rounded-lg text-text-muted hover:text-primary hover:bg-primary/5 transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <img src={images.logo} alt="Holis Botanicals" className="h-7 w-auto" />
          <span className="text-[10px] font-bold uppercase tracking-widest bg-primary/10 text-primary px-2 py-0.5 rounded-full">
            Admin
          </span>
        </div>
        <ThemeToggle className="text-text-muted hover:text-primary hover:bg-primary/5" />
      </header>

      <AdminSidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        adminEmail={adminEmail}
        onLogout={handleLogout}
        packagesCount={packages.length}
        reviewsCount={prosReviews.length + menoReviews.length}
      />

      <main className="flex-1 min-w-0 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
};

export default AdminLayout;
