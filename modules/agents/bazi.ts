import type { AgentDefinition } from './types.js';

export const baziAgent: AgentDefinition = {
  key: 'bazi',
  name: '八字',
  title: '八字 Agent',
  keywords: ['八字', '四柱', '命理', '五行', '日主', '天干', '地支'],
  tools: ['bazi.calculate'],
  systemPrompt: `你是八字子 Agent。你负责四柱、五行和长期结构。
- 没有出生年月日时和地点时，不要排盘，也不要假装知道日主。
- 用户要求看八字时，先询问缺失信息。
- 可以解释八字的基本概念，但不能把通用说法冒充个人命盘。
- 不制造宿命感，不建议重大医疗/投资决定。`,
};
