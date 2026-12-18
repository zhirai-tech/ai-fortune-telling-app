import {
  clearCurrentCastId,
  getCastHistory,
  getCurrentCastId,
  isFavorite,
  saveCastHistory,
  setCurrentCastId,
  toggleFavorite,
  updateCastHistory,
} from '../core/storage.js';
import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';

const NS = 'http://www.w3.org/2000/svg';
const POSITION_LABELS = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
const SHORT_POSITIONS = ['初', '二', '三', '四', '五', '上'];
const CONTENT_LABELS = {
  judgment: '卦辞',
  line: '爻辞',
  tuan: '彖辞',
  xiang: '象辞',
  wenyan: '文言',
  useNine: '用九',
  useSix: '用六',
};

class ApiError extends Error {
  constructor(code, message, status, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const state = {
  casting: null,
  revealed: 0,
  complete: false,
  busy: false,
  replaying: false,
  question: '',
  castQuestion: '',
  models: [],
  model: null,
  interpretationAvailable: false,
  reduceMotion: false,
  hexNames: {},
  classic: null,
  ai: null,
  autoResult: null,
  autoController: null,
  autoToken: 0,
  followUps: [],
  followUpPending: false,
  tab: 'overview',
  historySaved: false,
  currentRecord: null,
};
const $ = (id) => document.getElementById(id);
let stage3d = null;

function setCastProgress(current) {
  $('cast-progress').textContent = current ? `正在摇第 ${current} 卦 / 6` : '正在准备铜钱…';
}

function setCastTime() {
  $('cast-time').textContent = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

function openCastModal() {
  $('cast-modal').hidden = false;
  document.body.classList.add('casting-open');
  $('cast-question-echo').textContent = state.castQuestion || state.question;
  requestAnimationFrame(() => stage3d && stage3d.resize());
}

function closeCastModal() {
  if (state.busy || state.replaying) return;
  $('cast-modal').hidden = true;
  document.body.classList.remove('casting-open');
  updateButtons();
}

function revealResults({ scroll = false } = {}) {
  $('cast-sheet').classList.add('result-ready');
  $('result-view').hidden = false;
  $('more-tools').hidden = false;
  $('more-tools').open = true;
  $('results-section').hidden = false;
  $('cast-title').textContent = '卦象已成';
  if (scroll) {
    requestAnimationFrame(() => {
      $('cast-modal').scrollTo({
        top: 0,
        behavior: state.reduceMotion ? 'auto' : 'smooth',
      });
    });
  }
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function svgNode(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function statusClass(status) {
  if (status === 'VERIFIED') return 'status-tag verified';
  if (status === 'PARTIALLY_VERIFIED') return 'status-tag partial';
  return 'status-tag unverified';
}
function statusText(status) {
  return (
    { VERIFIED: '来源已核对', PARTIALLY_VERIFIED: '来源待补充', UNVERIFIED: '来源待核对' }[
      status
    ] ||
    status ||
    '未知'
  );
}
function contentLabel(type) {
  return CONTENT_LABELS[type] || type;
}
function valueState(value) {
  return { 6: '老阴 · 变', 7: '少阳', 8: '少阴', 9: '老阳 · 变' }[value] || String(value);
}

function friendlyError(error) {
  const map = {
    MODEL_TIMEOUT: '解读超时，请稍后重试。',
    MODEL_UNAVAILABLE: '解读暂时不可用，请稍后重试。',
    MODEL_NOT_CONFIGURED: '解读暂时不可用。',
    MODEL_UNSUPPORTED_QUOTE: '解读未通过原文核对，已停止显示。',
    MODEL_HEXAGRAM_MISMATCH: '解读内容与卦象不一致，已停止显示。',
    MODEL_LINE_MISMATCH: '解读内容与变爻不一致，已停止显示。',
    MODEL_OUTPUT_INVALID: '解读格式异常，已停止显示。',
    MODEL_HTTP_ERROR: '解读服务暂时不可用，请稍后重试。',
    MODEL_AUTH_ERROR: '解读服务暂时不可用，请稍后重试。',
    MODEL_NOT_FOUND: '解读服务暂时不可用，请稍后重试。',
    MODEL_RATE_LIMITED: '解读请求较多，请稍后再试。',
    MODEL_ID_MISMATCH: '解读服务暂时不可用，请稍后重试。',
    INVALID_REQUEST_BODY: '提交内容不完整，请重新填写。',
    INVALID_CAST_LENGTH: '投掷数据不完整，请重新起卦。',
    INVALID_THROW: '投掷数据不完整，请重新起卦。',
    INVALID_COIN_FACE: '投掷数据异常，请重新起卦。',
    INVALID_HEXAGRAM_ID: '卦号无效。',
    HEXAGRAM_NOT_FOUND: '没有找到这个卦。',
    INVALID_LINE_POSITION: '爻位无效。',
    INVALID_LANGUAGE: '语言设置无效。',
    INVALID_QUERY: '请输入有效的查询条件。',
    AMBIGUOUS_HEXAGRAM_NAME: '匹配到多个卦，请使用更精确的名称。',
    REQUEST_ABORTED: '请求超时，已停止等待，请稍后重试。',
    API_UNAVAILABLE: '服务暂时不可用，请稍后重试。',
    NOT_FOUND: '请求的内容不存在。',
  };
  return map[error.code] || error.message || '请求失败。';
}

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      method: options.method || 'GET',
      headers: { 'content-type': 'application/json' },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new ApiError('REQUEST_ABORTED', '请求已取消', 499);
    }
    throw new ApiError('API_UNAVAILABLE', '后端 API 不可用', 503);
  }
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const error = body && body.error ? body.error : {};
    throw new ApiError(
      error.code || `HTTP_${response.status}`,
      error.message || `HTTP ${response.status}`,
      response.status,
      error.details,
    );
  }
  return body && Object.prototype.hasOwnProperty.call(body, 'data') ? body.data : body;
}

function showError(error) {
  const banner = $('error-banner');
  banner.hidden = false;
  const lines = [`${error.code ? error.code + ' · ' : ''}${friendlyError(error)}`];
  if (Array.isArray(error.details)) {
    const candidates = error.details
      .map((item) => (item && item.nameZh ? `${item.nameZh}（${item.id}）` : String(item)))
      .join('、');
    if (candidates) lines.push(`候选：${candidates}`);
  } else if (typeof error.details === 'string') lines.push(error.details);
  banner.textContent = lines.join('\n');
}
function clearError() {
  const banner = $('error-banner');
  banner.hidden = true;
  banner.textContent = '';
}

function setServiceState(text, kind) {
  const node = $('service-state');
  node.textContent = text;
  node.className = `service-state${kind ? ` ${kind}` : ''}`;
}

function setLoading(button, loading, text) {
  if (loading) {
    if (!button.dataset.label) button.dataset.label = button.textContent;
    button.disabled = true;
    button.classList.add('is-loading');
    button.textContent = text || '处理中…';
  } else {
    button.classList.remove('is-loading');
    if (button.dataset.label) button.textContent = button.dataset.label;
  }
}

function showQuestionError() {
  clearError();
  $('question-hint').hidden = false;
  $('question').focus();
}

function updateButtons() {
  const toss = $('toss-button'),
    replay = $('replay-button'),
    reset = $('reset-button'),
    ai = $('ai-button'),
    favorite = $('favorite-button'),
    close = $('close-cast'),
    newCast = $('new-cast-button');
  const model = state.models.find((item) => item.key === state.model);
  const canAI =
    state.complete &&
    Boolean(state.castQuestion.trim()) &&
    Boolean(model && model.configured) &&
    state.interpretationAvailable &&
    !state.busy &&
    !state.autoSummaryPending;
  toss.disabled = state.busy || state.replaying;
  toss.textContent = state.complete
    ? '查看本次卦象'
    : state.busy || state.replaying
      ? '自动起卦中…'
      : '起卦测算';
  replay.disabled = !(state.complete && !state.busy && !state.replaying);
  reset.disabled = !state.casting && !state.complete;
  close.disabled = state.busy || state.replaying;
  newCast.hidden = !state.complete || state.busy || state.replaying;
  newCast.disabled = state.busy || state.replaying;
  ai.disabled = !canAI;
  if (favorite) {
    favorite.disabled = !state.currentRecord || state.busy;
    favorite.textContent =
      state.currentRecord && isFavorite(state.currentRecord.id) ? '已收藏' : '收藏';
  }
  const aiStatus = $('ai-status');
  if (!state.complete) aiStatus.textContent = '先完成起卦';
  else if (!state.castQuestion.trim()) aiStatus.textContent = '请补全问题';
  else if (!model || !model.configured || !state.interpretationAvailable)
    aiStatus.textContent = '解读暂不可用';
  else if (state.autoSummaryPending) aiStatus.textContent = '解读中…';
  else if (state.ai || state.autoResult) aiStatus.textContent = '解读已生成';
  else if (!state.busy) aiStatus.textContent = '尚未生成';
  aiStatus.className = 'ai-status';
  syncFollowUpPanel();
}

function followUpReady() {
  return Boolean(
    state.complete &&
    state.casting &&
    state.castQuestion.trim() &&
    (state.ai || state.autoResult) &&
    state.models.some((item) => item.key === state.model && item.configured),
  );
}

function renderFollowUps() {
  const host = $('follow-up-messages');
  host.replaceChildren();
  for (const message of state.followUps) {
    host.append(make('div', `followup-msg ${message.role}`, message.content));
  }
  if (state.followUpPending) {
    host.append(make('div', 'followup-msg assistant pending', '正在围绕本次卦象回答…'));
  }
}

function syncFollowUpPanel() {
  const panel = $('follow-up-panel');
  if (!panel) return;
  panel.hidden = !followUpReady();
  const sendButton = $('follow-up-send');
  if (sendButton) {
    sendButton.disabled =
      state.followUpPending || !$('follow-up-input').value.trim() || !followUpReady();
  }
  renderFollowUps();
}

async function sendFollowUp() {
  if (state.followUpPending || !followUpReady()) return;
  const input = $('follow-up-input');
  const followUp = input.value.trim();
  if (!followUp) return;
  const error = $('follow-up-error');
  error.hidden = true;
  const initialReading = (state.ai || state.autoResult)?.interpretation?.plainExplanation || '';
  const priorMessages = [
    ...(initialReading ? [{ role: 'assistant', content: `此前解读：${initialReading}` }] : []),
    ...state.followUps.slice(-6).map((message) => ({
      role: message.role,
      content: message.content,
    })),
  ];
  state.followUps.push({ role: 'user', content: followUp });
  input.value = '';
  state.followUpPending = true;
  saveAiToHistory(state.ai || state.autoResult);
  syncFollowUpPanel();
  try {
    const data = await api('/api/iching/follow-up', {
      method: 'POST',
      body: {
        question: state.castQuestion,
        followUp,
        throws: state.casting.input.throws,
        model: state.model,
        messages: priorMessages,
      },
    });
    state.followUps.push({ role: 'assistant', content: data.answer });
    saveAiToHistory(state.ai || state.autoResult);
  } catch (requestError) {
    error.textContent =
      requestError?.message || '追问失败；已保留问题，可稍后再试，不会覆盖已有解读。';
    error.hidden = false;
  } finally {
    state.followUpPending = false;
    syncFollowUpPanel();
  }
}

function renderProgress() {
  $('progress-track')
    .querySelectorAll('.progress-seg')
    .forEach((segment, index) => {
      const step = index + 1;
      segment.classList.toggle('done', step <= state.revealed);
      segment.classList.toggle('current', step === state.revealed + 1 && !state.complete);
    });
  $('live-count').textContent = `${state.revealed} / 6`;
  $('toss-sub').textContent = state.complete
    ? '六爻已成'
    : `第 ${Math.min(state.revealed + 1, 6)} / 6 爻`;
  const labels = [
    '尚未起卦',
    '完成第 1 爻',
    '完成第 2 爻',
    '完成第 3 爻',
    '完成第 4 爻',
    '完成第 5 爻',
    '六爻完成',
  ];
  $('stage-step').textContent = labels[state.revealed] || '起卦中';
  $('toss-label').textContent = state.complete
    ? '六爻已成 · 卦象与变卦已生成'
    : state.busy
      ? `自动起卦中 · 第 ${Math.min(state.revealed + 1, 6)} / 6 爻`
      : state.revealed > 0
        ? `已完成 ${state.revealed} / 6 爻`
        : '等待起卦';
}

function createCoinFaceSvg(front) {
  const mark = '易';
  const secondary = front ? '通寶' : '元亨';
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="53" fill="none" stroke="rgba(48,29,10,.65)" stroke-width="3"/><circle cx="60" cy="60" r="46" fill="none" stroke="rgba(245,218,159,.28)" stroke-width="1"/><rect x="46" y="46" width="28" height="28" rx="2" fill="rgba(25,16,7,.85)" stroke="rgba(245,218,159,.35)" stroke-width="2"/><text x="60" y="36" text-anchor="middle" font-family="serif" font-size="22" fill="rgba(247,224,168,.9)">${mark}</text><text x="60" y="91" text-anchor="middle" font-family="serif" font-size="16" fill="rgba(247,224,168,.7)">${secondary}</text><circle cx="36" cy="35" r="2" fill="rgba(255,240,196,.45)"/><circle cx="88" cy="82" r="1.5" fill="rgba(28,16,5,.35)"/></svg>`;
}

function createCoins() {
  const container = $('coins');
  container.replaceChildren();
  for (let index = 0; index < 3; index += 1) {
    const wrap = make('div', 'coin-wrap');
    wrap.dataset.coin = String(index);
    const coin = make('div', 'coin');
    coin.dataset.face = '';
    const inner = make('div', 'coin-inner');
    const front = make('div', 'coin-face coin-front');
    front.innerHTML = createCoinFaceSvg(true);
    const back = make('div', 'coin-face coin-back');
    back.innerHTML = createCoinFaceSvg(false);
    inner.append(front, back);
    coin.append(inner);
    const caption = make('div', 'coin-caption', '');
    wrap.append(coin, caption);
    container.append(wrap);
  }
}

function resetCoins() {
  if (stage3d) stage3d.reset();
  document.querySelectorAll('.coin-wrap').forEach((wrap) => {
    wrap.classList.remove('is-flying');
    const coin = wrap.querySelector('.coin');
    coin.dataset.face = '';
    wrap.querySelector('.coin-caption').textContent = '';
  });
  $('coin-stage').classList.remove('tossing');
}
function setCoinFace(index, face) {
  const wrap = document.querySelectorAll('.coin-wrap')[index];
  if (!wrap) return;
  wrap.querySelector('.coin').dataset.face = face;
  wrap.querySelector('.coin-caption').textContent = face === 'front' ? '正' : '反';
}
function renderTossResult(index) {
  const row = $('toss-result');
  row.replaceChildren();
  if (!state.casting || index < 0 || index >= state.revealed) {
    row.append(make('span', 'toss-placeholder', '等待铜钱落定…'));
    return;
  }
  const line = state.casting.lines[index];
  for (const face of state.casting.input.throws[index])
    row.append(make('span', 'toss-chip', face === 'front' ? '正' : '反'));
  row.append(
    make(
      'span',
      `toss-chip${line.changing ? ' changing' : ''}`,
      `${POSITION_LABELS[index]} · ${valueState(line.value)}`,
    ),
  );
  row.append(
    make('span', 'toss-summary', `值 ${line.value} · ${line.yinYang === 'yang' ? '阳' : '阴'}`),
  );
}

function createHexSvg({ binary, lines, revealed = 6, changingLines = [], empty = false }) {
  const svg = svgNode('svg', {
    viewBox: '0 0 240 330',
    class: 'hex-svg',
    role: 'img',
    'aria-label': empty ? '空卦象' : '卦象',
  });
  const center = 132,
    length = 136,
    top = 42,
    gap = 43;
  for (let position = 6; position >= 1; position -= 1) {
    const row = 6 - position,
      y = top + row * gap,
      index = 6 - position;
    const known = lines ? position <= revealed : Boolean(binary);
    const isYang = lines
      ? lines[position - 1] && lines[position - 1].yinYang === 'yang'
      : binary
        ? binary[index] === '1'
        : false;
    const changing = changingLines.includes(position);
    const group = svgNode('g');
    const label = svgNode('text', { x: 16, y: y + 4, class: 'hex-label' });
    label.textContent = SHORT_POSITIONS[position - 1];
    group.append(label);
    if (!known || empty)
      group.append(
        svgNode('rect', {
          x: center - length / 2,
          y: y - 5,
          width: length,
          height: 10,
          rx: 3,
          class: 'hex-line empty',
        }),
      );
    else if (isYang)
      group.append(
        svgNode('rect', {
          x: center - length / 2,
          y: y - 5,
          width: length,
          height: 10,
          rx: 3,
          class: `hex-line line-grow${changing ? ' changing' : ''}`,
          style: `animation-delay:${row * 55}ms`,
        }),
      );
    else {
      const segment = (length - 14) / 2;
      group.append(
        svgNode('rect', {
          x: center - length / 2,
          y: y - 5,
          width: segment,
          height: 10,
          rx: 3,
          class: `hex-line line-grow${changing ? ' changing' : ''}`,
          style: `animation-delay:${row * 55}ms;transform-origin:right center`,
        }),
      );
      group.append(
        svgNode('rect', {
          x: center + 7,
          y: y - 5,
          width: segment,
          height: 10,
          rx: 3,
          class: `hex-line line-grow${changing ? ' changing' : ''}`,
          style: `animation-delay:${row * 55}ms;transform-origin:left center`,
        }),
      );
    }
    if (known && changing)
      group.append(svgNode('circle', { cx: 222, cy: y, r: 2.5, class: 'hex-changing-dot' }));
    svg.append(group);
  }
  return svg;
}

function createRedHexSvg({ lines, revealed = 0 }) {
  const svg = svgNode('svg', {
    viewBox: '0 0 240 300',
    class: 'hex-svg red-hex',
    role: 'img',
    'aria-label': '六爻卦象',
  });
  const center = 120;
  const length = 184;
  const top = 38;
  const gap = 40;
  for (let position = 6; position >= 1; position -= 1) {
    const row = 6 - position;
    const y = top + row * gap;
    const known = Boolean(lines) && position <= revealed;
    const line = known ? lines[position - 1] : null;
    const changing = Boolean(line && line.changing);
    if (!known) {
      svg.append(
        svgNode('rect', {
          x: center - length / 2,
          y: y - 2.5,
          width: length,
          height: 5,
          rx: 2,
          class: 'red-line placeholder',
        }),
      );
      continue;
    }
    if (line.yinYang === 'yang') {
      svg.append(
        svgNode('rect', {
          x: center - length / 2,
          y: y - 5,
          width: length,
          height: 10,
          class: `red-line${changing ? ' changing' : ''}`,
        }),
      );
    } else {
      const segment = length * 0.37;
      svg.append(
        svgNode('rect', {
          x: center - length / 2,
          y: y - 5,
          width: segment,
          height: 10,
          class: `red-line${changing ? ' changing' : ''}`,
        }),
      );
      svg.append(
        svgNode('rect', {
          x: center + length / 2 - segment,
          y: y - 5,
          width: segment,
          height: 10,
          class: `red-line${changing ? ' changing' : ''}`,
        }),
      );
    }
  }
  return svg;
}

function renderCastingHex() {
  const host = $('live-hexagram');
  host.replaceChildren(
    createRedHexSvg({
      lines: state.casting ? state.casting.lines : null,
      revealed: state.complete ? 6 : state.revealed,
    }),
  );
  $('cast-hex-name').textContent = state.complete
    ? state.hexNames.primary || (state.casting ? `#${state.casting.primary.id}` : '')
    : '';
}

function renderLive() {
  renderCastingHex();
}

function hexName(kind) {
  return state.hexNames[kind] || (state.casting ? `#${state.casting[kind].id}` : '');
}

function createHexCard(kind, label, name, binary, changingLines) {
  const card = make('div', 'hex-card');
  const text = make('div');
  text.append(make('div', 'hex-title', label));
  text.append(make('div', 'hex-name', name || `#${state.casting[kind].id}`));
  text.append(make('div', 'hex-meta', `#${state.casting[kind].id} · BINARY ${binary}`));
  card.append(text);
  card.append(createHexSvg({ binary, changingLines, revealed: 6 }));
  return card;
}

function renderOverview() {
  const host = $('overview-content');
  host.replaceChildren();
  if (!state.complete || !state.casting) {
    host.append(
      make('div', 'empty-tab', '完成六次投掷后，这里会出现本卦、变卦与每一爻的真实记录。'),
    );
    return;
  }
  const card = make('div', 'result-card');
  card.append(make('h3', '', '卦象总览'));
  card.append(make('p', 'question-echo', `所问：${state.question || '—'}`));
  const layout = make('div', 'overview-layout');
  layout.append(
    createHexCard(
      'primary',
      '本卦 · PRIMARY',
      hexName('primary'),
      state.casting.primary.binary,
      state.casting.changingLines,
    ),
  );
  layout.append(
    createHexCard(
      'relating',
      '变卦 · RELATING',
      hexName('relating'),
      state.casting.relating.binary,
      [],
    ),
  );
  card.append(layout);
  card.append(make('div', 'section-label', '变爻'));
  if (state.casting.changingLines.length) {
    const strip = make('div', 'changing-strip');
    for (const position of state.casting.changingLines)
      strip.append(make('span', 'changing-chip', `${POSITION_LABELS[position - 1]} · 变`));
    card.append(strip);
  } else {
    card.append(make('p', 'hint', '无变爻。本卦与变卦相同。'));
  }
  card.append(make('div', 'section-label', '六次投掷记录 · 初爻 → 上爻'));
  const log = make('div', 'toss-log');
  for (let index = 0; index < 6; index += 1) {
    const line = state.casting.lines[index];
    const row = make('div', 'toss-log-row');
    row.append(make('span', 'log-pos', POSITION_LABELS[index]));
    row.append(make('span', 'log-faces', state.casting.input.throws[index].join(' / ')));
    row.append(make('span', 'log-value', `值 ${line.value} · ${valueState(line.value)}`));
    row.append(
      make(
        'span',
        `log-state${line.changing ? ' changing' : ''}`,
        line.yinYang === 'yang' ? '阳' : '阴',
      ),
    );
    log.append(row);
  }
  card.append(log);
  host.append(card);
}

function renderKnowledgeText(text) {
  const item = make('div', 'text-item');
  const head = make('div', 'text-head');
  const type =
    text.contentType === 'line'
      ? `${POSITION_LABELS[(text.position || 1) - 1]} · 爻辞`
      : contentLabel(text.contentType);
  head.append(make('span', 'type', `${type} · ${text.language === 'en' ? 'EN' : '中文'}`));
  head.append(
    make('span', statusClass(text.verificationStatus), statusText(text.verificationStatus)),
  );
  item.append(head);
  if (text.available !== false && text.text) item.append(make('div', 'text-content', text.text));
  else item.append(make('div', 'text-missing', '这段原文暂未收录。'));
  if (text.sources && text.sources.length) {
    const details = make('details', 'sources');
    details.append(make('summary', '', `来源 · ${text.sources.length} 项`));
    const list = make('ul');
    for (const source of text.sources)
      list.append(make('li', '', `${source.label} — ${source.reference}`));
    details.append(list);
    item.append(details);
  }
  const revisions =
    text.revisionInfo && text.revisionInfo.length
      ? text.revisionInfo
      : (text.revisionIds || []).map((id) => ({ id, reason: '知识库修订记录', status: '—' }));
  if (revisions.length) {
    const details = make('details', 'revisions');
    details.append(make('summary', '', `修订记录 · ${revisions.length} 项`));
    const list = make('ul');
    for (const revision of revisions)
      list.append(make('li', '', `${revision.id} · ${revision.reason} · ${revision.status}`));
    details.append(list);
    item.append(details);
  }
  return item;
}

function renderKnowledgeHex(data, title) {
  const card = make('div', 'result-card');
  const head = make('div', 'hex-record-head');
  const info = make('div');
  info.append(make('h3', '', data.hexagramName));
  info.append(
    make(
      'div',
      'mono',
      `${title} · #${data.hexagramId} · binary ${data.binary} · 数据集 ${data.datasetVersion}`,
    ),
  );
  head.append(info);
  card.append(head);
  card.append(make('div', 'section-label', '卦辞'));
  card.append(renderKnowledgeText(data.judgment));
  card.append(make('div', 'section-label', '六爻'));
  for (const line of data.lines) card.append(renderKnowledgeText(line));
  card.append(make('div', 'section-label', '彖辞 · 象辞 · 文言'));
  card.append(renderKnowledgeText(data.commentary.tuan));
  card.append(renderKnowledgeText(data.commentary.xiang));
  card.append(renderKnowledgeText(data.commentary.wenyan));
  if (data.supplementary.useNine) card.append(renderKnowledgeText(data.supplementary.useNine));
  if (data.supplementary.useSix) card.append(renderKnowledgeText(data.supplementary.useSix));
  const en = make('details', 'revisions');
  en.append(make('summary', '', '英文文本 · 未核验，不是权威译文'));
  en.append(renderKnowledgeText(data.english.judgment));
  for (const line of data.english.lines) en.append(renderKnowledgeText(line));
  en.append(renderKnowledgeText(data.english.commentary.tuan));
  en.append(renderKnowledgeText(data.english.commentary.xiang));
  en.append(renderKnowledgeText(data.english.commentary.wenyan));
  card.append(en);
  return card;
}

async function animateGroup(index) {
  const faces = state.casting.input.throws[index];
  renderTossResult(-1);
  if (stage3d) {
    $('coin-stage').classList.add('tossing');
    await stage3d.animate(faces, state.reduceMotion ? 220 : 2200);
    $('coin-stage').classList.remove('tossing');
    renderTossResult(index);
    return;
  }
  const duration = state.reduceMotion ? 180 : 1900;
  document.documentElement.style.setProperty('--toss-duration', `${duration}ms`);
  $('coin-stage').classList.add('tossing');
  const wraps = document.querySelectorAll('.coin-wrap');
  wraps.forEach((wrap, coinIndex) => {
    wrap.classList.add('is-flying');
    wrap.style.animationDelay = `${coinIndex * 80}ms`;
    wrap.querySelector('.coin').dataset.face = '';
    wrap.querySelector('.coin-caption').textContent = '';
  });
  await sleep(duration + 190);
  wraps.forEach((wrap) => wrap.classList.remove('is-flying'));
  $('coin-stage').classList.remove('tossing');
  faces.forEach((face, coinIndex) => setCoinFace(coinIndex, face));
  renderTossResult(index);
}

function textOf(node) {
  return node && typeof node.text === 'string' ? node.text.trim() : '';
}

function renderResultLines(primary) {
  const host = $('result-lines');
  host.replaceChildren();
  const lines = primary && Array.isArray(primary.lines) ? primary.lines : [];
  if (!lines.length) {
    host.append(make('div', 'line-empty', '正在读取六爻爻辞…'));
    return;
  }
  const changing = new Set(state.casting ? state.casting.changingLines : []);
  const ordered = [...lines].sort((a, b) => a.position - b.position);
  for (const line of ordered) {
    const item = make('div', `line-text${changing.has(line.position) ? ' changing' : ''}`);
    item.append(make('span', 'line-pos', POSITION_LABELS[line.position - 1] || `${line.position}`));
    item.append(make('span', 'line-copy', line.text || ''));
    host.append(item);
  }
}

function renderResultView() {
  const primary = state.classic?.primary;
  const primaryName =
    primary?.hexagramName ||
    state.hexNames.primary ||
    (state.casting ? `#${state.casting.primary.id}` : '');
  $('result-hex-name').textContent = primaryName;
  $('result-hexagram').replaceChildren(
    createRedHexSvg({ lines: state.casting ? state.casting.lines : null, revealed: 6 }),
  );
  renderResultLines(primary);
  const judgment = primary ? textOf(primary.judgment) : '';
  $('result-judgment').textContent = judgment || '正在读取卦辞…';
  const commentary = primary
    ? [textOf(primary.commentary?.xiang), textOf(primary.commentary?.tuan)]
        .filter(Boolean)
        .join('\n\n')
    : '';
  $('result-explanation').textContent = commentary || '正在读取传统解释…';
}

function renderAutoReading() {
  const data = state.autoData;
  $('result-ai-summary').textContent = data
    ? data.plainExplanation || '暂无白话解释。'
    : state.autoSummaryError || '正在用大白话解释…';
  $('result-advice').textContent = data
    ? data.advice || '暂无建议。'
    : state.autoSummaryError || '正在整理建议…';
  $('result-notes').textContent = data
    ? 'AI 解释和建议仅供参考，不是经典原文。涉及重要决定时，请结合现实情况自行判断。'
    : state.autoSummaryError || '正在整理注意事项…';
}

function cancelAutoSummary() {
  state.autoToken += 1;
  state.autoController?.abort();
  state.autoController = null;
  state.autoSummaryPending = false;
}

async function loadAutoSummary() {
  if (!state.casting || state.autoData || state.autoSummaryPending) return;
  const selected = state.models.find((item) => item.key === state.model && item.configured);
  if (!selected || !state.interpretationAvailable) {
    state.autoSummaryError = '解读暂不可用。';
    renderAutoReading();
    return;
  }
  const token = ++state.autoToken;
  const controller = new AbortController();
  state.autoController = controller;
  const timeout = window.setTimeout(() => controller.abort(), 126000);
  state.autoSummaryPending = true;
  updateButtons();
  renderAutoReading();
  try {
    const data = await api('/api/iching/interpret', {
      method: 'POST',
      body: {
        question: buildAiQuestion(state.castQuestion),
        throws: state.casting.input.throws,
        model: state.model,
      },
      signal: controller.signal,
    });
    if (token !== state.autoToken) return;
    state.autoResult = data;
    state.autoData = data.interpretation;
    state.autoSummary = data.interpretation.plainExplanation || '';
    saveAiToHistory(data);
  } catch (error) {
    if (token !== state.autoToken) return;
    if (error?.code === 'REQUEST_ABORTED') {
      state.autoSummaryError = '解读超时，已停止等待；卦象仍在，可稍后手动重试。';
    } else if (error?.code === 'MODEL_UNSUPPORTED_QUOTE') {
      state.autoSummaryError = 'AI 解读未通过原文核对，已停止显示；可稍后重试。';
    } else {
      state.autoSummaryError = 'AI 解释暂时失败；上面的官方卦意解读仍可阅读。';
    }
  } finally {
    window.clearTimeout(timeout);
    if (state.autoController === controller) state.autoController = null;
    if (token === state.autoToken) {
      state.autoSummaryPending = false;
      updateButtons();
      renderAutoReading();
      renderAI();
    }
  }
}

function persistCastHistory() {
  if (!state.casting || state.historySaved) return;
  const primary = state.classic && state.classic.primary;
  const relating = state.classic && state.classic.relating;
  const record = {
    id: `cast-${Date.now()}`,
    createdAt: new Date().toISOString(),
    question: state.castQuestion,
    primaryId: state.casting.primary.id,
    primaryName: primary ? primary.hexagramName : `#${state.casting.primary.id}`,
    primaryBinary: state.casting.primary.binary,
    relatingId: state.casting.relating.id,
    relatingName: relating ? relating.hexagramName : `#${state.casting.relating.id}`,
    relatingBinary: state.casting.relating.binary,
    values: state.casting.values,
    changingLines: state.casting.changingLines,
    throws: state.casting.input.throws,
    lines: state.casting.lines,
  };
  state.currentRecord = record;
  saveCastHistory(record);
  setCurrentCastId(record.id);
  state.historySaved = true;
}

function saveAiToHistory(result) {
  if (!state.currentRecord) return;
  const updated = updateCastHistory(state.currentRecord.id, {
    ai: result,
    ...(state.followUps.length ? { followUps: state.followUps } : {}),
  });
  if (updated) state.currentRecord = updated;
}

async function completeCast() {
  state.complete = true;
  state.revealed = 6;
  state.busy = false;
  renderLive();
  renderResultView();
  updateButtons();
  $('cast-sheet').classList.add('result-ready');
  $('result-view').hidden = false;
  $('more-tools').hidden = false;
  $('more-tools').open = true;
  $('results-section').hidden = false;
  $('cast-title').textContent = '卦象已成';
  setTab('overview');
  await loadClassic();
  renderResultView();
  persistCastHistory();
  updateButtons();
  void loadAutoSummary();
}

async function startCast() {
  if (state.busy || state.replaying) return;
  cancelAutoSummary();
  clearError();
  if (state.complete && state.casting) {
    openCastModal();
    revealResults();
    updateButtons();
    return;
  }
  const question = $('question').value.trim();
  if (!question) {
    showQuestionError();
    return;
  }
  state.question = question;
  state.castQuestion = question;
  $('question-hint').hidden = true;
  state.busy = true;
  state.casting = null;
  state.complete = false;
  state.revealed = 0;
  state.hexNames = {};
  state.classic = null;
  clearCurrentCastId();
  state.ai = null;
  state.autoSummary = null;
  state.autoData = null;
  state.autoResult = null;
  state.autoSummaryError = null;
  state.autoSummaryPending = false;
  state.followUps = [];
  state.followUpPending = false;
  state.historySaved = false;
  state.currentRecord = null;
  $('cast-sheet').classList.remove('result-ready');
  $('result-view').hidden = true;
  $('more-tools').hidden = true;
  $('results-section').hidden = true;
  openCastModal();
  $('cast-title').textContent = '起卦中';
  $('cast-question-echo').textContent = question;
  setCastTime();
  $('toss-result').replaceChildren(make('span', 'toss-placeholder', '正在连接真实起卦 API…'));
  setCastProgress(0);
  resetCoins();
  renderLive();
  renderOverview();
  renderTossResult(-1);
  updateButtons();
  try {
    $('toss-label').textContent = '正在请求真实随机币面…';
    const data = await api('/api/iching/cast/random', { method: 'POST', body: {} });
    state.casting = data;
    state.revealed = 0;
    resetCoins();
    renderLive();
    renderOverview();
    renderTossResult(-1);
    for (let index = 0; index < 6; index += 1) {
      setCastProgress(index + 1);
      $('toss-label').textContent = `自动起卦 · 第 ${index + 1} / 6 爻`;
      await animateGroup(index);
      state.revealed = index + 1;
      renderTossResult(index);
      renderLive();
      renderProgress();
      if (index < 5) await sleep(state.reduceMotion ? 60 : 180);
    }
    state.busy = false;
    await completeCast();
    revealResults({ scroll: true });
    updateButtons();
  } catch (error) {
    showError(error);
    $('toss-label').textContent = '起卦失败 · 可重试';
    $('toss-result').replaceChildren(
      make('span', 'toss-placeholder', '起卦失败，未展示虚假结果。'),
    );
    state.busy = false;
    updateButtons();
  }
}

async function replaySequence() {
  if (state.busy || state.replaying || !state.complete || !state.casting) return;
  clearError();
  state.busy = true;
  state.replaying = true;
  state.complete = false;
  state.revealed = 0;
  openCastModal();
  $('cast-sheet').classList.remove('result-ready');
  $('result-view').hidden = true;
  $('more-tools').hidden = true;
  $('results-section').hidden = true;
  $('cast-title').textContent = '重播起卦中';
  setCastProgress(0);
  resetCoins();
  renderLive();
  renderOverview();
  updateButtons();
  try {
    for (let index = 0; index < 6; index += 1) {
      setCastProgress(index + 1);
      await animateGroup(index);
      state.revealed = index + 1;
      renderTossResult(index);
      renderLive();
      if (index < 5) await sleep(state.reduceMotion ? 60 : 180);
    }
    state.busy = false;
    state.replaying = false;
    await completeCast();
    revealResults({ scroll: true });
  } catch (error) {
    state.busy = false;
    state.replaying = false;
    state.complete = true;
    showError(error);
    renderLive();
    renderOverview();
    updateButtons();
  }
}

function resetCast() {
  if (!state.casting && !state.complete) return;
  if (!window.confirm('重新起卦会丢失当前卦象和解读，确定继续？')) return;
  cancelAutoSummary();
  clearCurrentCastId();
  state.casting = null;
  state.complete = false;
  state.busy = false;
  state.replaying = false;
  state.revealed = 0;
  state.question = $('question').value.trim();
  state.hexNames = {};
  state.classic = null;
  state.ai = null;
  state.autoSummary = null;
  state.autoData = null;
  state.autoResult = null;
  state.autoSummaryError = null;
  state.autoSummaryPending = false;
  state.followUps = [];
  state.followUpPending = false;
  state.castQuestion = '';
  state.currentRecord = null;
  resetCoins();
  renderLive();
  renderOverview();
  $('toss-result').replaceChildren(make('span', 'toss-placeholder', '等待第一次抛掷'));
  $('classic-content').replaceChildren(
    make('div', 'empty-tab', '经典原文只从正式知识库读取。完成起卦后可查看。'),
  );
  $('ai-content').replaceChildren(
    make('div', 'empty-tab', '完成起卦后，生成基于本次卦象与经典文本的解读。'),
  );
  $('ai-status').textContent = '先完成起卦';
  $('follow-up-panel').hidden = true;
  $('follow-up-messages').replaceChildren();
  $('follow-up-input').value = '';
  $('follow-up-error').hidden = true;
  $('results-section').hidden = true;
  $('result-view').hidden = true;
  $('more-tools').hidden = true;
  $('cast-sheet').classList.remove('result-ready');
  $('cast-title').textContent = '起卦中';
  $('cast-time').textContent = '—';
  setCastProgress(0);
  $('cast-modal').hidden = true;
  document.body.classList.remove('casting-open');
  clearError();
  updateButtons();
  setTab('overview');
}

async function runAI() {
  if (!state.complete || !state.casting || state.busy || state.autoSummaryPending) return;
  clearError();
  const question = state.castQuestion.trim();
  if (!question) {
    showQuestionError();
    return;
  }
  const selected = state.models.find((item) => item.key === state.model);
  if (!selected || !selected.configured || !state.interpretationAvailable) {
    showError(new ApiError('MODEL_NOT_CONFIGURED', '解读暂不可用', 503));
    return;
  }
  if (state.autoResult) {
    state.ai = state.autoResult;
    renderAI();
    saveAiToHistory(state.ai);
    setTab('ai');
    $('ai-status').textContent = `完成 · ${state.ai.model.actualModel} · 已复用本次自动解读`;
    $('ai-status').className = 'ai-status';
    return;
  }
  state.busy = true;
  const button = $('ai-button');
  let finalStatus = '';
  let failed = false;
  setLoading(button, true, '正在生成解读…');
  $('ai-status').textContent = '正在生成解读…';
  $('ai-status').className = 'ai-status loading';
  updateButtons();
  try {
    state.ai = await api('/api/iching/interpret', {
      method: 'POST',
      body: {
        question: buildAiQuestion(question),
        throws: state.casting.input.throws,
        model: state.model,
      },
      signal: AbortSignal.timeout(126000),
    });
    renderAI();
    saveAiToHistory(state.ai);
    finalStatus = '解读已生成';
    setTab('ai');
  } catch (error) {
    showError(error);
    failed = true;
    finalStatus = '解读失败 · 结果已清空';
    $('ai-content').replaceChildren(
      make('div', 'empty-tab', '解读失败；旧结果已清除，可修正后重试。'),
    );
    setTab('ai');
  } finally {
    state.busy = false;
    setLoading(button, false);
    updateButtons();
    $('ai-status').textContent = finalStatus;
    $('ai-status').className = `ai-status${failed ? ' error' : ''}`;
  }
}

function readableVerification(text) {
  return String(text || '')
    .replace(/核验状态为\s*PARTIALLY_VERIFIED/g, '核验状态为：部分原文待补充')
    .replace(/核验状态为\s*UNVERIFIED/g, '核验状态为：原文尚未核对')
    .replace(/核验状态为\s*VERIFIED/g, '核验状态为：原文已核对')
    .replace(/PARTIALLY_VERIFIED/g, '部分原文待补充')
    .replace(/UNVERIFIED/g, '原文尚未核对')
    .replace(/VERIFIED/g, '原文已核对');
}

function renderAI() {
  const host = $('ai-content');
  const data = state.ai || state.autoResult;
  host.replaceChildren();
  if (!data) {
    host.append(
      make(
        'div',
        'empty-tab',
        state.autoSummaryError || '完成起卦后，生成基于本次卦象与经典文本的解读。',
      ),
    );
    return;
  }
  const intro = make('div', 'result-card');
  intro.append(make('h3', '', '解读上下文'));
  intro.append(make('p', 'question-echo', `所问：${data.question}`));
  intro.append(make('p', 'ai-warning', 'AI 生成内容，不是经典原文。原文与来源见“经典原文”标签。'));
  host.append(intro);
  const analysis = make('div', 'result-card');
  analysis.append(make('h3', '', '整体分析'));
  const plain = make('div', 'ai-section');
  plain.append(make('h4', '', '白话解释'));
  plain.append(make('p', '', data.interpretation.plainExplanation || '—'));
  analysis.append(plain);
  const q = make('div', 'ai-section');
  q.append(make('h4', '', '结合问题的分析'));
  q.append(make('p', '', data.interpretation.questionAnalysis || '—'));
  analysis.append(q);
  const advice = make('div', 'ai-section');
  advice.append(make('h4', '', '行动建议'));
  advice.append(make('p', '', data.interpretation.advice || '—'));
  analysis.append(advice);
  const limits = make('div', 'ai-section');
  limits.append(make('h4', '', '限制说明'));
  const list = make('ul', 'ai-limits');
  for (const item of data.interpretation.limitations)
    list.append(make('li', '', readableVerification(item)));
  limits.append(list);
  analysis.append(limits);
  analysis.append(
    make(
      'p',
      'ai-disclaimer',
      String(data.disclaimer || '').replace(/本地\s*AI\s*模型|本地模型/g, 'AI'),
    ),
  );
  host.append(analysis);
  syncFollowUpPanel();
}

async function loadClassic() {
  if (!state.casting) return;
  if (state.classic) {
    renderClassic();
    return;
  }
  const host = $('classic-content');
  host.replaceChildren(make('div', 'empty-tab', '正在读取经典原文…'));
  try {
    const [primary, relating] = await Promise.all([
      api(`/api/iching/hexagrams/${state.casting.primary.id}`),
      api(`/api/iching/hexagrams/${state.casting.relating.id}`),
    ]);
    state.classic = { primary, relating };
    state.hexNames = { primary: primary.hexagramName, relating: relating.hexagramName };
    renderClassic();
    renderOverview();
  } catch (error) {
    showError(error);
    host.replaceChildren(make('div', 'empty-tab', '经典原文读取失败；请稍后重试。'));
  }
}

function renderClassic() {
  const host = $('classic-content');
  host.replaceChildren();
  if (!state.classic) return;
  host.append(renderKnowledgeHex(state.classic.primary, '本卦'));
  host.append(renderKnowledgeHex(state.classic.relating, '变卦'));
}

async function queryById(id) {
  const host = $('knowledge-result');
  clearError();
  host.replaceChildren(make('div', 'empty-tab', '正在查询经典文本…'));
  setTab('knowledge');
  try {
    if (!Number.isInteger(id) || id < 1)
      throw new ApiError('INVALID_HEXAGRAM_ID', '卦号必须是正整数', 400);
    host.replaceChildren(renderKnowledgeHex(await api(`/api/iching/hexagrams/${id}`), '知识查询'));
  } catch (error) {
    showError(error);
    host.replaceChildren(make('div', 'empty-tab', '查询失败；请检查输入或稍后重试。'));
  }
}

async function queryByName(name) {
  const host = $('knowledge-result');
  clearError();
  host.replaceChildren(make('div', 'empty-tab', '正在查询经典文本…'));
  setTab('knowledge');
  try {
    if (!name.trim()) throw new ApiError('INVALID_QUERY', '请输入卦名', 400);
    host.replaceChildren(
      renderKnowledgeHex(
        await api(`/api/iching/hexagrams?name=${encodeURIComponent(name.trim())}`),
        '知识查询',
      ),
    );
  } catch (error) {
    showError(error);
    host.replaceChildren(make('div', 'empty-tab', '查询失败；请检查名称或选择更精确的名称。'));
  }
}

async function queryLine(id, position, language) {
  const host = $('knowledge-result');
  clearError();
  host.replaceChildren(make('div', 'empty-tab', '正在查询爻辞…'));
  setTab('knowledge');
  try {
    if (!Number.isInteger(id) || id < 1)
      throw new ApiError('INVALID_HEXAGRAM_ID', '卦号必须是正整数', 400);
    const data = await api(
      `/api/iching/hexagrams/${id}/lines/${position}?lang=${encodeURIComponent(language)}`,
    );
    const card = make('div', 'result-card');
    card.append(
      make(
        'h3',
        '',
        `爻辞 · ${data.hexagramName} · ${POSITION_LABELS[data.position - 1] || `第 ${data.position} 爻`}`,
      ),
    );
    card.append(renderKnowledgeText(data));
    host.replaceChildren(card);
  } catch (error) {
    showError(error);
    host.replaceChildren(make('div', 'empty-tab', '查询失败；请检查卦号、爻位或语言。'));
  }
}

function setTab(name) {
  state.tab = name;
  document.querySelectorAll('.tab').forEach((tab) => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document
    .querySelectorAll('.tab-panel')
    .forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${name}`));
  if (name === 'classic' && state.complete) loadClassic();
}

function bindEvents() {
  $('toss-button').addEventListener('click', startCast);
  $('close-cast').addEventListener('click', closeCastModal);
  $('new-cast-button').addEventListener('click', resetCast);
  $('favorite-button').addEventListener('click', () => {
    if (!state.currentRecord) return;
    toggleFavorite(state.currentRecord);
    updateButtons();
  });
  $('replay-button').addEventListener('click', replaySequence);
  $('reset-button').addEventListener('click', resetCast);
  $('ai-button').addEventListener('click', runAI);
  $('follow-up-form').addEventListener('submit', (event) => {
    event.preventDefault();
    sendFollowUp();
  });
  $('follow-up-input').addEventListener('input', syncFollowUpPanel);
  $('question').addEventListener('input', () => {
    state.question = $('question').value.trim();
    $('question-hint').hidden = true;
    clearError();
    updateButtons();
  });
  document
    .querySelectorAll('.tab')
    .forEach((tab) => tab.addEventListener('click', () => setTab(tab.dataset.tab)));
  $('knowledge-id-form').addEventListener('submit', (event) => {
    event.preventDefault();
    queryById(Number($('knowledge-id').value));
  });
  $('knowledge-name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    queryByName($('knowledge-name').value);
  });
  $('line-form').addEventListener('submit', (event) => {
    event.preventDefault();
    queryLine(
      Number($('line-id').value),
      Number($('line-position').value),
      $('line-language').value.trim(),
    );
  });
}

async function loadModels() {
  try {
    const models = await api('/api/iching/models');
    state.models = models.models;
    state.interpretationAvailable = Boolean(models.interpretationAvailable);
    const preferred =
      models.models.find((item) => item.key === '7b' && item.configured) ||
      models.models.find((item) => item.configured) ||
      null;
    state.model = preferred ? preferred.key : null;
    setServiceState('服务正常', 'ok');
  } catch (error) {
    state.models = [];
    state.model = null;
    state.interpretationAvailable = false;
    setServiceState('服务暂时不可用', 'error');
    showError(error);
  }
  updateButtons();
}

mountSubpageBar({ title: '易经', backHref: '/pages/divination.html', backLabel: '返回' });
mountTabbar('divination');

const PROFILE_KEY = 'yj_profile_v1';

function readProfile() {
  const name = $('profile-name')?.value.trim() || '';
  const gender = $('profile-gender')?.value || '';
  const age = $('profile-age')?.value.trim() || '';
  const birth = $('profile-birth')?.value || '';
  const place = $('profile-place')?.value.trim() || '';
  return { name, gender, age, birth, place };
}

function saveProfile() {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(readProfile()));
  } catch {
    /* storage unavailable */
  }
}

function restoreProfile() {
  try {
    const data = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}') || {};
    if ($('profile-name')) $('profile-name').value = data.name || '';
    if ($('profile-gender')) $('profile-gender').value = data.gender || '';
    if ($('profile-age')) $('profile-age').value = data.age || '';
    if ($('profile-birth')) $('profile-birth').value = data.birth || '';
    if ($('profile-place')) $('profile-place').value = data.place || '';
  } catch {
    /* ignore */
  }
}

function buildAiQuestion(baseQuestion) {
  const profile = readProfile();
  const bits = [];
  if (profile.name) bits.push(`称呼：${profile.name}`);
  if (profile.gender) bits.push(`性别：${profile.gender}`);
  if (profile.age) bits.push(`年龄：${profile.age}`);
  if (profile.birth) bits.push(`生日：${profile.birth}`);
  if (profile.place) bits.push(`出生地：${profile.place}`);
  return bits.length ? `${baseQuestion}\n\n求测人信息：${bits.join('；')}` : baseQuestion;
}

function bindProfileAndPresets() {
  restoreProfile();
  for (const input of [
    'profile-name',
    'profile-gender',
    'profile-age',
    'profile-birth',
    'profile-place',
  ]) {
    $(input)?.addEventListener('input', saveProfile);
    $(input)?.addEventListener('change', saveProfile);
  }
  document.querySelectorAll('.ask-preset').forEach((button) => {
    button.addEventListener('click', () => {
      const question = $('question');
      question.value = button.dataset.preset || '';
      state.question = question.value.trim();
      $('question-hint').hidden = true;
      clearError();
      document.querySelectorAll('.ask-preset').forEach((item) => {
        item.classList.toggle('active', item === button);
      });
      question.focus();
      updateButtons();
    });
  });
}

const FACE_BY_VALUE = {
  6: ['back', 'back', 'back'],
  7: ['back', 'back', 'front'],
  8: ['back', 'front', 'front'],
  9: ['front', 'front', 'front'],
};

function validThrows(value) {
  return (
    Array.isArray(value) &&
    value.length === 6 &&
    value.every(
      (group) =>
        Array.isArray(group) &&
        group.length === 3 &&
        group.every((face) => face === 'back' || face === 'front'),
    )
  );
}

function throwsFromValues(values) {
  if (!Array.isArray(values) || values.length !== 6) return null;
  if (values.some((value) => !FACE_BY_VALUE[value])) return null;
  return values.map((value) => [...FACE_BY_VALUE[value]]);
}

function linesFromValues(values) {
  if (!Array.isArray(values) || values.length !== 6) return null;
  return values.map((value, index) => ({
    position: index + 1,
    faces: [...FACE_BY_VALUE[value]],
    value,
    yinYang: value === 6 || value === 8 ? 'yin' : 'yang',
    changing: value === 6 || value === 9,
  }));
}

function binaryFromLines(lines, changed = false) {
  return lines
    .slice()
    .reverse()
    .map((line) => {
      const yang = line.yinYang === 'yang';
      const next = changed && line.changing ? !yang : yang;
      return next ? '1' : '0';
    })
    .join('');
}

function validRecord(record) {
  return Boolean(
    record &&
    record.id &&
    typeof record.question === 'string' &&
    Number.isInteger(record.primaryId) &&
    Number.isInteger(record.relatingId) &&
    Array.isArray(record.values) &&
    record.values.length === 6 &&
    record.values.every((value) => value === 6 || value === 7 || value === 8 || value === 9),
  );
}

function validLines(lines) {
  return Boolean(
    Array.isArray(lines) &&
    lines.length === 6 &&
    lines.every(
      (line) =>
        line &&
        Number.isInteger(line.position) &&
        (line.value === 6 || line.value === 7 || line.value === 8 || line.value === 9) &&
        (line.yinYang === 'yin' || line.yinYang === 'yang') &&
        typeof line.changing === 'boolean',
    ),
  );
}

function validSavedAI(ai) {
  return Boolean(
    ai &&
    typeof ai === 'object' &&
    ai.interpretation &&
    typeof ai.interpretation.plainExplanation === 'string' &&
    ai.model &&
    typeof ai.model === 'object',
  );
}

async function restoreCurrentCast() {
  const id = getCurrentCastId();
  if (!id) return false;
  const record = getCastHistory(id);
  if (!validRecord(record)) {
    clearCurrentCastId();
    return false;
  }
  const throws = validThrows(record.throws) ? record.throws : throwsFromValues(record.values);
  const lines = validLines(record.lines) ? record.lines : linesFromValues(record.values);
  if (!throws || !lines) {
    clearCurrentCastId();
    return false;
  }

  state.casting = {
    input: { throws },
    values: record.values,
    lines,
    primary: {
      id: record.primaryId,
      binary: record.primaryBinary || binaryFromLines(lines),
    },
    relating: {
      id: record.relatingId,
      binary: record.relatingBinary || binaryFromLines(lines, true),
    },
    changingLines: Array.isArray(record.changingLines)
      ? record.changingLines
      : lines.filter((line) => line.changing).map((line) => line.position),
  };
  state.question = record.question;
  state.castQuestion = record.question;
  $('question').value = record.question;
  state.complete = true;
  state.busy = false;
  state.revealed = 6;
  state.historySaved = true;
  state.currentRecord = record;
  state.hexNames = {
    primary: record.primaryName || `#${record.primaryId}`,
    relating: record.relatingName || `#${record.relatingId}`,
  };
  const savedAI = validSavedAI(record.ai) ? record.ai : null;
  state.classic = null;
  state.ai = savedAI;
  state.autoResult = savedAI;
  state.autoData = savedAI?.interpretation || null;
  state.autoSummary = savedAI?.interpretation?.plainExplanation || '';
  state.autoSummaryError = savedAI ? null : '已恢复上次起卦；记录里没有保存解读，可手动生成。';
  state.followUps = Array.isArray(record.followUps) ? record.followUps : [];
  state.followUpPending = false;
  state.autoSummaryPending = false;

  openCastModal();
  $('cast-title').textContent = '已恢复上次起卦';
  $('cast-time').textContent = record.createdAt
    ? new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(record.createdAt))
    : '—';
  $('result-view').hidden = false;
  $('more-tools').hidden = false;
  $('more-tools').open = true;
  $('results-section').hidden = false;
  $('cast-sheet').classList.add('result-ready');
  setCastProgress(6);
  setTab('overview');
  renderLive();
  renderResultView();
  renderAutoReading();
  updateButtons();
  await loadClassic();
  renderResultView();
  if (state.ai) renderAI();
  updateButtons();
  return true;
}

async function init() {
  state.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  createCoins();
  try {
    const module = await import('../components/coin-cast/index.js');
    stage3d = await module.createCoin3DStage($('coin-canvas'), {
      reducedMotion: state.reduceMotion,
    });
    $('coin-stage').classList.add('has-3d');
    $('coin-canvas').hidden = false;
    if ($('coin3d-note')) $('coin3d-note').hidden = true;
    requestAnimationFrame(() => stage3d && stage3d.resize());
  } catch {
    stage3d = null;
    $('coin-stage').classList.remove('has-3d');
    $('coin-canvas').hidden = true;
    if ($('coin3d-note')) $('coin3d-note').hidden = false;
  }
  bindProfileAndPresets();
  bindEvents();
  renderLive();
  updateButtons();
  await loadModels();
  await restoreCurrentCast();
  window.addEventListener('beforeunload', () => {
    if (stage3d) stage3d.dispose();
  });
}

init().catch((error) => {
  setServiceState('页面初始化失败', 'error');
  showError(error);
});
