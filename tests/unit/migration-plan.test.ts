import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MigrationConfigError,
  discoverMigrations,
  parseMigrationFileName,
} from '../../infrastructure/src/db/migration-plan.js';

describe('migration planning', () => {
  it('reads the baseline migration from the project', () => {
    const migrations = discoverMigrations(path.resolve('infrastructure/db/migrations'));
    expect(migrations).toEqual([{ version: '0001', name: 'baseline', file: '0001_baseline.sql' }]);
  });

  it('rejects malformed migration names', () => {
    for (const name of ['1_baseline.sql', '0001-Baseline.sql', '0001_baseline.txt']) {
      expect(() => parseMigrationFileName(name)).toThrow(MigrationConfigError);
    }
  });

  it('rejects duplicate migration versions', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'yijing-migrations-'));
    try {
      writeFileSync(path.join(dir, '0001_first.sql'), '-- first\n', 'utf8');
      writeFileSync(path.join(dir, '0001_second.sql'), '-- second\n', 'utf8');
      expect(() => discoverMigrations(dir)).toThrow(MigrationConfigError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
