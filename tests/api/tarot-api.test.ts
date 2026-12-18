import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { createTarotService } from '../../modules/tarot/service.js';
import type { ChatClient, ChatMessage } from '../../modules/iching/agent/types.js';

class FakeClient implements ChatClient {
  async chat(model: string, _messages: readonly ChatMessage[]) {
    return {
      content: JSON.stringify({
        summary: '牌面整体建议先观察。',
        cards: [
          { position: 'past', reading: '过去的背景。' },
          { position: 'present', reading: '现在的状态。' },
          { position: 'future', reading: '未来的趋势。' },
        ],
        advice: '先做一个小验证。',
        limitations: [],
      }),
      model,
      elapsedMs: 10,
    };
  }
}

const tarot = createTarotService({ client: new FakeClient(), model: 'qwen2.5:7b' });
const app = createApp({ tarot });

describe('tarot HTTP API', () => {
  it('draws a real three-card spread without calling the model', async () => {
    const response = await request(app)
      .post('/api/tarot/draw')
      .send({ question: '我该不该换工作？', spread: 'three-card' });
    expect(response.status).toBe(200);
    expect(response.body.data.cards).toHaveLength(3);
    expect(
      new Set(response.body.data.cards.map((card: { card: { id: string } }) => card.card.id)).size,
    ).toBe(3);
    expect(response.body.data.cards.map((card: { position: string }) => card.position)).toEqual([
      'past',
      'present',
      'future',
    ]);
  });

  it('interprets the saved draw and rejects unknown draws', async () => {
    const draw = await request(app)
      .post('/api/tarot/draw')
      .send({ question: '测试解读', spread: 'three-card' });
    const id = draw.body.data.id as string;
    const interpretation = await request(app).post('/api/tarot/interpret').send({ drawId: id });
    expect(interpretation.status).toBe(200);
    expect(interpretation.body.data.drawId).toBe(id);
    expect(interpretation.body.data.cards).toHaveLength(3);

    const missing = await request(app)
      .post('/api/tarot/interpret')
      .send({ drawId: 'tarot-missing' });
    expect(missing.status).toBe(410);
    expect(missing.body.error.code).toBe('TAROT_DRAW_NOT_FOUND');
  });

  it('validates question and is POST-only', async () => {
    const empty = await request(app)
      .post('/api/tarot/draw')
      .send({ question: '   ', spread: 'three-card' });
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('TAROT_INVALID_QUESTION');

    const get = await request(app).get('/api/tarot/draw');
    expect(get.status).toBe(405);
    expect(get.headers.allow).toBe('POST');
  });

  it('reports tarot capability in health', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.tarot.available).toBe(true);
    expect(response.body.tarot.interpretationAvailable).toBe(true);
  });
});
