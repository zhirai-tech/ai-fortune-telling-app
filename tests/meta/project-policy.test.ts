import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(process.cwd());

describe('engineering policy', () => {
  it('has a real CI pipeline using the same core commands', () => {
    const ci = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
    for (const command of [
      'pnpm install --frozen-lockfile',
      'pnpm typecheck',
      'pnpm test',
      'pnpm build',
    ]) {
      expect(ci).toContain(command);
    }
  });

  it('does not create parallel version directories', () => {
    const entries = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name.toLowerCase());
    for (const forbidden of ['new', 'new2', 'final', 'final2', 'v1', 'v2', 'v3']) {
      expect(entries).not.toContain(forbidden);
    }
  });

  it('documents the current stage and non-goals', () => {
    const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
    expect(readme).toContain('## Current status');
    expect(readme).toContain('Stage 3');
    expect(readme).toContain('## Not implemented yet');
    expect(existsSync(path.join(root, 'docs/architecture/baseline.md'))).toBe(true);
  });
});
