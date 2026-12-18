import { mountTabbar } from '../core/tabbar.js';
import { fetchDailyFortune } from '../core/daily.js';

mountTabbar('today');

function todayHeadline() {
  const now = new Date();
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(now);
  return `${now.getDate()}号 ${weekday}`;
}

document.getElementById('today-date').textContent = todayHeadline();

const overallText = document.getElementById('today-overall');
const sourceText = document.getElementById('today-source');
const accentBox = document.getElementById('today-accent');
const keywordText = document.getElementById('today-keyword');
const tipText = document.getElementById('today-tip');
const RETRY_INTERVAL_MS = 4000;
const MAX_RETRIES = 6;

function renderDimensions(dimensions) {
  const host = document.getElementById('dimension-grid');
  host.replaceChildren();
  for (const item of dimensions) {
    const card = document.createElement('article');
    card.className = 'dimension-card';
    card.innerHTML = `
      <span class="dimension-watermark" aria-hidden="true">${item.icon || ''}</span>
      <div class="dimension-top">
        <h3 class="dimension-title">${item.label}</h3>
      </div>
      <p class="dimension-summary">${item.summary || ''}</p>
      <p class="dimension-row"><b>宜</b> ${item.do || ''}</p>
      <p class="dimension-row avoid"><b>忌</b> ${item.avoid || ''}</p>
    `;
    host.append(card);
  }
}

function render(daily) {
  overallText.textContent = daily.overall || '';
  renderDimensions(daily.dimensions || []);

  const keyword = typeof daily.keyword === 'string' ? daily.keyword.trim() : '';
  const tip = typeof daily.tip === 'string' ? daily.tip.trim() : '';
  const hasAccent = Boolean(keyword || tip);
  const source =
    daily.source === 'ai'
      ? hasAccent
        ? '今日提示'
        : '今日提示暂缺'
      : daily.source === 'cache'
        ? '离线缓存'
        : '每日提示';
  sourceText.textContent = source;
  keywordText.textContent = keyword;
  tipText.textContent = tip;
  accentBox.hidden = !keyword && !tip;
  keywordText.hidden = !keyword;
  tipText.hidden = !tip;
}

function watchForAi() {
  let attempts = 0;
  const timer = window.setInterval(async () => {
    attempts += 1;
    if (attempts > MAX_RETRIES) {
      window.clearInterval(timer);
      return;
    }
    const next = await fetchDailyFortune();
    if (next && next.source === 'ai') {
      render(next);
      window.clearInterval(timer);
    }
  }, RETRY_INTERVAL_MS);
}

const daily = await fetchDailyFortune();
if (!daily) {
  overallText.textContent = '今日运势暂时不可用，稍后再来看看。';
} else {
  render(daily);
  if (daily.source === 'baseline' && daily.available === true) watchForAi();
}
