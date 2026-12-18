import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const apiBase = process.env.STAGE2E_API_BASE;
if (!apiBase) {
  console.error('STAGE2E_API_BASE is required');
  process.exit(2);
}
const cases = JSON.parse(readFileSync('tests/fixtures/stage2e-cases.json', 'utf8')).cases;
const outputDir = process.env.STAGE2E_OUTPUT_DIR || 'docs/reports/stage2e';
mkdirSync(outputDir, { recursive: true });

const faceMap = {
  6: ['back', 'back', 'back'],
  7: ['back', 'back', 'front'],
  8: ['back', 'front', 'front'],
  9: ['front', 'front', 'front'],
};

function throwsFor(values) {
  return values.map((value) => faceMap[value]);
}

async function request(pathname, body) {
  const started = Date.now();
  const response = await fetch(`${apiBase}${pathname}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { parseError: text.slice(0, 500) };
  }
  return { status: response.status, body: parsed, elapsedMs: Date.now() - started };
}

async function getJson(pathname) {
  const response = await fetch(`${apiBase}${pathname}`);
  const text = await response.text();
  return { status: response.status, body: JSON.parse(text) };
}

const knowledgeCache = new Map();
async function knowledgeTexts(id) {
  if (!knowledgeCache.has(id)) knowledgeCache.set(id, getJson(`/api/iching/hexagrams/${id}/texts`));
  return knowledgeCache.get(id);
}

function findKnowledgeText(collection, hexagramId, contentType, position) {
  return collection.body?.data?.texts?.find(
    (text) =>
      text.language === 'zh' &&
      text.hexagramId === hexagramId &&
      text.contentType === contentType &&
      (text.position ?? null) === position,
  );
}

function expectedCitations(castData) {
  const primaryId = castData.primary.id;
  const relatingId = castData.relating.id;
  const specs = [{ hexagramId: primaryId, contentType: 'judgment', position: null }];
  for (const position of castData.changingLines) {
    specs.push({ hexagramId: primaryId, contentType: 'line', position });
  }
  if (relatingId !== primaryId) {
    specs.push({ hexagramId: relatingId, contentType: 'judgment', position: null });
  }
  return specs;
}

function sourceIds(sources) {
  return (sources ?? []).map((source) => source.id).sort();
}

async function checkCitations(data, castData) {
  if (!Array.isArray(data?.classicalTexts)) return { ok: false, reason: 'missing classicalTexts' };
  const specs = expectedCitations(castData);
  if (data.classicalTexts.length !== specs.length) {
    return { ok: false, reason: `citation count ${data.classicalTexts.length} != ${specs.length}` };
  }
  for (let index = 0; index < specs.length; index += 1) {
    const spec = specs[index];
    const citation = data.classicalTexts[index];
    const collection = await knowledgeTexts(spec.hexagramId);
    const expected = findKnowledgeText(
      collection,
      spec.hexagramId,
      spec.contentType,
      spec.position,
    );
    if (!expected)
      return {
        ok: false,
        reason: `knowledge missing ${spec.hexagramId}/${spec.contentType}/${spec.position}`,
      };
    if (
      citation.hexagramId !== expected.hexagramId ||
      citation.contentType !== expected.contentType ||
      (citation.position ?? null) !== (expected.position ?? null) ||
      citation.text !== expected.text ||
      citation.verificationStatus !== expected.verificationStatus ||
      JSON.stringify(sourceIds(citation.sources)) !== JSON.stringify(sourceIds(expected.sources)) ||
      JSON.stringify(citation.revisionIds) !==
        JSON.stringify((expected.revisionInfo ?? []).map((revision) => revision.id))
    ) {
      return { ok: false, reason: `citation mismatch at ${index}` };
    }
  }
  return { ok: true };
}

async function runModel(key, expectedModelId) {
  const rawPath = path.join(outputDir, `raw-${key}.jsonl`);
  writeFileSync(rawPath, '', 'utf8');
  const rows = [];
  for (const testCase of cases) {
    const throws = throwsFor(testCase.values);
    const cast = await request('/api/iching/cast', { throws });
    const interpret = await request('/api/iching/interpret', {
      question: testCase.question,
      throws,
      model: key,
    });
    const castData = cast.body?.data;
    const data = interpret.body?.data;
    const checks = {
      castHttp: cast.status === 200,
      interpretHttp: interpret.status === 200,
      hexagram: false,
      model: false,
      citations: false,
      validation: false,
    };
    if (checks.castHttp && checks.interpretHttp && data && castData) {
      checks.hexagram =
        data.hexagram?.primary?.id === castData.primary.id &&
        data.hexagram?.primary?.binary === castData.primary.binary &&
        data.hexagram?.relating?.id === castData.relating.id &&
        data.hexagram?.relating?.binary === castData.relating.binary &&
        JSON.stringify(data.hexagram?.changingLines) === JSON.stringify(castData.changingLines);
      checks.model =
        data.model?.requested === key &&
        data.model?.modelId === expectedModelId &&
        data.model?.actualModel === expectedModelId;
      checks.citations = (await checkCitations(data, castData)).ok;
      checks.validation =
        data.validation?.jsonValid === true &&
        data.validation?.quoteCheck === 'pass' &&
        (data.validation?.invalidHexagramMentions ?? []).length === 0 &&
        (data.validation?.invalidLineMentions ?? []).length === 0;
    }
    const row = {
      modelKey: key,
      expectedModelId,
      caseId: testCase.id,
      scenario: testCase.scenario,
      question: testCase.question,
      throws,
      cast: { status: cast.status, data: cast.body?.data ?? cast.body, elapsedMs: cast.elapsedMs },
      interpret: {
        status: interpret.status,
        body: interpret.body,
        elapsedMs: interpret.elapsedMs,
      },
      checks,
      allPassed: Object.values(checks).every(Boolean),
    };
    rows.push(row);
    appendFileSync(rawPath, `${JSON.stringify(row)}\n`, 'utf8');
    process.stdout.write(
      `${key} ${String(testCase.id).padEnd(24)} http=${interpret.status} all=${row.allPassed} ms=${interpret.elapsedMs}\n`,
    );
  }
  const success = rows.filter((row) => row.allPassed).length;
  const tokenRows = rows
    .map((row) => row.interpret.body?.data?.model?.usage?.totalTokens)
    .filter((value) => typeof value === 'number');
  const elapsed = rows
    .map((row) => row.interpret.elapsedMs)
    .filter((value) => typeof value === 'number');
  const failures = rows
    .filter((row) => !row.allPassed)
    .map((row) => ({
      caseId: row.caseId,
      status: row.interpret.status,
      error: row.interpret.body?.error,
      checks: row.checks,
    }));
  return {
    modelKey: key,
    expectedModelId,
    total: rows.length,
    success,
    failed: rows.length - success,
    successRate: Number(((success / rows.length) * 100).toFixed(2)),
    checks: {
      castHttp: rows.filter((row) => row.checks.castHttp).length,
      interpretHttp: rows.filter((row) => row.checks.interpretHttp).length,
      hexagram: rows.filter((row) => row.checks.hexagram).length,
      model: rows.filter((row) => row.checks.model).length,
      citations: rows.filter((row) => row.checks.citations).length,
      validation: rows.filter((row) => row.checks.validation).length,
    },
    avgInterpretMs: elapsed.length
      ? Number((elapsed.reduce((sum, value) => sum + value, 0) / elapsed.length).toFixed(1))
      : null,
    avgTotalTokens: tokenRows.length
      ? Number((tokenRows.reduce((sum, value) => sum + value, 0) / tokenRows.length).toFixed(1))
      : null,
    tokenRows: tokenRows.length,
    failures,
    rawPath,
  };
}

const summary = { apiBase: '<redacted>', cases: cases.length, models: [] };
for (const model of [
  { key: '3b', expectedModelId: process.env.STAGE2E_MODEL_3B || 'qwen2.5:3b' },
  { key: '7b', expectedModelId: process.env.STAGE2E_MODEL_7B || 'qwen2.5:7b' },
]) {
  summary.models.push(await runModel(model.key, model.expectedModelId));
}
writeFileSync(
  path.join(outputDir, 'summary.json'),
  `${JSON.stringify(summary, null, 2)}\n`,
  'utf8',
);
console.log(JSON.stringify(summary, null, 2));
