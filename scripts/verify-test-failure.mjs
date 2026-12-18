import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const tempDir = path.join(root, 'tests', '.tmp');
const tempFile = path.join(tempDir, 'intentional-failure.test.ts');

mkdirSync(tempDir, { recursive: true });
writeFileSync(
  tempFile,
  "import { expect, test } from 'vitest';\n\ntest('intentional failure', () => {\n  expect(1).toBe(2);\n});\n",
  'utf8',
);

try {
  const result = spawnSync(
    'pnpm',
    ['exec', 'vitest', 'run', 'tests/.tmp/intentional-failure.test.ts'],
    { cwd: root, stdio: 'inherit', shell: true },
  );

  if (result.error) {
    console.error('FAIL: could not execute the failing test:', result.error.message);
    process.exitCode = 1;
  } else if (result.status === 0) {
    console.error('FAIL: the intentionally failing test returned exit code 0');
    process.exitCode = 1;
  } else {
    console.log(`PASS: failing test returned non-zero exit code (${result.status})`);
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
