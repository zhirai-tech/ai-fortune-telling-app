const BASE = process.env.API_BASE_URL || 'http://127.0.0.1:3100';
const RUNS = Number(process.env.BAZI_STABILITY_RUNS || 5);
const rows = [];
let ok = 0;
let fail = 0;
for (let index = 1; index <= RUNS; index += 1) {
  const started = Date.now();
  const chartResponse = await fetch(`${BASE}/api/bazi/chart`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ date: '1990-05-01', time: '08:00', timeKnown: true, gender: 'male' }),
  });
  const chart = await chartResponse.json();
  const response = await fetch(`${BASE}/api/bazi/interpret`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chartId: chart.data.id, question: '请解释我的日主和五行' }),
  });
  const body = await response.json();
  const wallMs = Date.now() - started;
  if (response.ok) {
    ok += 1;
    rows.push({ index, status: response.status, model: body.data?.model?.actualModel, wallMs });
  } else {
    fail += 1;
    rows.push({
      index,
      status: response.status,
      code: body.error?.code,
      message: body.error?.message,
      wallMs,
    });
  }
}
console.log(JSON.stringify({ runs: RUNS, ok, fail, rows }, null, 2));
if (fail > 0) process.exitCode = 1;
