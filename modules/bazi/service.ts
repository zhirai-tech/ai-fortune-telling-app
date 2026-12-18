import type { ChatClient, ChatMessage } from '../iching/agent/types.js';
import { createBaziChart } from './engine.js';
import { BaziError } from './errors.js';
import type { BaziChart, BaziInput, BaziInterpretation, BaziService } from './types.js';

const DISCLAIMER =
  '八字排盘与解读仅供自我探索和传统文化参考，不构成对未来、健康、法律或投资的保证；大运/起运/流年/流月干支为程序计算结果，AI 解释不作为命理保证；日主强弱/扶抑候选/格局候选为本系统规则模型，最终喜用神与格局定论、小运和真太阳时仍未实现；规则结果不代表吉凶。';

export interface BaziServiceConfig {
  readonly client: ChatClient | null;
  readonly model: string | null;
  readonly now?: () => Date;
  readonly sessionTtlMs?: number;
  readonly maxSessions?: number;
}

function asText(value: unknown, field: string, max = 4000): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BaziError('BAZI_MODEL_FIELDS_MISSING', `Model field ${field} is invalid`, 502);
  }
  if (value.length > max) {
    throw new BaziError('BAZI_MODEL_FIELDS_MISSING', `Model field ${field} is too long`, 502);
  }
  return value.trim();
}

function textFrom(value: unknown, field: string, max = 4000): string {
  if (typeof value === 'string') return asText(value, field, max);
  if (Array.isArray(value)) {
    return asText(
      value.filter((item): item is string => typeof item === 'string').join('\n'),
      field,
      max,
    );
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (record.content !== undefined) return textFrom(record.content, field, max);
    if (record.text !== undefined) return textFrom(record.text, field, max);
  }
  throw new BaziError('BAZI_MODEL_FIELDS_MISSING', `Model field ${field} is invalid`, 502);
}

function chartFactLines(chart: BaziChart): string[] {
  const candidates = chart.favorableElements.favorableCandidates
    .map((item) => item.element)
    .join('、');
  const avoid = chart.favorableElements.avoidCandidates.map((item) => item.element).join('、');
  const patterns = chart.patternAnalysis.candidates
    .slice(0, 3)
    .map((item) => `${item.name}（${item.status}）`)
    .join('、');
  const states = chart.seasonalStrength.states
    .map((item) => `${item.element}${item.state}`)
    .join('、');
  return [
    `出生：公历 ${chart.input.date} ${chart.input.time ?? '时间未知'}；时间是否已知=${chart.input.timeKnown}；性别=${chart.input.gender}。`,
    `四柱：年柱=${chart.pillars.year.ganZhi}；月柱=${chart.pillars.month.ganZhi}；日柱=${chart.pillars.day.ganZhi}；时柱=${chart.pillars.hour?.ganZhi ?? '未知'}。`,
    `日主=${chart.dayMaster.gan}${chart.dayMaster.element}（日柱天干）。`,
    `五行计数：${JSON.stringify(chart.wuXing)}；含藏干计数：${JSON.stringify(chart.wuXingWithHiddenStems.counts)}。`,
    `月令季节：${chart.seasonalStrength.season}，${chart.seasonalStrength.monthName}；五行季节状态：${states}。`,
    `日主强弱规则结果：${chart.dayMasterStrength.result}（置信度 ${chart.dayMasterStrength.confidence}）；分数=${JSON.stringify(chart.dayMasterStrength.scores)}。`,
    `扶抑候选：${candidates || '无'}；规避候选：${avoid || '无'}；最终喜用/用神未确定。`,
    `格局候选：${patterns || '无'}；格局最终状态=${chart.patternAnalysis.final.status}。`,
    `大运/流年/流月已由程序计算并在页面展示；本次只做基础解读，不重算、不展开这些细节，也不得说未提供。`,
    `提醒：${chart.warnings.slice(0, 4).join('；')}`,
  ];
}

function buildMessages(chart: BaziChart, question?: string): ChatMessage[] {
  const system = [
    '你是八字解读助手，只能依据下面已经计算完成的四柱排盘进行解释。',
    '1. 不得修改、重算、替换或补充四柱、干支、日主或五行。',
    '2. 大运、流年、流月已由页面程序计算；不得重算或展开其干支/吉凶细节。不要声称这些“未提供”；本次只解释四柱、季节状态、日主强弱、扶抑候选和格局候选，不得自行重算、无争议定格或升级为吉凶。不得输出小运、神煞或未提供的推算。',
    '3. 时柱为 null 时必须说明缺少出生时间，不得臆造时柱；时柱存在时必须使用该时柱，绝不能说缺少出生时间或时柱缺失。',
    '4. 不得把出生地、真太阳时或夏令时当作已计算；这些在本版本不支持。出生地和性别只是记录字段，不得据此改动四柱。',
    '5. 解读要区分排盘事实与 AI 推测，不承诺未来。',
    '6. 只输出 JSON，不要 markdown，不要 JSON 之外的文字。',
    '7. 不要复述、摘抄或回显输入中的真实排盘数据，也不要输出输入字段清单。',
    '8. JSON 包含：summary、dimensions（数组，每项 title 和 content）、advice、limitations（字符串数组）。',
  ].join('\n');
  const hourFact = chart.pillars.hour
    ? `已提供出生时间 ${chart.input.time}，时柱=${chart.pillars.hour.ganZhi}（不可说时柱缺失）`
    : '出生时间未知，时柱=null（不得生成时柱）';
  const user = [
    '用户问题：',
    question?.trim() || '请依据这次排盘做基础解读。',
    '',
    `真实四柱：年柱=${chart.pillars.year.ganZhi}；月柱=${chart.pillars.month.ganZhi}；日柱=${chart.pillars.day.ganZhi}。`,
    hourFact,
    `日主=${chart.dayMaster.gan}${chart.dayMaster.element}（日柱天干，不是日柱纳音，不是年/月/时柱天干）。`,
    '',
    '请依据这次排盘做基础解读，不要重新排盘；直接输出约定 JSON，不要复述输入。',
    '',
    '真实排盘摘要（只读，不要回显）：',
    ...chartFactLines(chart),
    '',
    '请严格输出 JSON。',
  ].join('\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

function validateAgainstChart(
  chart: BaziChart,
  output: Omit<BaziInterpretation, 'model' | 'disclaimer'>,
): void {
  const text = [
    output.summary,
    ...output.dimensions.map((item) => `${item.title} ${item.content}`),
    output.advice,
  ].join('\n');
  if (chart.pillars.hour && /(缺少出生时间|时柱缺失|时柱未知|没有时柱|时柱未生成)/.test(text)) {
    throw new BaziError(
      'BAZI_MODEL_OUTPUT_INVALID',
      'Model contradicted the provided hour pillar',
      502,
    );
  }
  const dayMasterAt = text.indexOf('日主');
  if (dayMasterAt >= 0) {
    const window = text.slice(dayMasterAt, dayMasterAt + 16);
    const mentioned = ['木', '火', '土', '金', '水'].filter((element) => window.includes(element));
    if (mentioned.length > 0 && !mentioned.includes(chart.dayMaster.element)) {
      throw new BaziError(
        'BAZI_MODEL_OUTPUT_INVALID',
        'Model contradicted the day master element',
        502,
      );
    }
  }
}

function extractJsonObject(content: string): unknown {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new BaziError('BAZI_MODEL_EMPTY_OUTPUT', 'Model output is empty', 502);
  }
  const start = trimmed.indexOf('{');
  if (start < 0) {
    throw new BaziError('BAZI_MODEL_JSON_INVALID', 'Model output has no JSON object', 502);
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let index = start; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  if (end < 0) {
    throw new BaziError(
      'BAZI_MODEL_TRUNCATED',
      'Model output is truncated before JSON closed',
      502,
    );
  }
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    throw new BaziError('BAZI_MODEL_JSON_INVALID', 'Model output JSON is invalid', 502);
  }
}

function parseOutput(
  chart: BaziChart,
  content: string,
): Omit<BaziInterpretation, 'model' | 'disclaimer'> {
  const parsed = extractJsonObject(content);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new BaziError('BAZI_MODEL_FIELDS_MISSING', 'Model output must be an object', 502);
  }
  const record = parsed as Record<string, unknown>;
  const summary = textFrom(record.summary, 'summary');
  const advice = textFrom(record.advice, 'advice');
  if (!Array.isArray(record.dimensions)) {
    throw new BaziError('BAZI_MODEL_FIELDS_MISSING', 'Model dimensions must be an array', 502);
  }
  const dimensions = record.dimensions.slice(0, 8).map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new BaziError('BAZI_MODEL_FIELDS_MISSING', 'Invalid dimension', 502);
    }
    const dimension = item as Record<string, unknown>;
    return {
      title: textFrom(dimension.title, `dimensions[${index}].title`, 80),
      content: textFrom(dimension.content, `dimensions[${index}].content`, 2500),
    };
  });
  const limitations = Array.isArray(record.limitations)
    ? record.limitations.filter((item): item is string => typeof item === 'string').slice(0, 8)
    : [];
  const output = { chartId: chart.id, summary, dimensions, advice, limitations };
  validateAgainstChart(chart, output);
  return output;
}

export function createBaziService(config: BaziServiceConfig): BaziService {
  const sessions = new Map<string, { chart: BaziChart; expiresAt: number }>();
  const ttl = config.sessionTtlMs ?? 60 * 60 * 1000;
  const maxSessions = config.maxSessions ?? 200;
  const now = config.now ?? (() => new Date());

  const prune = () => {
    const current = now().getTime();
    for (const [id, session] of sessions) {
      if (session.expiresAt <= current) sessions.delete(id);
    }
    while (sessions.size > maxSessions) {
      const oldest = sessions.keys().next().value as string | undefined;
      if (!oldest) break;
      sessions.delete(oldest);
    }
  };

  const getChart = (id: string): BaziChart | null => {
    const session = sessions.get(id);
    if (!session) return null;
    if (session.expiresAt <= now().getTime()) {
      sessions.delete(id);
      return null;
    }
    return session.chart;
  };

  return {
    available: true,
    interpretationAvailable: Boolean(config.client && config.model),
    model: config.model,
    chart(input: BaziInput) {
      const chart = createBaziChart(input);
      prune();
      sessions.set(chart.id, { chart, expiresAt: now().getTime() + ttl });
      return chart;
    },
    getChart,
    async interpret(chartId, question) {
      const chart = getChart(chartId);
      if (!chart) {
        throw new BaziError('BAZI_CHART_NOT_FOUND', 'Bazi chart not found or expired', 410);
      }
      if (!config.client || !config.model) {
        throw new BaziError(
          'BAZI_MODEL_NOT_CONFIGURED',
          'Bazi interpretation model is not configured',
          503,
        );
      }
      let result;
      try {
        result = await config.client.chat(config.model, buildMessages(chart, question), {
          maxTokens: 1600,
          temperature: 0.35,
          responseFormat: true,
          label: 'bazi.interpret',
        });
      } catch (error) {
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code: unknown }).code)
            : 'BAZI_MODEL_UNAVAILABLE';
        if (code === 'MODEL_TIMEOUT') {
          throw new BaziError('BAZI_MODEL_TIMEOUT', 'Bazi model timed out', 504);
        }
        if (code === 'MODEL_NOT_CONFIGURED' || code === 'MODEL_AUTH_ERROR') {
          throw new BaziError('BAZI_MODEL_NOT_CONFIGURED', 'Bazi model is unavailable', 503);
        }
        throw new BaziError('BAZI_MODEL_UNAVAILABLE', 'Bazi model is unavailable', 503);
      }
      let parsed;
      try {
        parsed = parseOutput(chart, result.content);
      } catch (error) {
        if (
          !(error instanceof BaziError) ||
          ![
            'BAZI_MODEL_EMPTY_OUTPUT',
            'BAZI_MODEL_JSON_INVALID',
            'BAZI_MODEL_TRUNCATED',
            'BAZI_MODEL_FIELDS_MISSING',
            'BAZI_MODEL_OUTPUT_INVALID',
          ].includes(error.code)
        ) {
          throw error;
        }
        // One bounded retry for provider JSON-shape drift; the chart is unchanged.
        result = await config.client.chat(config.model, buildMessages(chart, question), {
          maxTokens: 1600,
          temperature: 0.25,
          responseFormat: true,
          label: 'bazi.interpret.retry',
        });
        parsed = parseOutput(chart, result.content);
      }
      return {
        ...parsed,
        disclaimer: DISCLAIMER,
        model: {
          modelId: config.model,
          actualModel: result.model,
          elapsedMs: result.elapsedMs,
          ...(result.usage ? { usage: result.usage } : {}),
        },
      };
    },
  };
}
