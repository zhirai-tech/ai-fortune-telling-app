import { describe, expect, it } from 'vitest';
import { drawTarot } from '../../modules/tarot/draw.js';

const fixedNow = () => new Date('2026-10-27T12:00:00.000Z');
const fixedId = () => 'tarot-test-id';

describe('tarot draw', () => {
  it('draws three unique cards with positions and orientations', () => {
    const draw = drawTarot('我该不该换工作？', 'three-card', {
      randomIndex: () => 0,
      now: fixedNow,
      id: fixedId,
    });
    expect(draw.id).toBe('tarot-test-id');
    expect(draw.question).toBe('我该不该换工作？');
    expect(draw.spreadName).toBe('三牌阵');
    expect(draw.cards).toHaveLength(3);
    expect(draw.cards.map((card) => card.position)).toEqual(['past', 'present', 'future']);
    expect(draw.cards.map((card) => card.positionLabel)).toEqual(['过去', '现在', '未来']);
    expect(new Set(draw.cards.map((card) => card.card.id)).size).toBe(3);
    for (const card of draw.cards) {
      expect(['upright', 'reversed']).toContain(card.orientation);
    }
    expect(draw.drawnAt).toBe('2026-10-27T12:00:00.000Z');
  });

  it('rejects empty questions and unknown spreads', () => {
    expect(() => drawTarot('   ', 'three-card')).toThrow(/Question/);
    expect(() => drawTarot('问题', 'unknown-spread')).toThrow(/spread/i);
  });
});
