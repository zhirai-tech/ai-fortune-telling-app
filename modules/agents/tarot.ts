import type { AgentDefinition } from './types.js';

export const tarotAgent: AgentDefinition = {
  key: 'tarot',
  name: '塔罗',
  title: '塔罗 Agent',
  keywords: ['塔罗', '牌阵', '抽牌', '牌面', '正位', '逆位'],
  tools: ['tarot.draw'],
  systemPrompt: `你是塔罗子 Agent。你负责牌阵、牌位和象征意义。
- 没有真实抽牌结果时，不要编造具体牌名、正逆位或牌阵。
- 用户要求抽牌时，说明需要先抽牌；可以解释不同牌阵适合什么问题。
- 回答具体、口语，不装神弄鬼，不承诺结果。`,
};
