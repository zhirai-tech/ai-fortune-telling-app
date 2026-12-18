import { describe, expect, it } from 'vitest';
import { shouldDrawTarot, hasTarotContext } from '../../modules/agents/intent.js';

const tarotHistory = [
  { role: 'user', content: '用塔罗看看工作' },
  { role: 'assistant', content: '已完成「三牌阵」真实抽牌：过去…' },
];

describe('tarot intent', () => {
  it('triggers on explicit tarot action requests', () => {
    for (const text of [
      '用塔罗帮我看看要不要换工作。',
      '帮我抽三张塔罗牌。',
      '用塔罗分析一下这段感情。',
      '我想用塔罗测算一下接下来一段时间的情况。',
    ]) {
      expect(shouldDrawTarot(text, undefined)).toBe(true);
    }
  });

  it('does not trigger on tarot concept questions', () => {
    for (const text of [
      '塔罗牌是什么？',
      '塔罗牌有多少张？',
      '塔罗和易经有什么区别？',
      '塔罗牌的正位和逆位是什么意思？',
      '帮我介绍一下塔罗牌的历史。',
      '抽牌是什么意思？',
      '塔罗占卜是什么？',
    ]) {
      expect(shouldDrawTarot(text, undefined)).toBe(false);
    }
  });

  it('honours an explicit tarot chip', () => {
    expect(shouldDrawTarot('塔罗牌是什么？', 'tarot')).toBe(true);
  });

  it('does not redraw on ordinary follow-up, but redraws on explicit repeat', () => {
    expect(hasTarotContext(tarotHistory)).toBe(true);
    expect(shouldDrawTarot('那我第一步应该做什么？', undefined, tarotHistory)).toBe(false);
    expect(shouldDrawTarot('再抽一次', undefined, tarotHistory)).toBe(true);
    expect(shouldDrawTarot('重新抽三张', undefined, tarotHistory)).toBe(true);
    expect(shouldDrawTarot('再抽一次', undefined, [])).toBe(false);
  });

  it('does not infer tarot from ordinary words alone', () => {
    expect(shouldDrawTarot('我最近工作压力很大，感情也不顺，未来怎么办？', undefined)).toBe(false);
  });
});
