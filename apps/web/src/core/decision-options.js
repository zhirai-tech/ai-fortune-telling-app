const TOPIC_RULES = [
  { words: ['工作', '职业', '上班', '公司', 'offer', '创业'], a: '先动起来', b: '先稳住' },
  { words: ['关系', '感情', '复合', '分手', '恋爱', '婚姻'], a: '主动沟通', b: '先放一放' },
  { words: ['买', '消费', '下单', '投资', '钱'], a: '现在下手', b: '先冷静一下' },
  { words: ['搬', '城市', '离开', '留下', '回老家'], a: '先动身', b: '先留下' },
  { words: ['项目', '合作', '接不接', '机会'], a: '先接住', b: '再观察' },
  { words: ['学', '考试', '课程', '转行'], a: '先开始', b: '再准备' },
  { words: ['健康', '作息', '运动', '休息'], a: '先调整', b: '先维持' },
];

function cleanOption(value) {
  return String(value || '')
    .replace(/^[，,。；;：:？?！!\s]+|[，,。；;：:？?！!\s]+$/g, '')
    .replace(/^(我|我们|到底|应该|该|要不要|该不该|是否|能不能|可不可以)/, '')
    .trim();
}

function explicitPair(question) {
  const match = question.match(
    /(?:要不要|该不该|是否|能不能|可不可以)?(.{1,30}?)(?:，|,)?还是(.{1,30})[？?。]?$/,
  );
  if (!match) return null;
  const a = cleanOption(match[1]);
  const b = cleanOption(match[2]);
  if (!a || !b || a === b) return null;
  return { a, b };
}

export function buildDecisionOptions(question) {
  const text = String(question || '').trim();
  if (!text) {
    return { a: '先推进', b: '先缓一缓' };
  }

  const pair = explicitPair(text);
  if (pair) return pair;

  const topic = TOPIC_RULES.find((rule) => rule.words.some((word) => text.includes(word)));
  if (topic) return { a: topic.a, b: topic.b };

  if (/(要不要|该不该|是否|能不能|可不可以)/.test(text)) {
    return { a: '现在就做', b: '再等一等' };
  }

  return { a: '先推进', b: '先缓一缓' };
}
