export interface BirthInput {
  readonly date: string;
  readonly time: string | null;
  readonly timeKnown: boolean;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function parsePeriod(period: string | undefined, hour: number): number {
  if (!period) return hour;
  if (period.includes('下午') || period.includes('晚上') || period.includes('夜')) {
    return hour < 12 ? hour + 12 : hour;
  }
  if (period.includes('中午')) return hour === 12 ? 12 : hour;
  return hour;
}

/**
 * Extracts a Gregorian birth date/time from a natural-language chat message.
 * No date means no chart; date without time means an intentionally unknown hour.
 */
export function extractBirthInput(text: string): BirthInput | null {
  const dateMatch = /(19\d{2}|20\d{2})[-/年](\d{1,2})[-/月](\d{1,2})日?/.exec(text);
  if (!dateMatch) return null;
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const tail = text.slice((dateMatch.index ?? 0) + dateMatch[0].length);
  const timeMatch =
    /(凌晨|早上|上午|中午|下午|晚上|夜里)?\s*(\d{1,2})\s*(?::|点)\s*(\d{1,2})?\s*分?/.exec(tail);
  if (!timeMatch) {
    return { date: `${year}-${pad(month)}-${pad(day)}`, time: null, timeKnown: false };
  }
  const hour = Number(timeMatch[2]);
  if (hour < 0 || hour > 23) {
    return { date: `${year}-${pad(month)}-${pad(day)}`, time: null, timeKnown: false };
  }
  const minute = Number(timeMatch[3] ?? 0);
  const normalizedHour = parsePeriod(timeMatch[1], hour);
  if (normalizedHour > 23 || minute > 59) {
    return { date: `${year}-${pad(month)}-${pad(day)}`, time: null, timeKnown: false };
  }
  return {
    date: `${year}-${pad(month)}-${pad(day)}`,
    time: `${pad(normalizedHour)}:${pad(minute)}`,
    timeKnown: true,
  };
}

const BAZI_ACTION = [
  /八字[^。！？\n]{0,16}(看看|看|测|测算|分析|排盘|算|解读|帮我|给我)/,
  /(帮我|给我|我想|想要|请|用|按)[^。！？\n]{0,10}八字[^。！？\n]{0,12}(看看|测|分析|排盘|算|解读)/,
  /(四柱|八字)[^。！？\n]{0,8}排盘/,
];

const BAZI_CONCEPT =
  /(是什么|什么是|区别|含义|代表|怎么|如何|历史|十神|五行|四柱是什么|准不准|可信|入门|基础|流派|算法)/;

export function shouldRunBazi(text: string, method: string | undefined): boolean {
  if (method === 'bazi') return true;
  if (!text.trim()) return false;
  const concept = BAZI_CONCEPT.test(text);
  const action = BAZI_ACTION.some((pattern) => pattern.test(text));
  if (concept && !/(帮我|给我|我想|用八字|用四柱|排盘|看看|测算)/.test(text)) return false;
  return action;
}

export function isBaziConceptQuestion(text: string): boolean {
  return BAZI_CONCEPT.test(text) && !BAZI_ACTION.some((pattern) => pattern.test(text));
}
