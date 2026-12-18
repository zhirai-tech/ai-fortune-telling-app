import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = path.resolve(process.cwd());
const legacyRoot = path.resolve('E:\\易经AI算命\\yijing_dataset');
const codeDirectories = ['apps', 'infrastructure', 'shared', 'scripts'];

function walkFiles(directory: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      out.push(...walkFiles(full));
      continue;
    }
    if (/\.(ts|js|mjs|json)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('new/legacy project isolation', () => {
  it('runs from an independent project root', () => {
    expect(path.basename(projectRoot).toLowerCase()).toContain('yijing-agent');
    expect(projectRoot.toLowerCase()).not.toBe(legacyRoot.toLowerCase());
    expect(path.relative(projectRoot, legacyRoot).startsWith('..')).toBe(true);
  });

  it('contains no symlinked top-level code directories', () => {
    for (const name of ['apps', 'infrastructure', 'shared', 'modules', 'data', 'docs', 'tests']) {
      expect(lstatSync(path.join(projectRoot, name)).isSymbolicLink()).toBe(false);
    }
  });

  it('does not reference the legacy project from code or configuration', () => {
    const files = codeDirectories.flatMap((directory) =>
      walkFiles(path.join(projectRoot, directory)),
    );
    const violations = files.filter((file) => {
      const content = readFileSync(file, 'utf8');
      return content.includes('yijing_dataset') || content.includes('易经AI算命');
    });
    expect(violations).toEqual([]);
  });
});
