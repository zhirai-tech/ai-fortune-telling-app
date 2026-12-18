import type { ChatClient } from '../iching/agent/types.js';

export const DAILY_DIMENSION_KEYS = ['wealth', 'health', 'career', 'love'] as const;

export type DailyDimensionKey = (typeof DAILY_DIMENSION_KEYS)[number];

export interface DailyDimension {
  readonly key: DailyDimensionKey;
  readonly label: string;
  readonly icon: string;
  readonly summary: string;
  readonly do: string;
  readonly avoid: string;
}

export type DailyFortuneSource = 'ai' | 'baseline';

export interface DailyFortune {
  readonly date: string;
  readonly overall: string;
  readonly dimensions: readonly DailyDimension[];
  /** Short AI accent for the day; null until a model has supplied a valid one. */
  readonly keyword: string | null;
  readonly tip: string | null;
  readonly source: DailyFortuneSource;
  readonly generatedAt: string;
  readonly model: string | null;
}

export interface DailyAccent {
  readonly keyword: string;
  readonly tip: string;
}

export interface DailyFortuneService {
  /** True when a local model client is configured; the API works either way. */
  readonly available: boolean;
  readonly model: string | null;
  /** Fast read: returns the cached/baseline fortune and starts AI accent generation in the background. */
  getToday(dateKey?: string): Promise<DailyFortune>;
  /** Awaits the AI accent when a model is configured; used by tests and warm-up. */
  warm(dateKey?: string): Promise<DailyFortune>;
}

export interface DailyFortuneServiceConfig {
  readonly client: ChatClient | null;
  readonly model: string | null;
  readonly now?: () => Date;
  /** How long a failed model call is skipped before retrying. Defaults to 10 minutes. */
  readonly retryAfterMs?: number;
}
