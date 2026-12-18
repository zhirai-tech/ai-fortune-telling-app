import { describe, expect, it } from 'vitest';
import { createBaziService } from '../../modules/bazi/service.js';
import type { ChatClient, ChatMessage } from '../../modules/iching/agent/types.js';
import { BaziError } from '../../modules/bazi/errors.js';

class FakeClient implements ChatClient {
  readonly calls: Array<{ model: string; messages: readonly ChatMessage[] }> = [];
  constructor(
    private readonly content: string,
    private readonly fail = false,
  ) {}
  async chat(model: string, messages: readonly ChatMessage[]) {
    this.calls.push({ model, messages });
    if (this.fail) throw Object.assign(new Error('model down'), { code: 'MODEL_UNAVAILABLE' });
    return { content: this.content, model, elapsedMs: 12 };
  }
}

function validOutput() {
  return JSON.stringify({
    summary: '日主为水，整体先看结构。',
    dimensions: [
      { title: '日主', content: '日主癸水。' },
      { title: '五行', content: '水较多，需结合实际。' },
    ],
    advice: '先做可验证的小调整。',
    limitations: ['不提供大运。'],
  });
}

describe('bazi service', () => {
  it('charts and interprets with the actual pillars in the prompt', async () => {
    const client = new FakeClient(validOutput());
    const service = createBaziService({ client, model: 'mock-model' });
    const chart = service.chart({ date: '1986-05-29', time: '00:00', timeKnown: true });
    const interpretation = await service.interpret(chart.id, '看看工作');
    expect(interpretation.chartId).toBe(chart.id);
    expect(interpretation.dimensions).toHaveLength(2);
    const prompt = client.calls[0]?.messages.map((message) => message.content).join('\n') || '';
    expect(prompt).toContain('丙寅');
    expect(prompt).toContain('癸酉');
    expect(prompt).toContain('看看工作');
  });

  it('keeps the interpretation prompt compact and forbids echoing input data', async () => {
    const client = new FakeClient(validOutput());
    const service = createBaziService({ client, model: 'mock-model' });
    const chart = service.chart({
      date: '1986-05-29',
      time: '00:00',
      timeKnown: true,
      gender: 'male',
    });
    await service.interpret(chart.id, '看看工作');
    const prompt = client.calls[0]?.messages.map((message) => message.content).join('\n') || '';
    expect(prompt).not.toContain('"liuYue"');
    expect(prompt).not.toContain('"daYun"');
    expect(prompt).toContain('不要回显');
    expect(prompt.length).toBeLessThan(5000);
  });

  it('extracts JSON from code fences or surrounding prose', async () => {
    const outputs = [
      `\`\`\`json\n${validOutput()}\n\`\`\``,
      `下面是排盘解读：\n${validOutput()}\n希望有帮助。`,
    ];
    for (const output of outputs) {
      const service = createBaziService({ client: new FakeClient(output), model: 'mock-model' });
      const chart = service.chart({ date: '1986-05-29', time: '00:00', timeKnown: true });
      const interpretation = await service.interpret(chart.id);
      expect(interpretation.summary).toContain('日主为水');
    }
  });

  it('classifies empty, truncated, invalid and missing-field outputs', async () => {
    const cases = [
      ['', 'BAZI_MODEL_EMPTY_OUTPUT'],
      ['{"summary":"x","dimensions":[', 'BAZI_MODEL_TRUNCATED'],
      ['not json at all', 'BAZI_MODEL_JSON_INVALID'],
      ['{"summary":"x"}', 'BAZI_MODEL_FIELDS_MISSING'],
    ] as const;
    for (const [output, code] of cases) {
      const client = new FakeClient(output);
      const service = createBaziService({ client, model: 'mock-model' });
      const chart = service.chart({ date: '1986-05-29', time: '00:00', timeKnown: true });
      await expect(service.interpret(chart.id)).rejects.toMatchObject({ code });
      expect(client.calls).toHaveLength(2);
    }
  });

  it('accepts object-shaped summary and advice from a real provider', async () => {
    const output = JSON.stringify({
      summary: { title: '四柱概述', content: '年柱丙寅，日主癸水。' },
      dimensions: [{ title: '五行', content: ['木1', '水4'] }],
      advice: { title: '建议', content: ['先观察。'] },
      limitations: [],
    });
    const service = createBaziService({ client: new FakeClient(output), model: 'mock-model' });
    const chart = service.chart({ date: '1986-05-29', time: '00:00', timeKnown: true });
    const interpretation = await service.interpret(chart.id);
    expect(interpretation.summary).toContain('日主癸水');
    expect(interpretation.advice).toContain('先观察');
    expect(interpretation.dimensions[0]?.content).toContain('水4');
  });

  it('rejects an interpretation that contradicts a provided hour pillar', async () => {
    const output = JSON.stringify({
      summary: '缺少出生时间，时柱缺失。',
      dimensions: [{ title: '时柱', content: '无法判断。' }],
      advice: '补充出生时间。',
      limitations: [],
    });
    const service = createBaziService({ client: new FakeClient(output), model: 'mock-model' });
    const chart = service.chart({ date: '1986-05-29', time: '00:00', timeKnown: true });
    await expect(service.interpret(chart.id)).rejects.toMatchObject({
      code: 'BAZI_MODEL_OUTPUT_INVALID',
    });
    expect(service.getChart(chart.id)).toEqual(chart);
  });

  it('keeps the chart when interpretation fails', async () => {
    const service = createBaziService({ client: new FakeClient('{}', true), model: 'mock-model' });
    const chart = service.chart({ date: '1990-05-01', timeKnown: false });
    await expect(service.interpret(chart.id)).rejects.toBeInstanceOf(BaziError);
    expect(service.getChart(chart.id)).toEqual(chart);
  });

  it('charts without a model but refuses interpretation', async () => {
    const service = createBaziService({ client: null, model: null });
    const chart = service.chart({ date: '1990-05-01', timeKnown: false });
    expect(chart.pillars.hour).toBeNull();
    await expect(service.interpret(chart.id)).rejects.toMatchObject({
      code: 'BAZI_MODEL_NOT_CONFIGURED',
    });
  });
});
