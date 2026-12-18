import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PROFILE_KEY,
  clearProfile,
  loadProfile,
  saveProfile,
} from '../../apps/web/src/core/profile.js';

class MemoryStorage {
  store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

describe('local personal profile', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('saves and reloads only the local profile', () => {
    const saved = saveProfile({
      name: '小林',
      gender: 'female',
      country: '中国',
      birthplace: '上海',
      timezone: 'Asia/Shanghai',
      birthDate: '1990-05-01',
      birthTime: '08:00',
      timeKnown: true,
    });
    expect(saved.version).toBe(1);
    expect(loadProfile().profile).toMatchObject({
      name: '小林',
      gender: 'female',
      country: '中国',
      birthplace: '上海',
      birthDate: '1990-05-01',
      birthTime: '08:00',
      timeKnown: true,
    });
  });

  it('returns a safe error for malformed profile data', () => {
    localStorage.setItem(PROFILE_KEY, '{broken');
    const loaded = loadProfile();
    expect(loaded.profile).toBeNull();
    expect(loaded.error).toContain('读取失败');
  });

  it('clears only the profile key and leaves other local records', () => {
    localStorage.setItem('yj_bazi_history_v1', '[{"id":"keep"}]');
    saveProfile({ gender: 'male', birthDate: '1990-05-01', timeKnown: false });
    clearProfile();
    expect(localStorage.getItem(PROFILE_KEY)).toBeNull();
    expect(localStorage.getItem('yj_bazi_history_v1')).toBe('[{"id":"keep"}]');
  });

  it('does not fabricate a birth time when unknown', () => {
    const saved = saveProfile({
      gender: 'unspecified',
      birthDate: '1990-05-01',
      birthTime: '08:00',
      timeKnown: false,
    });
    expect(saved.timeKnown).toBe(false);
    expect(saved.birthTime).toBe('');
  });
});
