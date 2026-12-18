import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';
import {
  formatRecordTime,
  getCurrentTarotId,
  getTarotRecord,
  isFavorite,
  listTarotRecords,
  saveTarotRecord,
  toggleFavorite,
  setCurrentTarotId,
} from '../core/storage.js';

mountSubpageBar({ title: '塔罗', backHref: '/pages/divination.html', backLabel: '返回' });
mountTabbar('divination');

const $ = (id) => document.getElementById(id);
const state = {
  draw: null,
  interpretation: null,
  busy: false,
  interpretationAvailable: false,
  model: null,
  historyOpen: false,
};

function make(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      headers: { 'content-type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
  } catch {
    throw new Error('后端 API 不可用，请检查服务是否启动。');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.error?.message || `HTTP ${response.status}`);
    error.code = body?.error?.code;
    throw error;
  }
  return body?.data;
}

function friendlyError(error) {
  const messages = {
    TAROT_INVALID_QUESTION: '请先写下一个明确的问题。',
    TAROT_INVALID_SPREAD: '牌阵不可用。',
    TAROT_DRAW_NOT_FOUND: '这次抽牌会话已过期，请重新抽牌。',
    TAROT_MODEL_NOT_CONFIGURED: '解读暂不可用，牌面仍然保留。',
    TAROT_MODEL_UNAVAILABLE: 'AI 解读服务暂时不可用，牌面仍然保留。',
    TAROT_MODEL_TIMEOUT: 'AI 解读超时，牌面仍然保留，可稍后重试。',
    TAROT_MODEL_OUTPUT_INVALID: 'AI 解读格式无效，结果已被拒绝，牌面仍然保留。',
    TAROT_CARD_MISMATCH: 'AI 解读与本次牌面不一致，结果已被拒绝。',
  };
  return messages[error?.code] || error?.message || '操作失败，请稍后再试。';
}

function showError(target, message) {
  const node = typeof target === 'string' ? $(target) : target;
  if (!node) return;
  node.textContent = message;
  node.hidden = false;
}

function hideError(target) {
  const node = typeof target === 'string' ? $(target) : target;
  if (!node) return;
  node.hidden = true;
  node.textContent = '';
}

function setAiStatus(text, error = false) {
  const node = $('tarot-ai-status');
  node.textContent = text;
  node.classList.toggle('error', error);
}

function renderCards() {
  const host = $('tarot-cards');
  host.replaceChildren();
  for (const item of state.draw?.cards || []) {
    const card = make('article', `tarot-card ${item.orientation}`);
    const mark = make('div', 'tarot-card-mark', item.card.name.slice(0, 2));
    const body = make('div', 'tarot-card-body');
    body.append(make('div', 'tarot-card-position', item.positionLabel));
    body.append(make('h3', 'tarot-card-name', item.card.name));
    body.append(
      make('span', 'tarot-card-orientation', item.orientation === 'upright' ? '正位' : '逆位'),
    );
    card.append(mark, body);
    host.append(card);
  }
}

function renderMeanings() {
  const host = $('tarot-card-meanings');
  host.replaceChildren();
  for (const item of state.draw?.cards || []) {
    const row = make('div', 'tarot-meaning-row');
    row.append(
      make(
        'h4',
        '',
        `${item.positionLabel} · ${item.card.name} · ${item.orientation === 'upright' ? '正位' : '逆位'}`,
      ),
    );
    row.append(
      make('p', '', item.orientation === 'upright' ? item.card.upright : item.card.reversed),
    );
    host.append(row);
  }
}

function aiSection(title, text) {
  const section = make('div', 'tarot-ai-section');
  section.append(make('h4', '', title));
  section.append(make('p', '', text));
  return section;
}

function renderInterpretation() {
  const host = $('tarot-ai-content');
  host.replaceChildren();
  const interpretation = state.interpretation;
  if (!interpretation) {
    setAiStatus(state.interpretationAvailable ? '尚未生成' : 'AI 解读暂不可用');
    $('tarot-interpret').textContent = '生成解读';
    $('tarot-interpret').disabled = !state.interpretationAvailable || state.busy;
    return;
  }
  setAiStatus('已生成');
  host.append(make('p', 'tarot-ai-summary', interpretation.summary));

  const details = make('details', 'tarot-ai-details');
  details.append(make('summary', '', '查看详细解读与建议'));
  for (const item of interpretation.cards || []) {
    details.append(aiSection(`${item.positionLabel} · ${item.position}`, item.reading));
  }
  details.append(aiSection('行动建议', interpretation.advice));
  if (interpretation.limitations?.length) {
    const section = make('div', 'tarot-ai-section');
    section.append(make('h4', '', '限制说明'));
    const list = make('ul');
    for (const item of interpretation.limitations) list.append(make('li', '', item));
    section.append(list);
    details.append(section);
  }
  details.append(
    make(
      'p',
      'tarot-ai-disclaimer',
      String(interpretation.disclaimer || '').replace(/本地\s*AI\s*模型|本地模型/g, 'AI'),
    ),
  );
  host.append(details);
  $('tarot-interpret').textContent = '重新生成解读';
  $('tarot-interpret').disabled = state.busy;
}

function render() {
  const hasDraw = Boolean(state.draw);
  $('tarot-setup').hidden = hasDraw;
  $('tarot-result').hidden = !hasDraw;
  if (!hasDraw) return;
  $('tarot-favorite').textContent = isFavorite(state.draw.id, 'tarot') ? '已收藏' : '收藏';
  $('tarot-question-echo').textContent = `所问：${state.draw.question}`;
  $('tarot-time').textContent = state.draw.drawnAt ? formatRecordTime(state.draw.drawnAt) : '';
  $('tarot-question').value = state.draw.question;
  renderCards();
  renderMeanings();
  renderInterpretation();
}

function renderRecent() {
  const records = listTarotRecords();
  const host = $('tarot-recent');
  const list = $('tarot-recent-list');
  host.hidden = !state.historyOpen;
  list.replaceChildren();
  if (!records.length) {
    list.append(make('p', 'tarot-recent-empty', '还没有抽牌记录。'));
    return;
  }
  for (const record of records.slice(0, 12)) {
    const link = make('a', 'tarot-recent-item');
    link.href = `/pages/tarot.html?draw=${encodeURIComponent(record.id)}`;
    link.append(make('span', '', record.question || '未命名问题'));
    link.append(
      make('time', '', `${record.spreadName || '塔罗'} · ${formatRecordTime(record.drawnAt)}`),
    );
    list.append(link);
  }
}

function saveCurrent() {
  if (!state.draw) return;
  const saved = {
    ...state.draw,
    ...(state.interpretation ? { interpretation: state.interpretation } : {}),
  };
  saveTarotRecord(saved);
  setCurrentTarotId(state.draw.id);
  renderRecent();
}

function showSetup(updateUrl = true) {
  state.historyOpen = false;
  $('tarot-result').hidden = true;
  $('tarot-setup').hidden = false;
  $('tarot-recent').hidden = true;
  if (updateUrl) {
    window.history.replaceState({}, '', '/pages/tarot.html?new=1');
  }
  hideError('tarot-error');
  hideError('tarot-ai-error');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleHistory() {
  state.historyOpen = !state.historyOpen;
  renderRecent();
  if (state.historyOpen) {
    $('tarot-recent').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function draw() {
  if (state.busy) return;
  clearTarotErrors();
  const question = $('tarot-question').value.trim();
  if (!question) {
    showError('tarot-error', '请先写下一个明确的问题。');
    $('tarot-question').focus();
    return;
  }
  state.busy = true;
  $('tarot-draw').disabled = true;
  $('tarot-draw').textContent = '抽牌中…';
  try {
    const draw = await api('/api/tarot/draw', {
      method: 'POST',
      body: JSON.stringify({ question, spread: 'three-card' }),
    });
    state.draw = draw;
    state.interpretation = null;
    state.historyOpen = false;
    window.history.replaceState({}, '', `/pages/tarot.html?draw=${encodeURIComponent(draw.id)}`);
    saveCurrent();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    showError('tarot-error', friendlyError(error));
  } finally {
    state.busy = false;
    $('tarot-draw').disabled = false;
    $('tarot-draw').textContent = '抽三张牌';
    renderInterpretation();
  }
}

async function interpret() {
  if (state.busy || !state.draw) return;
  hideError('tarot-ai-error');
  if (!state.interpretationAvailable) {
    showError('tarot-ai-error', '解读暂不可用，牌面仍然保留。');
    return;
  }
  state.busy = true;
  $('tarot-interpret').disabled = true;
  setAiStatus('正在解读…');
  try {
    const interpretation = await api('/api/tarot/interpret', {
      method: 'POST',
      body: JSON.stringify({ drawId: state.draw.id }),
    });
    state.interpretation = interpretation;
    saveCurrent();
    renderInterpretation();
  } catch (error) {
    setAiStatus('解读失败', true);
    showError('tarot-ai-error', friendlyError(error));
  } finally {
    state.busy = false;
    $('tarot-interpret').disabled = false;
  }
}

function clearTarotErrors() {
  hideError('tarot-error');
  hideError('tarot-ai-error');
}

async function loadHealth() {
  try {
    const response = await fetch('/api/health', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const health = await response.json();
    state.interpretationAvailable = health?.tarot?.interpretationAvailable === true;
    state.model = health?.tarot?.model || null;
  } catch {
    state.interpretationAvailable = false;
  }
  renderInterpretation();
}

function restore() {
  const params = new URLSearchParams(window.location.search);
  if (params.has('new')) return false;
  const requested = params.get('draw');
  const id = requested || getCurrentTarotId();
  if (!id) return false;
  const record = getTarotRecord(id);
  if (!record) {
    if (requested) showError('tarot-error', '这条塔罗记录不存在或已被清理。');
    return false;
  }
  state.draw = record;
  state.interpretation = record.interpretation || null;
  setCurrentTarotId(record.id);
  return true;
}

$('tarot-draw').addEventListener('click', draw);
$('tarot-interpret').addEventListener('click', interpret);
$('tarot-favorite').addEventListener('click', () => {
  if (!state.draw) return;
  toggleFavorite(state.draw, 'tarot', { title: state.draw.question || '塔罗牌阵' });
  $('tarot-favorite').textContent = isFavorite(state.draw.id, 'tarot') ? '已收藏' : '收藏';
});
$('tarot-new').addEventListener('click', () => showSetup());
$('tarot-history-toggle').addEventListener('click', toggleHistory);
$('tarot-history-toggle-result').addEventListener('click', toggleHistory);
$('tarot-history-close').addEventListener('click', () => {
  state.historyOpen = false;
  renderRecent();
});

if (restore()) render();
renderRecent();
void loadHealth();
