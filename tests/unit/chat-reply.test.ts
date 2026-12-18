import { describe, expect, it } from 'vitest';
import { correctCapabilityClaim } from '../../apps/api/src/chat-service.js';

describe('chat capability claim correction', () => {
  it('adds a boundary note when the model claims to cast or perform a reading', () => {
    const reply = correctCapabilityClaim('好的，我帮你做一个基本的六爻预测。');
    expect(reply).toContain('我帮你做一个基本的六爻预测');
    expect(reply).toContain('聊天内不会实际执行起卦');
    expect(reply).toContain('测算 → 易经');
  });

  it('leaves ordinary conversation untouched', () => {
    expect(correctCapabilityClaim('听起来你最近压力不小，可以先休息一下。')).toBe(
      '听起来你最近压力不小，可以先休息一下。',
    );
  });
});
