import { describe, expect, it } from 'vitest';
import { TAROT_CARDS } from '../../modules/tarot/cards.js';
import { TAROT_SPREADS } from '../../modules/tarot/draw.js';

describe('tarot deck', () => {
  it('contains a complete 78-card deck', () => {
    expect(TAROT_CARDS).toHaveLength(78);
    expect(TAROT_CARDS.filter((card) => card.arcana === 'major')).toHaveLength(22);
    expect(TAROT_CARDS.filter((card) => card.arcana === 'minor')).toHaveLength(56);
  });

  it('has unique IDs and unique display names', () => {
    expect(new Set(TAROT_CARDS.map((card) => card.id)).size).toBe(78);
    expect(new Set(TAROT_CARDS.map((card) => card.name)).size).toBe(78);
  });

  it('has complete card fields and 14 cards per suit', () => {
    for (const card of TAROT_CARDS) {
      expect(card.englishName.length).toBeGreaterThan(0);
      expect(card.upright.length).toBeGreaterThan(0);
      expect(card.reversed.length).toBeGreaterThan(0);
    }
    for (const suit of ['wands', 'cups', 'swords', 'pentacles']) {
      expect(TAROT_CARDS.filter((card) => card.suit === suit)).toHaveLength(14);
    }
  });

  it('defines one complete three-position spread', () => {
    expect(TAROT_SPREADS).toHaveLength(1);
    expect(TAROT_SPREADS[0]?.positions.map((position) => position.key)).toEqual([
      'past',
      'present',
      'future',
    ]);
  });
});
