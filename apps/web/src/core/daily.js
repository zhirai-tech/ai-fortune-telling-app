// Daily fortune: the API is the source of truth. When the backend is unreachable
// the last successful response for today is reused from localStorage; there is no
// local rotation fallback any more, so the page never shows invented copy.

const CACHE_KEY = 'daily-fortune:last';

function dateKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readCache(today) {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.date !== today) return null;
    if (!Array.isArray(parsed.dimensions) || parsed.dimensions.length !== 4) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(data) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    /* storage can be full or disabled; the page still renders */
  }
}

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { headers: { accept: 'application/json' }, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchDailyFortune() {
  const today = dateKey(new Date());
  try {
    const response = await fetchWithTimeout('/api/daily-fortune/today', 8000);
    if (response.ok) {
      const body = await response.json();
      const data = body?.data;
      if (data && Array.isArray(data.dimensions) && data.dimensions.length === 4) {
        writeCache(data);
        return data;
      }
    }
  } catch {
    /* fall through to the cached copy */
  }
  const cached = readCache(today);
  if (cached) return { ...cached, source: 'cache' };
  return null;
}

export function formatChineseDate(date = new Date()) {
  const d = new Date(date);
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(d);
}
