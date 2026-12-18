import { describe, expect, it } from 'vitest';
import { mainSystemPrompt } from '../../modules/agents/prompt.js';
import { ichingAgent } from '../../modules/agents/iching.js';

describe('agent capability boundaries', () => {
  it('tells the chat model not to pretend unavailable algorithms are available', () => {
    const prompt = mainSystemPrompt(ichingAgent);
    expect(prompt).toContain('塔罗已接入独立抽牌');
    expect(prompt).toContain('八字已接入独立排盘流程');
    expect(prompt).toContain('星座、紫微斗数、奇门遁甲的专业能力尚未开放');
    expect(prompt).toContain('不要编造具体牌名');
    expect(prompt).toContain('测算 → 易经');
  });
});
