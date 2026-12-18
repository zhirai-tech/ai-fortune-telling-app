import type { ChatClient } from '../../modules/iching/agent/types.js';

export function dailyAiAccent() {
  return {
    keyword: '收着点',
    tip: '今天先保底，别冒进投资。',
  };
}

export function createFakeChatClient(...contents: string[]) {
  const state = { calls: 0 };
  const client: ChatClient = {
    async chat() {
      const index = Math.min(state.calls, contents.length - 1);
      state.calls += 1;
      return { content: contents[index] ?? '', model: 'qwen2.5:7b', elapsedMs: 5 };
    },
  };
  return { client, state };
}
