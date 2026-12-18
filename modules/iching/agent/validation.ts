import { InterpretationError } from './errors.js';
import type { ParsedModelOutput } from './types.js';

const ALLOWED_FIELDS = new Set(['plainExplanation', 'questionAnalysis', 'advice', 'limitations']);

function stripCodeFence(content: string): string {
  const trimmed = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenced?.[1]) return fenced[1].trim();
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first >= 0 && last > first) return trimmed.slice(first, last + 1);
  return trimmed;
}

function asText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new InterpretationError(
      'MODEL_OUTPUT_INVALID',
      `Model output field ${field} must be a non-empty string`,
      502,
    );
  }
  if (value.length > 6000) {
    throw new InterpretationError(
      'MODEL_OUTPUT_INVALID',
      `Model output field ${field} is too long`,
      502,
    );
  }
  return value.trim();
}

function asLimitations(value: unknown): string[] {
  if (value === undefined) return [];
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (!Array.isArray(value)) {
    throw new InterpretationError(
      'MODEL_OUTPUT_INVALID',
      'Model output field limitations must be an array of strings',
      502,
    );
  }
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new InterpretationError(
        'MODEL_OUTPUT_INVALID',
        'Model output limitations must contain only non-empty strings',
        502,
      );
    }
    result.push(item.trim());
  }
  return result;
}

export function parseModelOutput(content: string): ParsedModelOutput {
  const jsonText = stripCodeFence(content);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new InterpretationError('MODEL_OUTPUT_INVALID', 'Model output is not valid JSON', 502);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new InterpretationError(
      'MODEL_OUTPUT_INVALID',
      'Model output must be a JSON object',
      502,
    );
  }
  const record = parsed as Record<string, unknown>;
  const ignoredFields = Object.keys(record).filter((key) => !ALLOWED_FIELDS.has(key));
  return {
    plainExplanation: asText(record.plainExplanation, 'plainExplanation'),
    questionAnalysis: asText(record.questionAnalysis, 'questionAnalysis'),
    advice: asText(record.advice, 'advice'),
    limitations: asLimitations(record.limitations),
    ignoredFields,
    rawContent: content,
  };
}

function normalizeQuote(value: string): string {
  return value.replace(/\s+/g, '');
}

export function findUnsupportedQuotes(
  values: readonly string[],
  allowedTexts: readonly string[],
): string[] {
  const allowed = normalizeQuote(allowedTexts.join('\n'));
  const found = new Set<string>();
  // Keep opening and closing marks distinct. Treating either curly mark as a
  // delimiter pairs the closing mark of one short quote with the next opening
  // mark, which rejects valid shorthand such as ‘剥’卦.
  const patterns = [
    /「([^」]{1,80})」/g,
    /『([^』]{1,80})』/g,
    /‘([^’]{1,80})’/g,
    /“([^”]{1,80})”/g,
    /"([^"]{1,80})"/g,
  ];
  for (const value of values) {
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      let match = pattern.exec(value);
      while (match) {
        const quote = match[1]?.trim();
        if (quote && !allowed.includes(normalizeQuote(quote))) found.add(quote);
        match = pattern.exec(value);
      }
    }
  }
  return [...found];
}

const GENERIC_HEXAGRAM_TERMS = new Set([
  '本',
  '变',
  '主',
  '互',
  '错',
  '综',
  '之',
  '下',
  '上',
  '内',
  '外',
]);

export function findInvalidHexagramMentions(
  values: readonly string[],
  known: readonly { name: string; nameShort: string }[],
  allowedNames: readonly string[],
): string[] {
  const allowedFullNames = new Set(allowedNames);
  const allowed = new Set([
    ...allowedNames,
    ...allowedNames.map((name) => name.replace(/卦$/, '')),
  ]);
  for (const item of known) {
    if (allowedFullNames.has(item.name)) {
      allowed.add(item.nameShort);
      allowed.add(`${item.nameShort}卦`);
    }
  }
  const knownNames = new Set(known.flatMap((item) => [item.name, item.nameShort]));
  const invalid = new Set<string>();
  const joined = values.join('\n');

  for (const item of known) {
    if (!allowed.has(item.name) && joined.includes(item.name)) invalid.add(item.name);
  }
  const explicit = /([\u4e00-\u9fa5]{1,4})卦/g;
  let match = explicit.exec(joined);
  while (match) {
    const name = match[1] ?? '';
    if (name && !GENERIC_HEXAGRAM_TERMS.has(name) && !allowed.has(name) && knownNames.has(name)) {
      invalid.add(name);
    }
    match = explicit.exec(joined);
  }
  return [...invalid];
}

const LINE_LABELS: Record<string, number> = {
  初九: 1,
  初六: 1,
  九二: 2,
  六二: 2,
  九三: 3,
  六三: 3,
  九四: 4,
  六四: 4,
  九五: 5,
  六五: 5,
  上九: 6,
  上六: 6,
};

export function findInvalidLineMentions(
  values: readonly string[],
  changingLines: readonly number[],
): string[] {
  const allowed = new Set(changingLines);
  const invalid = new Set<string>();
  const labels = /初[九六]|[九六][二三四五]|上[九六]|第[一二三四五六1-6]爻/g;
  for (const value of values) {
    labels.lastIndex = 0;
    let match = labels.exec(value);
    while (match) {
      const token = match[0];
      let position: number | undefined;
      if (/^第/.test(token)) {
        const raw = token.slice(1, -1);
        const map: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
        position = map[raw] ?? Number(raw);
      } else {
        position = LINE_LABELS[token];
      }
      if (position !== undefined && !allowed.has(position)) invalid.add(token);
      match = labels.exec(value);
    }
  }
  return [...invalid];
}
