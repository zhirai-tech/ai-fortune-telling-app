export interface IntentMessage {
  readonly role: 'user' | 'assistant' | string;
  readonly content: string;
}

const TAROT_ACTION = [
  /塔罗[^。！？\n]{0,16}(看看|帮我|给我|测|测算|分析|占卜|抽|解读|算|看)/,
  /(帮我|给我|我想|想要|请)[^。！？\n]{0,10}塔罗[^。！？\n]{0,10}(看看|测|分析|占卜|抽|解读|算)/,
  /(抽|抽牌|抽一张|抽三张)[^。！？\n]{0,8}塔罗/,
  /(抽三张|抽一张|三张牌)/,
];

const TAROT_CONCEPT =
  /(是什么|什么是|多少张|区别|历史|介绍|正位和逆位|正位|逆位|怎么用|如何用|原理|含义|代表什么|牌义|准不准|可信|有哪些牌|牌面是什么意思)/;

const TAROT_REPEAT =
  /(再|重新|换一组|再来)[^。！？\n]{0,8}(抽|测|占卜|牌)|再来[^。！？\n]{0,4}塔罗|再抽|重新抽/;

export function hasTarotContext(messages: readonly IntentMessage[]): boolean {
  const prior = messages.at(-1)?.role === 'user' ? messages.slice(0, -1) : messages;
  return prior.some(
    (message) =>
      message.role === 'assistant' &&
      (message.content.includes('真实抽牌') || message.content.includes('三牌阵')),
  );
}

/**
 * Tarot is executed only for an explicit request or the explicit tarot chip.
 * Merely mentioning the word "塔罗" is not enough.
 */
export function shouldDrawTarot(
  text: string,
  method: string | undefined,
  messages: readonly IntentMessage[] = [],
): boolean {
  if (method === 'tarot') return true;
  if (!text.trim()) return false;
  if (TAROT_REPEAT.test(text) && hasTarotContext(messages)) return true;
  const explicitActionCue =
    /(帮我|给我|我想|想要|请|用塔罗|以塔罗|抽三张|抽一张|看看|分析|测算|测一下)/;
  if (TAROT_CONCEPT.test(text) && !explicitActionCue.test(text)) {
    return false;
  }
  return TAROT_ACTION.some((pattern) => pattern.test(text));
}

export function isTarotConceptQuestion(text: string): boolean {
  return TAROT_CONCEPT.test(text) && !TAROT_ACTION.some((pattern) => pattern.test(text));
}
