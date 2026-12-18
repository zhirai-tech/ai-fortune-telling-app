import { randomInt } from 'node:crypto';
import { AGENTS, findAgent } from './registry.js';
import { getAlgorithm } from '../algorithms/registry.js';
import { AgentUnavailableError, type AgentDefinition } from './types.js';

const UNAVAILABLE_MENTIONS = AGENTS.filter((agent) => {
  const algorithm = getAlgorithm(agent.key);
  return algorithm ? !algorithm.available : !agent.available;
});

export function findUnavailableMention(text: string): AgentDefinition | null {
  const normalized = text.toLowerCase();
  return (
    UNAVAILABLE_MENTIONS.find((agent) =>
      agent.keywords.some((keyword) => normalized.includes(keyword.toLowerCase())),
    ) ?? null
  );
}

export function capabilityGuard(text: string): string | null {
  if (/(不要|不想|不聊|不用|别)/.test(text) && !/(看看|算算|帮我|抽|排)/.test(text)) {
    return null;
  }
  const unavailable = findUnavailableMention(text);
  if (unavailable) {
    return `${unavailable.name}尚未开放。可以先聊点别的。`;
  }
  if (/(起卦|起一卦|摇卦|抽牌|排盘|起局)/.test(text)) {
    return '聊天里不会自动起卦或抽牌；可以到「测算 → 易经」使用起卦。';
  }
  return null;
}

export function routeAgent(method: string | undefined, text: string): AgentDefinition {
  const explicit = findAgent(method);
  if (explicit) {
    if (!explicit.available) {
      throw new AgentUnavailableError(explicit.key, `${explicit.title}尚未开放。`);
    }
    return explicit;
  }

  const available = AGENTS.filter((agent) => agent.available);
  const normalized = text.toLowerCase();
  const mentioned = available.find((agent) =>
    agent.keywords.some((keyword) => normalized.includes(keyword.toLowerCase())),
  );
  if (mentioned) return mentioned;

  // 只随机委派已经开放的 Agent；未开放 Agent 不得被随机抽中。
  return available[randomInt(available.length)] ?? AGENTS[0]!;
}
