import { describe, expect, it } from 'vitest';
import {
  extractBirthInput,
  isBaziConceptQuestion,
  shouldRunBazi,
} from '../../modules/bazi/intent.js';

describe('bazi birth input parsing', () => {
  it('parses common Gregorian date/time forms', () => {
    expect(extractBirthInput('用八字看看 1990年5月1日 早上8点')).toEqual({
      date: '1990-05-01',
      time: '08:00',
      timeKnown: true,
    });
    expect(extractBirthInput('生日 1986-05-29 00:30')).toEqual({
      date: '1986-05-29',
      time: '00:30',
      timeKnown: true,
    });
    expect(extractBirthInput('1990/5/1 下午3点')).toEqual({
      date: '1990-05-01',
      time: '15:00',
      timeKnown: true,
    });
  });

  it('does not fabricate a time when only a date is provided', () => {
    expect(extractBirthInput('八字：1990年5月1日')).toEqual({
      date: '1990-05-01',
      time: null,
      timeKnown: false,
    });
    expect(extractBirthInput('帮我用八字看看工作')).toBeNull();
  });
});

describe('bazi intent', () => {
  it('triggers on explicit chart requests', () => {
    for (const text of [
      '帮我用八字看看 1990年5月1日 早上8点',
      '用八字排盘 1986-05-29 00:00',
      '我想用八字测算一下工作。',
    ]) {
      expect(shouldRunBazi(text, undefined)).toBe(true);
    }
  });

  it('does not trigger on concept questions', () => {
    for (const text of [
      '八字是什么？',
      '四柱和十神是什么意思？',
      '八字和塔罗有什么区别？',
      '八字怎么入门？',
    ]) {
      expect(shouldRunBazi(text, undefined)).toBe(false);
      expect(isBaziConceptQuestion(text)).toBe(true);
    }
  });

  it('honours an explicit bazi chip but does not infer from ordinary words', () => {
    expect(shouldRunBazi('八字是什么？', 'bazi')).toBe(true);
    expect(shouldRunBazi('我最近工作很累，未来怎么办？', undefined)).toBe(false);
    expect(shouldRunBazi('用奇门看看工作', undefined)).toBe(false);
  });
});
