import { describe, expect, it } from 'vitest';
import { createIChingEngine } from '../../modules/iching/engine/engine.js';
import { buildHexagramIndex } from '../../modules/iching/engine/hexagram-index.js';
import { loadDataset } from '../../modules/iching/knowledge/load.js';
import { createKnowledgeService } from '../../modules/iching/knowledge/query.js';
import { createInterpretationService } from '../../modules/iching/agent/service.js';
import { findUnsupportedQuotes } from '../../modules/iching/agent/validation.js';
import type { ChatClient, ChatMessage } from '../../modules/iching/agent/types.js';
import { inputForValues } from '../helpers/faces.js';

const dataset = loadDataset();
const engine = createIChingEngine(buildHexagramIndex(dataset.hexagramsZh));
const knowledge = createKnowledgeService(dataset);

class FakeClient implements ChatClient {
  readonly calls: Array<{ model: string; messages: readonly ChatMessage[] }> = [];

  constructor(private readonly content: string) {}

  async chat(model: string, messages: readonly ChatMessage[]) {
    this.calls.push({ model, messages });
    return {
      content: this.content,
      model,
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      elapsedMs: 12,
    };
  }
}

const validOutput = JSON.stringify({
  plainExplanation: '这是基于知识库文本的白话解释。',
  questionAnalysis: '结合用户问题进行分析。',
  advice: '这是 AI 建议，请结合现实情况判断。',
  limitations: ['interpretation is AI generated'],
});

function serviceWith(content: string, model3b = 'qwen2.5:3b', model7b = 'qwen2.5:7b') {
  const client = new FakeClient(content);
  return {
    client,
    service: createInterpretationService({ engine, knowledge, client, model3b, model7b }),
  };
}

describe('quoted user question handling', () => {
  it('does not reject a quote that repeats the user question', async () => {
    const content = JSON.stringify({
      plainExplanation: '你问的是“测试问题”，这仍是模型的语言。',
      questionAnalysis: '围绕“测试问题”分析。',
      advice: '先观察。',
      limitations: [],
    });
    const { service } = serviceWith(content);
    const result = await service.interpret({
      question: '测试问题',
      throws: inputForValues([7, 7, 7, 7, 7, 7]),
      model: '7b',
    });
    expect(result.interpretation.plainExplanation).toContain('测试问题');
  });
});

describe('quote validation pairing', () => {
  const failedSample = JSON.stringify({
    plainExplanation:
      '当前的卦象是‘剥’卦，本卦的六五爻和上九爻变化后为‘比’卦。‘剥’卦的卦辞提示不利，有往不利。六五爻的爻辞提到贯鱼，以宫人宠，无不利。上九爻的爻辞提到硕果不食，君子得舆，小人剥庐。变化后的‘比’卦卦辞是吉，原筮元永贞，无咎。不宁方来，后夫凶。综合来看，虽然变化后的卦象为吉，但本卦的卦辞和爻辞提示不利，建议在继续当前项目前，需要谨慎考虑。',
    questionAnalysis: '根据‘剥’卦的卦辞和爻辞，当前项目可能面临不利的情况。',
    advice: '建议在继续当前项目前，重新评估项目的可行性。',
    limitations: ['本卦和变化后的卦象为‘剥’卦和‘比’卦，但部分经典原文未完全核验。'],
  });

  it('does not pair a closing single quote with the next opening quote', () => {
    const parsed = JSON.parse(failedSample) as {
      plainExplanation: string;
      questionAnalysis: string;
      advice: string;
      limitations?: string[];
    };
    expect(
      findUnsupportedQuotes(
        [
          parsed.plainExplanation,
          parsed.questionAnalysis,
          parsed.advice,
          ...(parsed.limitations || []),
        ],
        ['山地剥', '水地比'],
      ),
    ).toEqual([]);
  });

  it('still rejects a fabricated quoted passage', () => {
    expect(findUnsupportedQuotes(['模型声称‘不存在的原文’。'], ['山地剥', '水地比'])).toEqual([
      '不存在的原文',
    ]);
  });

  it('accepts the real failed model sample after the validator fix', async () => {
    const { service } = serviceWith(failedSample);
    const result = await service.interpret({
      question: '我应该继续坚持当前的项目吗？',
      throws: inputForValues([8, 8, 8, 8, 6, 9]),
      model: '7b',
    });
    expect(result.hexagram.primary.name).toBe('山地剥');
    expect(result.interpretation.plainExplanation).toContain('‘剥’卦');
  });
});

describe('partial model configuration', () => {
  it('allows the configured model and rejects the missing one', async () => {
    const client = new FakeClient(validOutput);
    const service = createInterpretationService({
      engine,
      knowledge,
      client,
      model3b: 'qwen2.5:3b',
      model7b: null,
    });
    const result = await service.interpret({
      question: '测试单模型配置',
      throws: inputForValues([7, 7, 7, 7, 7, 7]),
      model: '3b',
    });
    expect(result.model.modelId).toBe('qwen2.5:3b');
    await expect(
      service.interpret({
        question: '测试单模型配置',
        throws: inputForValues([7, 7, 7, 7, 7, 7]),
        model: '7b',
      }),
    ).rejects.toMatchObject({ code: 'MODEL_NOT_CONFIGURED' });
  });
});

describe('follow-up interpretation', () => {
  it('answers with the current cast and classical context', async () => {
    const answer = '现在的卦象更适合先观察，再走一小步验证。';
    const client = new FakeClient(answer);
    const service = createInterpretationService({
      engine,
      knowledge,
      client,
      model3b: 'qwen2.5:3b',
      model7b: 'qwen2.5:7b',
    });
    const result = await service.followUp?.({
      question: '我该不该换工作？',
      followUp: '那我第一步应该做什么？',
      throws: inputForValues([7, 7, 7, 7, 7, 9]),
      model: '7b',
      messages: [{ role: 'assistant', content: '先看清当前局势。' }],
    });
    expect(result?.answer).toBe(answer);
    expect(result?.hexagram.primary.name).toBe('乾为天');
    expect(result?.classicalTexts[0]?.text).toBe('元亨。利贞。');
    expect(client.calls[0]?.model).toBe('qwen2.5:7b');
    const prompt = client.calls[0]?.messages.map((message) => message.content).join('\n') || '';
    expect(prompt).toContain('我该不该换工作？');
    expect(prompt).toContain('那我第一步应该做什么？');
    expect(prompt).toContain('元亨。利贞。');
    expect(prompt).toContain('不得把变卦称为互卦');
  });
});

describe('grounded interpretation service', () => {
  it('keeps server-side hexagram and classical text fields authoritative', async () => {
    const { client, service } = serviceWith(validOutput);
    const result = await service.interpret({
      question: '我应该如何面对工作选择？',
      throws: inputForValues([7, 7, 7, 7, 7, 9]),
      model: '3b',
    });
    expect(result.hexagram.primary).toEqual({ id: 1, name: '乾为天', binary: '111111' });
    expect(result.hexagram.relating).toEqual({ id: 43, name: '泽天夬', binary: '011111' });
    expect(result.hexagram.changingLines).toEqual([6]);
    expect(
      result.classicalTexts.map((text) => [text.contentType, text.position, text.text]),
    ).toEqual([
      ['judgment', null, '元亨。利贞。'],
      ['line', 6, '上九：亢龙，有悔。'],
      ['judgment', null, '扬于王庭，孚号，有厉，告自邑，不利即戎，利有攸往。'],
    ]);
    expect(result.classicalTexts[0]?.verificationStatus).toBe('PARTIALLY_VERIFIED');
    expect(result.classicalTexts[0]?.sources.length).toBeGreaterThan(0);
    expect(result.model.requested).toBe('3b');
    expect(result.model.modelId).toBe('qwen2.5:3b');
    expect(result.model.actualModel).toBe('qwen2.5:3b');
    expect(result.validation.invalidHexagramMentions).toEqual([]);
    expect(result.validation.invalidLineMentions).toEqual([]);
    expect(client.calls[0]?.messages[0]?.content).toContain('不得编造');
    expect(client.calls[0]?.messages[0]?.content).toContain('不得把变卦称为互卦');
  });

  it('reports missing Wenyan as a limitation and never fabricates it', async () => {
    const { service } = serviceWith(validOutput);
    const result = await service.interpret({
      question: '请引用这一卦的文言。',
      throws: inputForValues([7, 8, 8, 8, 7, 8]),
      model: '7b',
    });
    expect(result.hexagram.primary.name).toBe('水雷屯');
    expect(result.classicalTexts.map((text) => text.contentType)).toEqual(['judgment']);
    expect(result.interpretation.limitations.join('\n')).toContain('缺少独立文言');
  });

  it('rejects invalid JSON from the model', async () => {
    const { service } = serviceWith('not json');
    await expect(
      service.interpret({
        question: '测试',
        throws: inputForValues([7, 7, 7, 7, 7, 7]),
        model: '3b',
      }),
    ).rejects.toMatchObject({ code: 'MODEL_OUTPUT_INVALID' });
  });

  it('rejects unsupported classical quotes', async () => {
    const { service } = serviceWith(
      JSON.stringify({
        plainExplanation: '模型声称‘不存在的原文’。',
        questionAnalysis: '分析。',
        advice: '建议。',
        limitations: [],
      }),
    );
    await expect(
      service.interpret({
        question: '测试',
        throws: inputForValues([7, 7, 7, 7, 7, 7]),
        model: '3b',
      }),
    ).rejects.toMatchObject({ code: 'MODEL_UNSUPPORTED_QUOTE' });
  });

  it('rejects non-changing line mentions', async () => {
    const { service } = serviceWith(
      JSON.stringify({
        plainExplanation: '这里讨论六四。',
        questionAnalysis: '分析。',
        advice: '建议。',
        limitations: [],
      }),
    );
    await expect(
      service.interpret({
        question: '测试',
        throws: inputForValues([7, 7, 7, 7, 7, 9]),
        model: '3b',
      }),
    ).rejects.toMatchObject({ code: 'MODEL_LINE_MISMATCH' });
  });

  it('rejects a third hexagram name', async () => {
    const { service } = serviceWith(
      JSON.stringify({
        plainExplanation: '这里提到水雷屯。',
        questionAnalysis: '分析。',
        advice: '建议。',
        limitations: [],
      }),
    );
    await expect(
      service.interpret({
        question: '测试',
        throws: inputForValues([7, 7, 7, 7, 7, 7]),
        model: '3b',
      }),
    ).rejects.toMatchObject({ code: 'MODEL_HEXAGRAM_MISMATCH' });
  });
});
