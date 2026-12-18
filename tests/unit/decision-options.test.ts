import { describe, expect, it } from 'vitest';
import { buildDecisionOptions } from '../../apps/web/src/core/decision-options.js';

describe('decision option builder', () => {
  it('extracts an explicit A-or-B question', () => {
    expect(buildDecisionOptions('接受现在这份工作还是继续等新机会？')).toEqual({
      a: '接受现在这份工作',
      b: '继续等新机会',
    });
  });

  it('uses topic rules for a yes/no question', () => {
    expect(buildDecisionOptions('我要不要换工作？')).toEqual({ a: '先动起来', b: '先稳住' });
    expect(buildDecisionOptions('这段关系还要不要继续？')).toEqual({
      a: '主动沟通',
      b: '先放一放',
    });
  });

  it('always returns two directions', () => {
    const options = buildDecisionOptions('我最近有点迷茫。');
    expect(options.a.length).toBeGreaterThan(0);
    expect(options.b.length).toBeGreaterThan(0);
    expect(options.a).not.toBe(options.b);
  });
});
