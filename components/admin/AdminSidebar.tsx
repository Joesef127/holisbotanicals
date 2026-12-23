import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  Package,
  MessageSquareQuote,
  FileText,
  ScrollText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  ExternalLink,
  LogOut,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { images } from '@/lib';
import { useTheme } from '../../context/ThemeContext';

export interface AdminNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  badge?: number;
}

interface AdminSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  adminEmail: string | null;
  onLogout: () => void;
  packagesCount?: number;
  reviewsCount?: number;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  adminEmail,
  onLogout,
  packagesCount,
  reviewsCount,
}) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  const navItems: AdminNavItem[] = [
    { to: '/admin', label: 'Analytics', icon: BarChart3, end: true },
    { to: '/admin/packages', label: 'Packages', icon: Package, badge: packagesCount },
    { to: '/admin/reviews', label: 'Reviews', icon: MessageSquareQuote, badge: reviewsCount },
    { to: '/admin/blog', label: 'Blog Posts', icon: FileText },
    { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  const renderSidebarBody = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;

    return (
      <div className="flex flex-col h-full bg-white border-r border-border">
        {/* Header with logo + collapse/close icon at top */}
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2 py-3 px-2 border-b border-border shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="p-2 rounded-lg text-text-muted hover:text-primary hover:bg-primary/5 transition-colors"
            >
              <PanelLeftOpen className="w-5 h-5" />
            </button>
            <NavLink
              to="/admin"
              title="Holis Botanicals Admin"
              className="p-1 rounded-lg hover:bg-primary/5 transition-colors"
            >
              <img
                src={images.logo}
                alt="Holis Botanicals"
                className="h-7 w-auto object-contain"
              />
            </NavLink>
          </div>
        ) : (
          <div className="flex items-center justify-between border-b border-border h-16 px-3 shrink-0">
            <NavLink
              to="/admin"
              onClick={isMobile ? onCloseMobile : undefined}
              className="flex items-center gap-2.5 min-w-0 px-1"
            >
              <img src={images.logo} alt="Holis Botanicals" className="h-8 w-auto shrink-0" />
              <span className="text-[10px] font-bold uppercase tracking-widest bg-primary/10 text-primary px-2 py-0.5 rounded-full shrink-0">
                Admin
              </span>
            </NavLink>

            {isMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close sidebar"
                className="p-2 rounded-lg text-text-muted hover:text-text hover:bg-background transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="p-2 rounded-lg text-text-muted hover:text-primary hover:bg-primary/5 transition-colors"
              >
                <PanelLeftClose className="w-5 h-5" />
              </button>
            )}
          </div>
        )}

        {/* Navigation Links */}
        <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={isMobile ? onCloseMobile : undefined}
              title={isCollapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center rounded-xl text-sm font-medium transition-colors ${
                  isCollapsed ? 'justify-center p-3' : 'gap-3 px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-text-muted hover:text-primary hover:bg-primary/5'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="w-5 h-5 shrink-0" />
                  {!isCollapsed && (
                    <>
                      <span className="flex-1 truncate">{label}</span>
                      {typeof badge === 'number' && badge > 0 && (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-background text-text-muted border border-border'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-border space-y-2 shrink-0">
          {!isCollapsed && adminEmail && (
            <div className="px-3 py-1.5">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-text-muted/70">
                Signed in as
              </p>
              <p className="text-xs font-medium text-text truncate">{adminEmail}</p>
            </div>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isCollapsed ? (isDark ? 'Light Mode' : 'Dark Mode') : undefined}
            className={`w-full flex items-center rounded-xl text-sm font-medium text-text-muted hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer ${
              isCollapsed ? 'justify-center p-3' : 'gap-3 px-3 py-2.5'
            }`}
          >
            {isDark ? (
              <Sun className="w-4 h-4 shrink-0" />
            ) : (
              <Moon className="w-4 h-4 shrink-0" />
            )}
            {!isCollapsed && <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>}
          </button>

          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            title={isCollapsed ? 'View Live Site' : undefined}
            className={`flex items-center rounded-xl text-sm font-medium text-text-muted hover:text-primary hover:bg-primary/5 transition-colors ${
              isCollapsed ? 'justify-center p-3' : 'gap-3 px-3 py-2.5'
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>View Live Site</span>}
          </a>

          <button
            type="button"
            onClick={onLogout}
            title={isCollapsed ? 'Sign Out' : undefined}
            className={`w-full flex items-center rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors ${
              isCollapsed ? 'justify-center p-3' : 'gap-3 px-3 py-2.5'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!isCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop persistent collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
};

export default AdminSidebar;
