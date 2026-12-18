import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const base = process.env.STAGE2E_API_BASE;
if (!base) {
  console.error('STAGE2E_API_BASE is required');
  process.exit(2);
}
const outDir = process.env.STAGE2E_OUTPUT_DIR || 'docs/reports/stage2e';
mkdirSync(outDir, { recursive: true });
const checks = [];
function check(name, condition, detail) {
  checks.push({ name, pass: Boolean(condition), detail });
  if (!condition) throw new Error(`FAILED: ${name}: ${JSON.stringify(detail)}`);
}
async function get(pathname) {
  const r = await fetch(`${base}${pathname}`);
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : {} };
}
async function post(pathname, body) {
  const r = await fetch(`${base}${pathname}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : {} };
}
const health = await get('/api/health');
check('health 200', health.status === 200, health.status);
check('health dataset', health.body.datasetVersion === '1.0.0', health.body);
check('interpretation configured', health.body.interpretationAvailable === true, health.body);

const allBack = Array.from({ length: 6 }, () => ['back', 'back', 'back']);
const cast = await post('/api/iching/cast', { throws: allBack });
check('cast 200', cast.status === 200, cast.status);
check(
  'cast all-yin primary',
  cast.body.data.primary.id === 2 && cast.body.data.primary.binary === '000000',
  cast.body.data.primary,
);
check(
  'cast all-yin relating',
  cast.body.data.relating.id === 1 && cast.body.data.relating.binary === '111111',
  cast.body.data.relating,
);
check(
  'cast all-yin changing',
  JSON.stringify(cast.body.data.changingLines) === JSON.stringify([1, 2, 3, 4, 5, 6]),
  cast.body.data.changingLines,
);

const random = await post('/api/iching/cast/random', {});
check('random 200', random.status === 200, random.status);
check(
  'random 18 faces',
  random.body.data.input.throws.length === 6 &&
    random.body.data.input.throws.every((t) => t.length === 3),
  random.body.data.input,
);
const replay = await post('/api/iching/cast', { throws: random.body.data.input.throws });
check(
  'random deterministic replay',
  replay.status === 200 && JSON.stringify(replay.body.data) === JSON.stringify(random.body.data),
  { status: replay.status },
);

const hex = await get('/api/iching/hexagrams/1');
check('hexagram 200', hex.status === 200 && hex.body.data.hexagramId === 1, hex.status);
check(
  'hexagram name/binary',
  hex.body.data.hexagramName === '乾为天' && hex.body.data.binary === '111111',
  { id: hex.body.data.hexagramId, name: hex.body.data.hexagramName, binary: hex.body.data.binary },
);
const line = await get('/api/iching/hexagrams/10/lines/1');
check('line 200', line.status === 200 && line.body.data.position === 1, line.status);
const missing = await get('/api/iching/hexagrams/3/texts');
const wenyan = missing.body.data.texts.find(
  (text) => text.language === 'zh' && text.contentType === 'wenyan',
);
check(
  'missing wenyan explicit',
  missing.status === 200 && wenyan.available === false && wenyan.text === null,
  wenyan,
);
const byName = await get('/api/iching/hexagrams?name=' + encodeURIComponent('乾为天'));
check('name query', byName.status === 200 && byName.body.data.hexagramId === 1, byName.status);
const ambiguous = await get('/api/iching/hexagrams?name=' + encodeURIComponent('天'));
check(
  'ambiguous name 409',
  ambiguous.status === 409 && ambiguous.body.error.code === 'AMBIGUOUS_HEXAGRAM_NAME',
  ambiguous.status,
);
const invalidId = await get('/api/iching/hexagrams/abc');
check(
  'invalid id 400',
  invalidId.status === 400 && invalidId.body.error.code === 'INVALID_HEXAGRAM_ID',
  invalidId.status,
);
const invalidLine = await get('/api/iching/hexagrams/1/lines/7');
check(
  'invalid line 400',
  invalidLine.status === 400 && invalidLine.body.error.code === 'INVALID_LINE_POSITION',
  invalidLine.status,
);
const unknown = await get('/api/not-found');
check('unknown 404', unknown.status === 404, unknown.status);
const result = { apiBase: '<redacted>', checks, pass: checks.every((item) => item.pass) };
writeFileSync(path.join(outDir, 'api-smoke.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
