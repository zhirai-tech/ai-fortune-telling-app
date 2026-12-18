import { getModelGateway } from '../../../infrastructure/src/ai/model-gateway.js';
import type { ChatMessage } from '../../../modules/iching/agent/types.js';
import {
  capabilityGuard,
  findUnavailableMention,
  routeAgent,
} from '../../../modules/agents/router.js';
import { shouldDrawTarot } from '../../../modules/agents/intent.js';
import { findAgent } from '../../../modules/agents/registry.js';
import { AgentUnavailableError } from '../../../modules/agents/types.js';
import { mainSystemPrompt } from '../../../modules/agents/prompt.js';
import type { AgentDefinition } from '../../../modules/agents/types.js';
import type { TarotDraw, TarotInterpretation, TarotService } from '../../../modules/tarot/types.js';
import type { BaziChart, BaziInterpretation, BaziService } from '../../../modules/bazi/types.js';
import { extractBirthInput, shouldRunBazi } from '../../../modules/bazi/intent.js';

export interface ChatTarotResult {
  readonly draw: TarotDraw;
  readonly interpretation?: TarotInterpretation;
  readonly error?: string;
}

export interface ChatBaziResult {
  readonly chart: BaziChart;
  readonly interpretation?: BaziInterpretation;
  readonly error?: string;
}

export interface ChatReply {
  readonly content: string;
  readonly model: string;
  readonly elapsedMs: number;
  readonly agent: {
    readonly key: string;
    readonly name: string;
    readonly title: string;
  };
  readonly tarot?: ChatTarotResult;
  readonly bazi?: ChatBaziResult;
}

export interface ChatService {
  readonly available: boolean;
  readonly model: string | null;
  reply(messages: readonly ChatMessage[], method?: string): Promise<ChatReply>;
}

function lastUserText(messages: readonly ChatMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role === 'user') return message.content;
  }
  return '';
}

function agentInfo(agent: AgentDefinition) {
  return { key: agent.key, name: agent.name, title: agent.title };
}

const UNSAFE_CAST_CLAIM =
  /(?:我|帮你|给你)[^。！？\n]{0,12}(?:起卦|摇卦|六爻预测|抽牌|排盘|排局)|(?:已经|已)[^。！？\n]{0,6}(?:起卦|抽牌|排盘)/;

export function correctCapabilityClaim(content: string): string {
  if (!UNSAFE_CAST_CLAIM.test(content)) return content;
  return `${content}\n\n（说明：聊天内不会实际执行起卦、抽牌或排盘；真实起卦请到「测算 → 易经」。）`;
}

function formatTarotDraw(draw: TarotDraw): string {
  return draw.cards
    .map(
      (item) =>
        `${item.positionLabel}：${item.card.name}（${item.orientation === 'upright' ? '正位' : '逆位'}）`,
    )
    .join('\n');
}

function tarotReply(tarot: TarotService, question: string): Promise<ChatReply> {
  const draw = tarot.draw(question, 'three-card');
  const base = `已完成「${draw.spreadName}」真实抽牌：\n${formatTarotDraw(draw)}`;
  return tarot
    .interpret(draw.id)
    .then((interpretation) => ({
      content: `${base}\n\n${interpretation.summary}\n\n建议：${interpretation.advice}\n\n（AI 解读仅供自我探索，不保证未来。）`,
      model: interpretation.model.actualModel,
      elapsedMs: interpretation.model.elapsedMs,
      agent: { key: 'tarot', name: '塔罗', title: '塔罗 Agent' },
      tarot: { draw, interpretation },
    }))
    .catch((error: unknown) => ({
      content: `${base}\n\nAI 解读暂不可用：${
        error instanceof Error ? error.message : '未知错误'
      }。牌面已保留，可到塔罗页重试解读。`,
      model: 'tarot-engine',
      elapsedMs: 0,
      agent: { key: 'tarot', name: '塔罗', title: '塔罗 Agent' },
      tarot: {
        draw,
        error: error instanceof Error ? error.message : 'unknown error',
      },
    }));
}

function formatBaziChart(chart: BaziChart): string {
  const lines = [
    `年柱 ${chart.pillars.year.ganZhi}（${chart.pillars.year.wuXing}）`,
    `月柱 ${chart.pillars.month.ganZhi}（${chart.pillars.month.wuXing}）`,
    `日柱 ${chart.pillars.day.ganZhi}（${chart.pillars.day.wuXing}）`,
  ];
  lines.push(
    chart.pillars.hour
      ? `时柱 ${chart.pillars.hour.ganZhi}（${chart.pillars.hour.wuXing}）`
      : '时柱 未提供出生时间，未生成时柱',
  );
  lines.push(`日主 ${chart.dayMaster.gan}${chart.dayMaster.element}`);
  return lines.join('\n');
}

async function baziReply(bazi: BaziService, text: string): Promise<ChatReply> {
  const birth = extractBirthInput(text);
  if (!birth) {
    return {
      content:
        '可以排八字，但需要你的公历出生日期；如果知道出生时间也请一并提供（例如：1990年5月1日 早上8点）。',
      model: 'bazi-engine',
      elapsedMs: 0,
      agent: { key: 'bazi', name: '八字', title: '八字 Agent' },
    };
  }
  let chart: BaziChart;
  try {
    chart = bazi.chart({
      date: birth.date,
      time: birth.time,
      timeKnown: birth.timeKnown,
      timezone: 'Asia/Shanghai',
    });
  } catch (error) {
    return {
      content: `排盘失败：${error instanceof Error ? error.message : '输入有误'}。请检查公历日期和时间。`,
      model: 'bazi-engine',
      elapsedMs: 0,
      agent: { key: 'bazi', name: '八字', title: '八字 Agent' },
    };
  }
  const base = `已按公历排盘：\n${formatBaziChart(chart)}\n\n（缺少出生时间时不会生成时柱；大运/流年/流月已由程序计算，聊天内 AI 不重算。）`;
  try {
    const interpretation = await bazi.interpret(chart.id, text);
    return {
      content: `${base}\n\n${interpretation.summary}\n\n建议：${interpretation.advice}\n\n（仅供参考，不保证未来；AI 不重算大运/流年/流月。）`,
      model: interpretation.model.actualModel,
      elapsedMs: interpretation.model.elapsedMs,
      agent: { key: 'bazi', name: '八字', title: '八字 Agent' },
      bazi: { chart, interpretation },
    };
  } catch (error) {
    return {
      content: `${base}\n\nAI 解读暂不可用：${
        error instanceof Error ? error.message : '未知错误'
      }。排盘已保留，可到八字页重试解读。`,
      model: 'bazi-engine',
      elapsedMs: 0,
      agent: { key: 'bazi', name: '八字', title: '八字 Agent' },
      bazi: {
        chart,
        error: error instanceof Error ? error.message : 'unknown error',
      },
    };
  }
}

export function createChatService(
  tarot?: TarotService | null,
  bazi?: BaziService | null,
): ChatService | null {
  const gateway = getModelGateway();
  const model = gateway.preferred(['3b', '7b']);
  const client = gateway.client;
  if (!client || !model) return null;
  return {
    available: true,
    model,
    async reply(messages, method) {
      const text = lastUserText(messages);
      const tarotRequested =
        method === 'tarot' || (method === undefined && shouldDrawTarot(text, undefined, messages));
      if (!tarotRequested && findUnavailableMention(text) && capabilityGuard(text)) {
        return {
          content: capabilityGuard(text)!,
          model: 'capability-guard',
          elapsedMs: 0,
          agent: { key: 'system', name: '灵语', title: '灵语' },
        };
      }
      if (tarotRequested) {
        if (!tarot) {
          return {
            content: '塔罗测算模块暂不可用，请稍后再试。',
            model: 'tarot-engine',
            elapsedMs: 0,
            agent: { key: 'tarot', name: '塔罗', title: '塔罗 Agent' },
          };
        }
        return tarotReply(tarot, text || '当前处境');
      }
      const baziRequested =
        method === 'bazi' || (method === undefined && shouldRunBazi(text, undefined));
      if (baziRequested) {
        if (!bazi) {
          return {
            content: '八字排盘模块暂不可用，请稍后再试。',
            model: 'bazi-engine',
            elapsedMs: 0,
            agent: { key: 'bazi', name: '八字', title: '八字 Agent' },
          };
        }
        return baziReply(bazi, text);
      }
      const explicit = findAgent(method);
      if (explicit && !explicit.available) {
        throw new AgentUnavailableError(
          explicit.key,
          `${explicit.title}尚未开放；本次对话不会假装已经完成专业排盘或抽牌。`,
        );
      }
      const guard = capabilityGuard(text);
      if (guard) {
        return {
          content: guard,
          model: 'capability-guard',
          elapsedMs: 0,
          agent: { key: 'system', name: '灵语', title: '灵语' },
        };
      }
      const agent = routeAgent(method, text);
      const result = await client.chat(
        model,
        [{ role: 'system', content: mainSystemPrompt(agent) }, ...messages],
        { temperature: 0.65, maxTokens: 700, label: 'chat.reply' },
      );
      return {
        content: correctCapabilityClaim(result.content),
        model: result.model,
        elapsedMs: result.elapsedMs,
        agent: agentInfo(agent),
      };
    },
  };
}
