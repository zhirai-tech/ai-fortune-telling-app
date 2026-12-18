import { describe, expect, it } from 'vitest';
import { capabilityGuard, routeAgent } from '../../modules/agents/router.js';
import { AGENTS } from '../../modules/agents/registry.js';
import { AgentUnavailableError } from '../../modules/agents/types.js';

describe('agent router', () => {
  it('honours an explicit available method', () => {
    expect(routeAgent('iching', '随便说点什么').key).toBe('iching');
  });

  it('rejects an explicit method that has no real execution path', () => {
    expect(() => routeAgent('tarot', '随便说点什么')).toThrow(AgentUnavailableError);
    expect(() => routeAgent('ziwei', '')).toThrow(AgentUnavailableError);
  });

  it('does not auto-route a keyword to an unavailable agent', () => {
    expect(routeAgent(undefined, '帮我用塔罗看看这段关系。').key).toBe('iching');
    expect(routeAgent(undefined, '我想看看八字和五行。').key).toBe('iching');
    expect(routeAgent(undefined, '帮我起一卦看看工作。').key).toBe('iching');
  });

  it('returns an explicit capability boundary for unavailable algorithms', () => {
    expect(capabilityGuard('帮我看看星座')).toContain('尚未开放');
    expect(capabilityGuard('帮我抽牌')).toContain('不会自动起卦');
    expect(capabilityGuard('塔罗是什么')).toBeNull();
    expect(capabilityGuard('八字是什么')).toBeNull();
    expect(capabilityGuard('帮我起一卦')).toContain('不会自动起卦');
  });

  it('falls back only to an available agent', () => {
    const selected = routeAgent(undefined, '我最近有点迷茫。');
    expect(selected.available).toBe(true);
    expect(AGENTS.filter((agent) => agent.available).map((agent) => agent.key)).toEqual(['iching']);
  });
});
