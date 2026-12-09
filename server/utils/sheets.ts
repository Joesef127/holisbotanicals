/**
 * Server-side Google Sheets sync. The webhook URL is a server-only secret
 * (SHEETS_WEBHOOK_URL) and is never exposed to the browser bundle.
 */
export async function syncToSheet(payload: Record<string, unknown>): Promise<boolean> {
  const url = process.env.SHEETS_WEBHOOK_URL || process.env.VITE_SHEETS_WEBHOOK_URL;
  if (!url) return false;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch (err) {
    console.error('[sheets] sync failed:', err);
    return false;
  }
}
