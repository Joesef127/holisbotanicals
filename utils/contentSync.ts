export type ContentResource = 'packages' | 'testimonials' | 'blog' | 'settings';
export type ContentProductId = 'prostanone' | 'menoset';

export interface ContentSyncEvent {
  resource: ContentResource;
  productId?: ContentProductId;
  timestamp: number;
}

const CHANNEL_NAME = 'holis-content-sync';
const STORAGE_KEY = 'holis_content_sync_event';

/**
 * Notifies all open tabs (and same-tab listeners via storage fallback if needed)
 * whenever admin updates packages, testimonials, or blog posts.
 */
export function broadcastContentChange(
  event: Omit<ContentSyncEvent, 'timestamp'>,
): void {
  const payload: ContentSyncEvent = { ...event, timestamp: Date.now() };

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    /* ignore BroadcastChannel errors */
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    /* ignore storage quota/privacy errors */
  }
}

export function subscribeContentChange(
  handler: (event: ContentSyncEvent) => void,
): () => void {
  let channel: BroadcastChannel | null = null;

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (msg: MessageEvent<ContentSyncEvent>) => {
        if (msg.data?.resource) handler(msg.data);
      };
    }
  } catch {
    channel = null;
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue) as ContentSyncEvent;
      if (parsed?.resource) handler(parsed);
    } catch {
      /* ignore malformed JSON */
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    try {
      channel?.close();
    } catch {
      /* ignore */
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}
