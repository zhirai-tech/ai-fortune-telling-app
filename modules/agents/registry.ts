import type { AgentDefinition } from './types.js';
import { ichingAgent } from './iching.js';
import { tarotAgent } from './tarot.js';
import { astrologyAgent } from './astrology.js';
import { baziAgent } from './bazi.js';
import { ziweiAgent } from './ziwei.js';
import { qimenAgent } from './qimen.js';
import { getAlgorithm } from '../algorithms/registry.js';

// Tarot has its own specialized draw/interpret path, not a generic text Agent.
const TEXT_CHAT_AGENT_KEYS = new Set(['iching']);

export const AGENTS: readonly AgentDefinition[] = [
  ichingAgent,
  tarotAgent,
  astrologyAgent,
  baziAgent,
  ziweiAgent,
  qimenAgent,
].map((agent) => ({
  ...agent,
  available: TEXT_CHAT_AGENT_KEYS.has(agent.key) && (getAlgorithm(agent.key)?.available ?? false),
}));

export function findAgent(key: string | undefined): AgentDefinition | null {
  if (!key) return null;
  return AGENTS.find((agent) => agent.key === key) || null;
}
