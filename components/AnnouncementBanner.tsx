import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, ArrowRight } from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';

function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

const AnnouncementBanner: React.FC = () => {
  const { settings } = useSiteSettings();
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const bannerKey = useMemo(() => {
    const payload = `${settings.announcementText}|${settings.announcementLink}|${settings.announcementLinkLabel}`;
    return `holis_banner_dismissed_${simpleHash(payload)}`;
  }, [settings.announcementText, settings.announcementLink, settings.announcementLinkLabel]);

  const isVisible = useMemo(() => {
    if (!settings.announcementEnabled) return false;
    const text = settings.announcementText.trim();
    if (!text) return false;

    const now = Date.now();
    if (settings.announcementStartsAt) {
      const start = new Date(settings.announcementStartsAt).getTime();
      if (!Number.isNaN(start) && now < start) return false;
    }
    if (settings.announcementEndsAt) {
      const end = new Date(settings.announcementEndsAt).getTime();
      if (!Number.isNaN(end) && now > end) return false;
    }

    if (dismissedKey === bannerKey) return false;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(bannerKey) === '1') {
        return false;
      }
    } catch {
      /* ignore sessionStorage errors */
    }
    return true;
  }, [settings, bannerKey, dismissedKey]);

  if (!isVisible) return null;

  const handleDismiss = () => {
    setDismissedKey(bannerKey);
    try {
      sessionStorage.setItem(bannerKey, '1');
    } catch {
      /* ignore */
    }
  };

  const link = settings.announcementLink.trim();
  const label = settings.announcementLinkLabel.trim() || 'Learn more';
  const isInternal = link.startsWith('/') && !link.startsWith('//');
  const isExternal = link.startsWith('https://');

  return (
    <div
      role="region"
      aria-label="Store announcement"
      className="relative bg-secondary text-white text-xs sm:text-sm py-2 pl-4 pr-10 border-b border-white/10"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center">
        <span className="font-medium leading-snug">{settings.announcementText}</span>
        {isInternal && (
          <Link
            to={link}
            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline whitespace-nowrap"
          >
            {label} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
        {isExternal && (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline whitespace-nowrap"
          >
            {label} <ArrowRight className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss announcement"
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export default AnnouncementBanner;
