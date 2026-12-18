import type { ChatClient } from '../iching/agent/types.js';
import { buildBaselineFortune } from './content.js';
import { buildDailyPrompt, buildDailyRepairPrompt, parseDailyOutput } from './prompt.js';
import type { DailyFortune, DailyFortuneService, DailyFortuneServiceConfig } from './types.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 8;
const MAX_ATTEMPTS = 2;

interface CacheEntry {
  fortune: DailyFortune;
  expiresAt: number;
  retryAt: number;
}

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
  );
}

function nextLocalMidnight(dateKey: string): number {
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(5, 7));
  const day = Number(dateKey.slice(8, 10));
  return new Date(year, month - 1, day + 1).getTime();
}

function describeFailure(error: unknown): string {
  return error instanceof Error ? error.message : '格式不正确';
}

/**
 * Daily fortune service.
 *
 * The four-dimension reading is deterministic per date and always available, so the
 * page renders instantly and identically on every device. When a local model is
 * configured the service asks it for two short accents (today's keyword and one
 * actionable line) in the background, validates them and caches the result until the
 * next local midnight. A rejected answer keeps the baseline and is retried once with
 * the rejection reason, then backed off for `retryAfterMs`.
 */
export function createDailyFortuneService(config: DailyFortuneServiceConfig): DailyFortuneService {
  const now = config.now ?? (() => new Date());
  const retryAfterMs = config.retryAfterMs ?? 10 * 60 * 1000;
  const client: ChatClient | null = config.client;
  const model: string | null = config.model;
  const structured = client !== null && model !== null;
  const cache = new Map<string, CacheEntry>();
  const pending = new Map<string, Promise<DailyFortune>>();

  function prune(reference: number): void {
    for (const [key, entry] of cache) {
      if (entry.expiresAt + KEEP_DAYS * DAY_MS < reference) cache.delete(key);
    }
  }

  function entryFor(dateKey: string): CacheEntry {
    const reference = now().getTime();
    const existing = cache.get(dateKey);
    if (existing && existing.expiresAt > reference) return existing;
    const entry: CacheEntry = {
      fortune: buildBaselineFortune(dateKey, new Date(reference).toISOString()),
      expiresAt: nextLocalMidnight(dateKey),
      retryAt: 0,
    };
    cache.set(dateKey, entry);
    prune(reference);
    return entry;
  }

  async function generate(baseline: DailyFortune): Promise<DailyFortune> {
    if (!client || !model) return baseline;
    let failure: unknown = null;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const messages =
        attempt === 0
          ? buildDailyPrompt(baseline)
          : buildDailyRepairPrompt(baseline, describeFailure(failure));
      const result = await client.chat(model, messages, {
        label: 'daily.accent',
        temperature: attempt === 0 ? 0.8 : 0.6,
        maxTokens: 200,
      });
      try {
        const accent = parseDailyOutput(result.content);
        return {
          ...baseline,
          ...accent,
          source: 'ai',
          generatedAt: now().toISOString(),
          model: result.model,
        };
      } catch (error) {
        failure = error;
      }
    }

    throw failure instanceof Error ? failure : new Error('daily accent rejected');
  }

  function ensure(dateKey: string): Promise<DailyFortune> {
    const running = pending.get(dateKey);
    if (running) return running;
    const entry = entryFor(dateKey);
    if (!client || !model || entry.fortune.source === 'ai') return Promise.resolve(entry.fortune);
    if (entry.retryAt > now().getTime()) return Promise.resolve(entry.fortune);

    const task = (async () => {
      try {
        const polished = await generate(entry.fortune);
        const current = cache.get(dateKey) ?? entry;
        cache.set(dateKey, { ...current, fortune: polished, retryAt: 0 });
        return polished;
      } catch (error) {
        const current = cache.get(dateKey) ?? entry;
        current.retryAt = now().getTime() + retryAfterMs;
        console.warn(`[daily] ${dateKey}: baseline kept (${describeFailure(error)})`);
        return current.fortune;
      } finally {
        pending.delete(dateKey);
      }
    })();
    pending.set(dateKey, task);
    return task;
  }

  return {
    available: structured,
    model,
    async getToday(dateKey = localDateKey(now())) {
      const entry = entryFor(dateKey);
      if (entry.fortune.source !== 'ai') void ensure(dateKey);
      return entry.fortune;
    },
    async warm(dateKey = localDateKey(now())) {
      return ensure(dateKey);
    },
  };
}
