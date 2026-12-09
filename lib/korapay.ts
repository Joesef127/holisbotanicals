const KORAPAY_SCRIPT_SRC =
  'https://korablobstorage.blob.core.windows.net/modal-bucket/korapay-collections.min.js';

let loadPromise: Promise<void> | null = null;

/** Lazily injects the KoraPay script (only when KoraPay payment is initiated). */
export function loadKorapay(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.Korapay) return Promise.resolve();
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = KORAPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loadPromise = null;
      script.remove();
      reject(new Error('Failed to load KoraPay'));
    };
    document.head.appendChild(script);
  });
  return loadPromise;
}
