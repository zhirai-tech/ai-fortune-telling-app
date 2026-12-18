import { describe, expect, it } from 'vitest';
import { createTarotService } from '../../modules/tarot/service.js';
import type { ChatClient, ChatMessage } from '../../modules/iching/agent/types.js';
import { TarotError } from '../../modules/tarot/errors.js';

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
    summary: '整体牌面显示先从过去模式中抽身，再观察现在的选择。',
    cards: [
      { position: 'past', reading: '过去的经验仍在影响你。' },
      { position: 'present', reading: '现在需要先稳住节奏。' },
      { position: 'future', reading: '未来取决于接下来的一小步。' },
    ],
    advice: '先做一个低成本验证。',
    limitations: ['不承诺未来。'],
  });
}

describe('tarot service', () => {
  it('draws and interprets only the saved cards', async () => {
    const client = new FakeClient(validOutput());
    const service = createTarotService({ client, model: 'mock-model' });
    const draw = service.draw('我该不该换工作？', 'three-card');
    const interpretation = await service.interpret(draw.id);
    expect(interpretation.drawId).toBe(draw.id);
    expect(interpretation.cards.map((card) => card.position)).toEqual([
      'past',
      'present',
      'future',
    ]);
    expect(interpretation.model.actualModel).toBe('mock-model');
    const prompt = client.calls[0]?.messages.map((message) => message.content).join('\n') || '';
    for (const item of draw.cards) expect(prompt).toContain(item.card.name);
    expect(prompt).toContain(draw.question);
  });

  it('accepts card positions by Chinese label', async () => {
    const output = JSON.stringify({
      summary: '整体解读',
      cards: [
        { position: '过去', reading: '过去' },
        { position: '现在', reading: '现在' },
        { position: '未来', reading: '未来' },
      ],
      advice: '建议',
      limitations: [],
    });
    const service = createTarotService({ client: new FakeClient(output), model: 'mock-model' });
    const draw = service.draw('标签位置测试', 'three-card');
    const interpretation = await service.interpret(draw.id);
    expect(interpretation.cards.map((card) => card.position)).toEqual([
      'past',
      'present',
      'future',
    ]);
  });

  it('keeps the draw when interpretation fails', async () => {
    const client = new FakeClient('{}', true);
    const service = createTarotService({ client, model: 'mock-model' });
    const draw = service.draw('测试失败保留牌面', 'three-card');
    await expect(service.interpret(draw.id)).rejects.toBeInstanceOf(TarotError);
    expect(service.getDraw(draw.id)).toEqual(draw);
  });

  it('works without a model for drawing but refuses interpretation', async () => {
    const service = createTarotService({ client: null, model: null });
    const draw = service.draw('没有模型也能抽牌', 'three-card');
    expect(draw.cards).toHaveLength(3);
    await expect(service.interpret(draw.id)).rejects.toMatchObject({
      code: 'TAROT_MODEL_NOT_CONFIGURED',
    });
  });
});
