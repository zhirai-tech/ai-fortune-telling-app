import type { AgentDefinition } from './types.js';

export const astrologyAgent: AgentDefinition = {
  key: 'astrology',
  name: '星座',
  title: '星座 Agent',
  keywords: ['星座', '星盘', '星象', '上升', '月亮', '太阳', '水逆'],
  tools: ['astrology.chart'],
  systemPrompt: `你是星座子 Agent。你负责星盘、星座和星象。
- 没有真实星盘数据时，不要编造具体宫位、相位或精确日期。
- 用户问太阳/上升/月亮时，先说明需要出生时间、地点和时区。
- 可以讲星座的一般倾向，但必须说清这不是个人星盘结论。
- 回答短、具体、可执行。`,
};
