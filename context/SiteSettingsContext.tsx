import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_BASE } from '../lib/constants';
import { subscribeContentChange } from '../utils/contentSync';

export interface PublicSiteSettings {
  whatsappNumber: string;
  supportEmail: string;
  supportHours: string;
  deliveryEtaLagos: string;
  deliveryEtaOther: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  announcementLinkLabel: string;
  announcementStartsAt: string | null;
  announcementEndsAt: string | null;
}

export const DEFAULT_PUBLIC_SETTINGS: PublicSiteSettings = {
  whatsappNumber: '2348155931140',
  supportEmail: 'support@holisbotanicals.com',
  supportHours: 'Mon-Sat, 9AM-6PM WAT',
  deliveryEtaLagos: 'Same-day / 24 hours',
  deliveryEtaOther: '2–4 business days',
  announcementEnabled: false,
  announcementText: '',
  announcementLink: '',
  announcementLinkLabel: 'Learn more',
  announcementStartsAt: null,
  announcementEndsAt: null,
};

interface SiteSettingsContextValue {
  settings: PublicSiteSettings;
  loaded: boolean;
  refetch: (options?: { bustCache?: boolean }) => Promise<void>;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue>({
  settings: DEFAULT_PUBLIC_SETTINGS,
  loaded: false,
  refetch: async () => {},
});

export const SiteSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<PublicSiteSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  const refetch = useCallback(async (options?: { bustCache?: boolean }) => {
    try {
      const qs = options?.bustCache ? `?_t=${Date.now()}` : '';
      const res = await fetch(`${API_BASE}/api/settings/public${qs}`, {
        cache: options?.bustCache ? 'no-store' : 'default',
      });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<PublicSiteSettings>;
      if (data && typeof data === 'object') {
        setSettings((prev) => ({
          ...prev,
          ...data,
        }));
        setLoaded(true);
      }
    } catch {
      /* keep current/default settings when offline */
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  useEffect(() => {
    const unsub = subscribeContentChange((event) => {
      if (event.resource === 'settings') {
        void refetch({ bustCache: true });
      }
    });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refetch({ bustCache: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refetch]);

  return (
    <SiteSettingsContext.Provider value={{ settings, loaded, refetch }}>
      {children}
    </SiteSettingsContext.Provider>
  );
};

export function useSiteSettings(): SiteSettingsContextValue {
  return useContext(SiteSettingsContext);
}
