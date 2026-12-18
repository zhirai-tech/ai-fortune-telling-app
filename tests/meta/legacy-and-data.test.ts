import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(process.cwd());

function read(rel: string): string {
  return readFileSync(path.join(root, rel), 'utf8');
}

describe('legacy and data-management baseline', () => {
  it('records the legacy database migration as deferred and not migrated', () => {
    const legacy = read('docs/legacy/legacy-project.md');
    expect(legacy).toContain('DEFERRED');
    expect(legacy).toContain('NOT MIGRATED');
    expect(legacy).toContain('E:\\yijing-agent');
    expect(legacy).toContain('E:\\archive\\yijing_dataset_2026-10-25');
  });

  it('has a versioned data contract and source template', () => {
    expect(read('data/iching/README.md')).toContain('v1/');
    expect(read('data/iching/SOURCE-TEMPLATE.md')).toContain('SHA-256');
    expect(readdirSync(path.join(root, 'data', 'iching', 'v1')).length).toBeGreaterThan(0);
  });

  it('keeps secrets out of the committed environment example', () => {
    const example = read('.env.example');
    expect(example).toContain('DATABASE_URL=mysql://');
    expect(example).toContain('AI_API_KEY=');
    expect(example).not.toMatch(/AI_API_KEY=\S+/);
    expect(example).not.toMatch(/sk-[A-Za-z0-9]{8,}/);
    expect(example).not.toContain('yijing_dataset');
  });

  it('ignores dependencies, builds, logs and local environment files', () => {
    const ignore = read('.gitignore');
    for (const token of ['node_modules/', 'dist/', '.env', '*.log']) {
      expect(ignore).toContain(token);
    }
  });

  it('has no legacy or business tables in the baseline migration', () => {
    const sql = read('infrastructure/db/migrations/0001_baseline.sql');
    expect(sql).toContain('schema_migrations');
    expect(sql).not.toMatch(/iching_|readings|casts/i);
    expect(sql).not.toMatch(/legacy|yijing_dataset/i);
  });

  it('has no database driver in stage 1 dependencies', () => {
    const pkg = JSON.parse(read('package.json')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    expect(all).not.toHaveProperty('mysql2');
    expect(Object.keys(all).some((name) => name.includes('yijing_dataset'))).toBe(false);
  });
});
