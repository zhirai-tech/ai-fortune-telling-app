import type { ChatMessage } from '../iching/agent/types.js';
import type { DailyAccent, DailyFortune } from './types.js';

export class DailyOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DailyOutputError';
  }
}

const FORBIDDEN_PATTERNS = ['保证', '必然', '一定会', '必定', '包你', '百分之百', '命中注定'];

function buildDraft(fortune: DailyFortune): string {
  const dimensions = fortune.dimensions
    .map(
      (dimension) =>
        `${dimension.label}：${dimension.summary}（宜：${dimension.do}；忌：${dimension.avoid}）`,
    )
    .join('\n');
  return `今日总览：${fortune.overall}\n${dimensions}`;
}

/**
 * The local 7B model reliably writes short copy but ignores length instructions for
 * long paragraphs, so the model only supplies two short accents. The four-dimension
 * copy always comes from the reviewed baseline.
 */
export function buildDailyPrompt(fortune: DailyFortune): readonly ChatMessage[] {
  const system = `你是中文生活编辑。请从用户给的今日运势底稿里提炼两样东西：
1. keyword：今天的主题词，2 到 5 个汉字，不要标点，不要解释，例如「收」「守」「缓」「先稳后动」。
2. tip：一句今天就能照做的提醒，12 到 30 个汉字，具体、口语、可执行，不要空话，不承诺结果。
只输出 JSON，不要解释：「{"keyword":"……","tip":"……"}」`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: buildDraft(fortune) },
  ];
}

/** A single corrective retry when the first answer fails validation. */
export function buildDailyRepairPrompt(
  fortune: DailyFortune,
  reason: string,
): readonly ChatMessage[] {
  const base = buildDailyPrompt(fortune);
  return [
    ...base,
    {
      role: 'user',
      content: `上一次输出不合格：${reason}。请重新输出，keyword 2 到 5 个汉字，tip 12 到 30 个汉字，只输出 JSON，不要解释。`,
    },
  ];
}

function extractJson(content: string): string {
  const trimmed = content.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  const start = withoutFence.indexOf('{');
  const end = withoutFence.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new DailyOutputError('model output contains no JSON object');
  }
  return withoutFence.slice(start, end + 1);
}

function normalizeKeyword(value: string): string {
  return value.replace(/[「」『』"'\u2018\u2019\u201c\u201d，。；：！？、,.;:!?\s]/g, '');
}

function readKeyword(value: unknown): string {
  if (typeof value !== 'string') throw new DailyOutputError('keyword is not a string');
  const keyword = normalizeKeyword(value);
  const length = [...keyword].length;
  if (length < 2 || length > 5) {
    throw new DailyOutputError(`keyword length ${length} is outside 2..5`);
  }
  return keyword;
}

function readTip(value: unknown): string {
  if (typeof value !== 'string') throw new DailyOutputError('tip is not a string');
  const tip = value.trim();
  const length = [...tip].length;
  if (length < 10 || length > 40) {
    throw new DailyOutputError(`tip length ${length} is outside 10..40`);
  }
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (tip.includes(pattern)) throw new DailyOutputError(`tip contains "${pattern}"`);
  }
  return tip;
}

/**
 * Rejects any malformed or over-claiming accent so the caller keeps the baseline
 * instead of publishing unverified copy.
 */
export function parseDailyOutput(content: string): DailyAccent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJson(content));
  } catch (error) {
    if (error instanceof DailyOutputError) throw error;
    throw new DailyOutputError('model output is not valid JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new DailyOutputError('model output is not a JSON object');
  }
  const record = parsed as Record<string, unknown>;
  return { keyword: readKeyword(record.keyword), tip: readTip(record.tip) };
}
