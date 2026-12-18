import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';
import {
  formatRecordTime,
  getBaziRecord,
  getCurrentBaziId,
  isFavorite,
  listBaziRecords,
  saveBaziRecord,
  setCurrentBaziId,
  toggleFavorite,
} from '../core/storage.js';
import { loadProfile, saveProfile } from '../core/profile.js';
import { checkBaziRecordForRead } from '/shared/bazi-schema.js';

mountSubpageBar({ title: '八字', backHref: '/pages/divination.html', backLabel: '返回' });
mountTabbar('divination');

const $ = (id) => document.getElementById(id);
const state = {
  chart: null,
  interpretation: null,
  question: '',
  profile: null,
  busy: false,
  interpretationAvailable: false,
  liuNianYear: null,
  liuYueYear: null,
  liuYueMonth: null,
  historyMode: false,
  consistencyStatus: 'idle',
  consistency: null,
  consistencyError: null,
  activePanel: 'core',
  analysisMenuOpen: false,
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
    BAZI_INVALID_DATE: '公历日期无效，请重新选择。',
    BAZI_INVALID_TIME: '出生时间无效，请使用 HH:mm。',
    BAZI_UNSUPPORTED_TIMEZONE: '目前仅支持中国标准时间 UTC+8。',
    BAZI_LUNAR_NOT_SUPPORTED: '目前仅支持公历输入。',
    BAZI_CHART_NOT_FOUND: '这次排盘会话已过期，请重新排盘。',
    BAZI_MODEL_NOT_CONFIGURED: '解读暂不可用，排盘仍然保留。',
    BAZI_MODEL_UNAVAILABLE: '解读暂不可用，排盘仍然保留。',
    BAZI_MODEL_TIMEOUT: '解读超时，排盘仍然保留，可稍后重试。',
    BAZI_MODEL_OUTPUT_INVALID: '解读格式异常，已停止显示，排盘仍然保留。',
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
  const node = $('bazi-ai-status');
  node.textContent = text;
  node.classList.toggle('error', error);
}

function currentProfileSummary(chart) {
  const profile = state.profile;
  const gender = profile?.gender || chart?.input?.gender || 'unspecified';
  const country = profile?.country || chart?.input?.country || '';
  const birthplace = profile?.birthplace || chart?.input?.birthplace || '';
  const timezone = profile?.timezone || chart?.input?.timezone || 'Asia/Shanghai';
  const precision = profile
    ? profile.timeKnown
      ? '时间精确到分钟'
      : '时间精度未知'
    : chart?.input?.timePrecision === 'minute' ||
        (chart?.input?.timePrecision === undefined && chart?.input?.timeKnown === true)
      ? '时间精确到分钟'
      : '时间精度未知';
  const genderLabel =
    { male: '男', female: '女', unspecified: '性别未填写' }[gender] || '性别未填写';
  const place = [country, birthplace].filter(Boolean).join(' · ');
  return `${profile?.name ? `${profile.name} · ` : ''}${genderLabel} · ${place || '出生地未填写'} · ${timezone} · ${precision}`;
}

function applyProfileToForm(profile) {
  if (!profile) return;
  $('bazi-date').value = profile.birthDate || '';
  $('bazi-gender').value = profile.gender || 'unspecified';
  $('bazi-country').value = profile.country || '';
  $('bazi-birthplace').value = profile.birthplace || '';
  $('bazi-timezone').value = profile.timezone || 'Asia/Shanghai';
  const unknown = !(profile.timeKnown === true);
  $('bazi-time-unknown').checked = unknown;
  $('bazi-time').disabled = unknown;
  $('bazi-time').value = unknown ? '' : profile.birthTime || '';
}

function readFormProfile() {
  return {
    ...(state.profile || {}),
    name: state.profile?.name || '',
    gender: $('bazi-gender').value,
    country: $('bazi-country').value,
    birthplace: $('bazi-birthplace').value,
    timezone: $('bazi-timezone').value,
    birthDate: $('bazi-date').value,
    birthTime: $('bazi-time').value,
    timeKnown: !$('bazi-time-unknown').checked,
  };
}

function saveProfileFromForm() {
  try {
    state.profile = saveProfile(readFormProfile());
    $('bazi-profile-status').textContent = '已保存到本机；之后的排盘会自动预填。';
    $('bazi-profile-status').hidden = false;
    renderProfileLine();
  } catch {
    $('bazi-profile-status').textContent = '资料保存失败，请检查输入。';
    $('bazi-profile-status').hidden = false;
  }
}

function renderProfileLine() {
  if (!state.chart) return;
  $('bazi-profile-summary').textContent = currentProfileSummary(state.chart);
}

function renderPillars() {
  const host = $('bazi-pillars');
  host.replaceChildren();
  const pillars = state.chart?.pillars;
  for (const key of ['year', 'month', 'day', 'hour']) {
    const pillar = pillars?.[key];
    const card = make('article', 'bazi-pillar');
    card.append(
      make(
        'div',
        'bazi-pillar-label',
        pillar?.label || { year: '年柱', month: '月柱', day: '日柱', hour: '时柱' }[key],
      ),
    );
    if (pillar) {
      card.append(make('div', 'bazi-pillar-ganzhi', pillar.ganZhi));
      card.append(
        make('div', 'bazi-pillar-wx', `${pillar.wuXing} · ${pillar.naYin || '纳音未载'}`),
      );
    } else {
      card.classList.add('missing');
      card.append(make('div', 'bazi-pillar-ganzhi', '未生成'));
      card.append(make('div', 'bazi-pillar-wx', '缺少出生时间'));
    }
    host.append(card);
  }
}

function normalizeStats(chart) {
  const counts = chart.wuXing || {};
  const total = Object.values(counts).reduce((sum, value) => sum + (Number(value) || 0), 0);
  const provided = chart.wuXingStats;
  const percent = provided?.percent || {};
  return {
    total,
    percent: Object.fromEntries(
      ['木', '火', '土', '金', '水'].map((element) => [
        element,
        typeof percent[element] === 'number'
          ? percent[element]
          : total
            ? Math.round(((counts[element] || 0) / total) * 1000) / 10
            : 0,
      ]),
    ),
    scope: provided?.scope || `四柱天干与地支本气，共 ${total} 个字符（不含藏干、纳音、月令权重）`,
    note: provided?.note || '这里只统计五行出现数量/比例，不等于旺衰判断。',
  };
}

function renderWuXing() {
  const chart = state.chart;
  if (!chart) return;
  const host = $('bazi-wuxing-bars');
  host.replaceChildren();
  const stats = normalizeStats(chart);
  const counts = chart.wuXing || {};
  for (const element of ['木', '火', '土', '金', '水']) {
    const row = make('div', 'bazi-wuxing-row');
    row.append(make('span', 'bazi-wuxing-element', element));
    const track = make('div', 'bazi-wuxing-track');
    const fill = make('div', 'bazi-wuxing-fill');
    fill.style.width = `${stats.percent[element] ?? 0}%`;
    track.append(fill);
    row.append(track);
    row.append(
      make(
        'span',
        'bazi-wuxing-value',
        `${counts[element] ?? 0} · ${stats.percent[element] ?? 0}%`,
      ),
    );
    host.append(row);
  }
  $('bazi-wuxing-scope').textContent = `统计范围：${stats.scope}`;
  $('bazi-wuxing-note').textContent = userCopy(stats.note);
}

function metaRow(label, value) {
  const row = make('div', 'bazi-meta-row');
  row.append(make('span', '', label));
  row.append(make('strong', '', value));
  return row;
}

function renderMeta() {
  const host = $('bazi-meta');
  host.replaceChildren();
  const chart = state.chart;
  if (!chart) return;
  host.append(metaRow('农历', `第${chart.lunar.monthInChinese}月${chart.lunar.dayInChinese}日`));
  host.append(metaRow('日主', `${chart.dayMaster.gan}${chart.dayMaster.element}`));
  host.append(
    metaRow('上一个节', `${chart.boundaries.prevJie.name} ${chart.boundaries.prevJie.at}`),
  );
  host.append(
    metaRow('下一个节', `${chart.boundaries.nextJie.name} ${chart.boundaries.nextJie.at}`),
  );
  $('bazi-warnings').replaceChildren();
  for (const warning of chart.warnings || []) {
    $('bazi-warnings').append(make('p', 'bazi-warning', userCopy(warning)));
  }
}

function aiSection(title, text) {
  const section = make('div', 'bazi-ai-section');
  section.append(make('h4', '', title));
  section.append(make('p', '', friendlyAiText(text)));
  return section;
}

function renderInterpretation() {
  const host = $('bazi-ai-content');
  host.replaceChildren();
  const interpretation = state.interpretation;
  if (!interpretation) {
    setAiStatus(state.interpretationAvailable ? '尚未生成' : 'AI 解读暂不可用');
    $('bazi-interpret').disabled = !state.interpretationAvailable || state.busy || !state.chart;
    return;
  }
  setAiStatus('已生成');
  host.append(aiSection('整体解读', interpretation.summary));
  for (const item of interpretation.dimensions || []) {
    host.append(aiSection(item.title, item.content));
  }
  host.append(aiSection('行动建议', interpretation.advice));
  if (interpretation.limitations?.length) {
    const section = make('div', 'bazi-ai-section');
    section.append(make('h4', '', '限制说明'));
    const list = make('ul');
    for (const item of interpretation.limitations)
      list.append(make('li', '', friendlyAiText(item)));
    section.append(list);
    host.append(section);
  }
  host.append(make('p', 'bazi-ai-disclaimer', friendlyAiText(interpretation.disclaimer || '')));
  $('bazi-interpret').disabled = state.busy;
}

function ageText(age) {
  if (!age) return '未提供';
  const parts = [];
  if (age.years) parts.push(`${age.years}年`);
  if (age.months) parts.push(`${age.months}个月`);
  if (age.days) parts.push(`${age.days}天`);
  if (age.hours) parts.push(`${age.hours}小时`);
  return parts.length ? parts.join('') : '不足1小时';
}

function renderDaYun() {
  const chart = state.chart;
  const host = $('bazi-dayun-content');
  const stepsHost = $('bazi-dayun-steps');
  const badge = $('bazi-dayun-badge');
  const note = $('bazi-dayun-note');
  host.replaceChildren();
  stepsHost.replaceChildren();
  if (!chart) return;
  const dayun = chart.daYun;
  if (!dayun) {
    badge.textContent = '旧记录无数据';
    badge.className = 'bazi-badge muted';
    host.append(
      make(
        'p',
        'bazi-dayun-unavailable',
        '这是旧版八字记录，没有大运计算结果；不会自动重算或改写旧记录。',
      ),
    );
    note.textContent = '';
    return;
  }
  if (!dayun.available) {
    badge.textContent = '暂不可用';
    badge.className = 'bazi-badge muted';
    host.append(
      make('p', 'bazi-dayun-unavailable', dayun.reason || '当前资料不足，暂无法计算大运。'),
    );
    note.textContent = dayun.note || '';
    return;
  }
  badge.textContent = dayun.direction === 'forward' ? '顺排' : '逆排';
  badge.className = 'bazi-badge';
  const addLine = (label, value) => {
    const line = make('p', 'bazi-dayun-line');
    line.append(make('strong', '', `${label}：`));
    line.append(document.createTextNode(value));
    host.append(line);
  };
  addLine('方向依据', dayun.directionBasis || '');
  addLine('起运年龄', ageText(dayun.startAge));
  addLine('起运日期', dayun.startAt || '未计算');
  if (dayun.targetJie) addLine('目标节气', `${dayun.targetJie.name} ${dayun.targetJie.at}`);
  for (const step of dayun.steps || []) {
    const card = make('article', 'bazi-dayun-step');
    card.append(make('div', 'bazi-dayun-step-index', `第 ${step.index} 步`));
    card.append(make('div', 'bazi-dayun-step-gz', step.ganZhi));
    const dateLine = make('div', 'bazi-dayun-step-date');
    dateLine.append(document.createTextNode(step.startAt));
    dateLine.append(document.createElement('br'));
    dateLine.append(document.createTextNode(`至 ${step.endAt}`));
    card.append(dateLine);
    stepsHost.append(card);
  }
  note.textContent = dayun.precision || '';
}

function renderLiuNian() {
  const chart = state.chart;
  const select = $('bazi-liunian-year');
  const host = $('bazi-liunian-content');
  const badge = $('bazi-liunian-badge');
  const note = $('bazi-liunian-note');
  host.replaceChildren();
  const data = chart?.liuNian;
  if (!data) {
    select.replaceChildren();
    select.disabled = true;
    badge.textContent = '旧记录无数据';
    badge.className = 'bazi-badge muted';
    host.append(
      make(
        'p',
        'bazi-liunian-unavailable',
        '这是旧版八字记录，没有流年计算结果；不会自动重算旧记录。',
      ),
    );
    note.textContent = '';
    return;
  }
  select.disabled = false;
  const desired = state.liuNianYear ?? data.currentActiveYear;
  if (!select.options.length) {
    for (const item of data.years) {
      const option = document.createElement('option');
      option.value = String(item.year);
      option.textContent = `${item.year} · ${item.ganZhi}`;
      select.append(option);
    }
  }
  if (![...select.options].some((option) => Number(option.value) === desired)) {
    select.value = String(data.currentActiveYear);
    state.liuNianYear = data.currentActiveYear;
  } else {
    select.value = String(desired);
  }
  const selected = data.years.find((item) => item.year === Number(select.value));
  if (!selected) return;
  const main = make('div', 'bazi-liunian-main');
  main.append(make('span', 'bazi-liunian-year', `${selected.year}年`));
  main.append(make('span', 'bazi-liunian-gz', selected.ganZhi));
  host.append(main);
  const addLine = (label, value) => {
    const line = make('p', 'bazi-liunian-line');
    line.append(make('strong', '', `${label}：`));
    line.append(document.createTextNode(value));
    host.append(line);
  };
  addLine('有效区间', `${selected.from} 至 ${selected.to}`);
  addLine('切换边界', '立春');
  if (selected.active) addLine('当前状态', '当前有效流年');
  if (selected.daYun) {
    addLine(
      '对应大运',
      `第 ${selected.daYun.index} 步 ${selected.daYun.ganZhi}（${selected.daYun.startAt} 至 ${selected.daYun.endAt}）`,
    );
  } else {
    addLine('对应大运', selected.reason || '无法关联');
  }
  if (selected.boundaryNote) host.append(make('p', 'bazi-liunian-boundary', selected.boundaryNote));
  badge.textContent = selected.active ? '当前有效' : '可选年份';
  badge.className = 'bazi-badge';
  note.textContent = data.note;
}

function renderLiuYue() {
  const chart = state.chart;
  const yearSelect = $('bazi-liuyue-year');
  const monthSelect = $('bazi-liuyue-month');
  const host = $('bazi-liuyue-content');
  const badge = $('bazi-liuyue-badge');
  const note = $('bazi-liuyue-note');
  host.replaceChildren();
  const data = chart?.liuYue;
  if (!data) {
    yearSelect.replaceChildren();
    monthSelect.replaceChildren();
    yearSelect.disabled = true;
    monthSelect.disabled = true;
    badge.textContent = '旧记录无数据';
    badge.className = 'bazi-badge muted';
    host.append(
      make(
        'p',
        'bazi-liuyue-unavailable',
        '这是旧版八字记录，没有流月计算结果；不会自动重算旧记录。',
      ),
    );
    note.textContent = '';
    return;
  }
  yearSelect.disabled = false;
  monthSelect.disabled = false;
  if (!yearSelect.options.length) {
    for (const year of data.years) {
      const option = document.createElement('option');
      option.value = String(year.flowYear);
      option.textContent = `${year.flowYear} · ${year.ganZhi}`;
      yearSelect.append(option);
    }
  }
  const desiredYear = state.liuYueYear ?? data.currentFlowYear;
  if (![...yearSelect.options].some((option) => Number(option.value) === desiredYear)) {
    yearSelect.value = String(data.currentFlowYear);
    state.liuYueYear = data.currentFlowYear;
  } else {
    yearSelect.value = String(desiredYear);
  }
  const selectedYear = data.years.find((item) => item.flowYear === Number(yearSelect.value));
  if (!selectedYear) return;
  monthSelect.replaceChildren();
  for (const month of selectedYear.months) {
    const option = document.createElement('option');
    option.value = String(month.monthIndex);
    option.textContent = `${month.monthName} · ${month.jieName}`;
    monthSelect.append(option);
  }
  const desiredMonth =
    state.liuYueMonth !== null &&
    selectedYear.months.some((month) => month.monthIndex === state.liuYueMonth)
      ? state.liuYueMonth
      : selectedYear.flowYear === data.currentFlowYear
        ? data.currentMonthIndex
        : 0;
  monthSelect.value = String(desiredMonth);
  state.liuYueMonth = Number(monthSelect.value);
  const selected = selectedYear.months.find(
    (month) => month.monthIndex === Number(monthSelect.value),
  );
  if (!selected) return;

  const main = make('div', 'bazi-liuyue-main');
  main.append(make('span', 'bazi-liuyue-flow', `${selected.flowYear}流年 ${selectedYear.ganZhi}`));
  main.append(make('span', 'bazi-liuyue-gz', selected.ganZhi));
  main.append(make('span', 'bazi-liuyue-month', `${selected.monthName} · ${selected.jieName}`));
  host.append(main);
  const addLine = (label, value) => {
    const line = make('p', 'bazi-liuyue-line');
    line.append(make('strong', '', `${label}：`));
    line.append(document.createTextNode(value));
    host.append(line);
  };
  addLine('月令', `${selected.monthName}（${selected.jieName}）`);
  addLine('有效区间', `${selected.from} 至 ${selected.to}`);
  addLine('所属流年', `${selected.flowYear} · ${selectedYear.ganZhi}`);
  if (selected.dayunSegments.length) {
    addLine(
      '对应大运',
      selected.dayunSegments
        .map((step) => `第 ${step.index} 步 ${step.ganZhi}（${step.startAt} 至 ${step.endAt}）`)
        .join('；'),
    );
  } else {
    addLine('对应大运', selected.reason || '无法关联');
  }
  if (selected.boundaryNote) host.append(make('p', 'bazi-liuyue-boundary', selected.boundaryNote));
  badge.textContent = selected.active ? '当前有效' : '可选流月';
  badge.className = 'bazi-badge';
  note.textContent = `${data.precision} ${data.note}`;
}

const HIDDEN_ROLE_LABEL = {
  main: '主气',
  middle: '中气',
  residual: '余气',
};

function renderHiddenStems() {
  const host = $('bazi-hidden-list');
  host.replaceChildren();
  if (!state.chart) return;
  const pillars = state.chart.pillars;
  const rows = [
    ['year', '年柱'],
    ['month', '月柱'],
    ['day', '日柱'],
    ['hour', '时柱'],
  ];
  for (const [key, label] of rows) {
    const pillar = pillars?.[key];
    const row = make('div', 'bazi-hidden-row');
    const head = make('div', 'bazi-hidden-pillar');
    head.append(make('span', '', label));
    head.append(make('strong', '', pillar?.ganZhi || '未生成'));
    row.append(head);
    const stems = make('div', 'bazi-hidden-stems');
    if (!pillar) {
      stems.append(make('span', 'bazi-hidden-empty', '出生时间未知，不生成、不统计'));
    } else if (!Array.isArray(pillar.hiddenStemDetails)) {
      stems.append(make('span', 'bazi-hidden-empty', '这条记录没有藏干明细'));
    } else {
      for (const detail of pillar.hiddenStemDetails) {
        const span = make('span', 'bazi-hidden-stem');
        span.append(make('b', '', detail.gan));
        span.append(
          document.createTextNode(
            ` ${HIDDEN_ROLE_LABEL[detail.role] || detail.role} · ${detail.element} · ${detail.yinYang} · ${detail.tenGod || '十神未提供'}`,
          ),
        );
        stems.append(span);
      }
    }
    row.append(stems);
    host.append(row);
  }
}

function renderHiddenWuXing() {
  const host = $('bazi-hidden-wuxing-bars');
  host.replaceChildren();
  const data = state.chart?.wuXingWithHiddenStems;
  if (!data) {
    $('bazi-hidden-wuxing-scope').textContent = '这条记录没有含藏干五行统计。';
    $('bazi-hidden-wuxing-note').textContent = '不会自动补算。';
    return;
  }
  for (const element of ['木', '火', '土', '金', '水']) {
    const row = make('div', 'bazi-wuxing-row');
    row.append(make('span', 'bazi-wuxing-element', element));
    const track = make('div', 'bazi-wuxing-track');
    const fill = make('div', 'bazi-wuxing-fill');
    fill.style.width = `${data.percent?.[element] ?? 0}%`;
    track.append(fill);
    row.append(track);
    row.append(
      make(
        'span',
        'bazi-wuxing-value',
        `${data.counts?.[element] ?? 0} · ${data.percent?.[element] ?? 0}%`,
      ),
    );
    host.append(row);
  }
  $('bazi-hidden-wuxing-scope').textContent =
    `统计范围：${data.scope}；总计 ${data.total} 个天干/藏干。`;
  $('bazi-hidden-wuxing-note').textContent = userCopy(data.note);
}

function renderSeasonalStrength() {
  const summary = $('bazi-seasonal-summary');
  const host = $('bazi-seasonal-states');
  const note = $('bazi-seasonal-note');
  const badge = $('bazi-seasonal-badge');
  summary.replaceChildren();
  host.replaceChildren();
  const data = state.chart?.seasonalStrength;
  if (!data) {
    badge.textContent = '旧记录无数据';
    badge.className = 'bazi-badge muted';
    summary.append(
      make('p', 'bazi-season-unavailable', '这条记录没有五行季节旺衰数据；不会自动补算。'),
    );
    note.textContent = '';
    return;
  }
  badge.textContent = `${data.season}季`;
  badge.className = 'bazi-badge';
  const main = make('div', 'bazi-season-summary');
  main.append(make('span', 'bazi-season-month', data.monthName));
  main.append(make('span', 'bazi-season-label', `月柱 ${data.monthGanZhi} · 属${data.season}季`));
  summary.append(main);
  summary.append(make('p', 'bazi-season-basis', data.basis));
  for (const item of data.states) {
    const row = make('div', 'bazi-season-row');
    row.append(make('span', 'bazi-season-element', item.element));
    row.append(make('span', 'bazi-season-state', item.state));
    row.append(make('span', 'bazi-season-rule', item.rule));
    host.append(row);
  }
  note.textContent = `${userCopy(data.note)} ${userCopy(data.precision)}`;
}

const CONFIDENCE_LABEL = {
  high: '较高',
  medium: '中等',
  low: '较低',
};

function confidenceLabel(value) {
  return CONFIDENCE_LABEL[value] || '未标注';
}

function userCopy(value) {
  return String(value ?? '')
    .replace(/阶段\s*\d+\s*规则模型/g, '参考分析')
    .replace(/阶段\s*\d+/g, '')
    .replace(/确定性\s*(low|medium|high)/g, (_, level) => `参考度${confidenceLabel(level)}`)
    .replace(/置信度/g, '参考度')
    .replace(/规则模型/g, '参考分析')
    .replace(/规则版本[：:]\s*[^。]+。?/g, '')
    .replace(/本版本/g, '当前')
    .replace(/本模块/g, '本页')
    .replace(/未实现/g, '暂不提供')
    .replace(/结构化结果/g, '分析结果')
    .replace(/结构化/g, '')
    .replace(/规则候选/g, '参考方向')
    .replace(/规则结果/g, '参考结果')
    .replace(/本版/g, '当前')
    .replace(/确定性/g, '参考度');
}

function friendlyAiText(value) {
  const enumLabels = {
    unconfirmed: '未确认',
    confirmed: '已确认',
    insufficient: '信息不足',
    satisfied: '已满足',
    unsatisfied: '未满足',
  };
  return userCopy(value)
    .replace(
      /(?:置信度|参考度)\s*(low|medium|high)/gi,
      (_, level) => `参考度${confidenceLabel(level.toLowerCase())}`,
    )
    .replace(/分数：\{[^}]*\}/g, (match) => {
      const total = match.match(/"total"\s*:\s*(-?\d+)/)?.[1];
      return total !== undefined ? `评分：${total}` : '评分明细已省略';
    })
    .replace(/格局最终状态[：:]\s*insufficient/g, '格局：信息不足，暂不判定')
    .replace(
      /\((unconfirmed|confirmed|insufficient|satisfied|unsatisfied)\)/gi,
      (_, key) => enumLabels[key.toLowerCase()],
    )
    .replace(
      /\b(unconfirmed|confirmed|insufficient|satisfied|unsatisfied)\b/g,
      (_, key) => enumLabels[key.toLowerCase()],
    );
}

function renderDayMasterStrength() {
  const host = $('bazi-daymaster-content');
  const badge = $('bazi-daymaster-badge');
  const method = $('bazi-daymaster-method');
  host.replaceChildren();
  const data = state.chart?.dayMasterStrength;
  if (!data) {
    badge.textContent = '旧记录无数据';
    badge.className = 'bazi-badge muted';
    host.append(
      make('p', 'bazi-daymaster-unavailable', '这条记录没有日主强弱分析；不会自动补算。'),
    );
    method.textContent = '';
    return;
  }
  badge.textContent = `参考度 ${confidenceLabel(data.confidence)}`;
  badge.className = 'bazi-badge muted';
  const main = make('div', 'bazi-daymaster-main');
  main.append(
    make(
      'span',
      'bazi-daymaster-name',
      `${data.dayMaster.gan}${data.dayMaster.element}（${data.dayMaster.yinYang}）`,
    ),
  );
  main.append(make('span', 'bazi-daymaster-result', data.result));
  main.append(
    make(
      'span',
      'bazi-daymaster-meta',
      `评分 ${data.scores.total} · 月令${data.monthCommand.monthName}${data.monthCommand.seasonState}`,
    ),
  );
  host.append(main);
  host.append(
    make(
      'p',
      'bazi-daymaster-meta',
      `出生月令：${data.monthCommand.monthName} · ${data.monthCommand.ganZhi} · ${data.monthCommand.season}季；日主季节状态：${data.monthCommand.seasonState}（季节分 ${data.monthCommand.seasonScore}）。`,
    ),
  );

  const addFactors = (title, factors) => {
    const section = make('div', 'bazi-daymaster-section');
    section.append(make('h4', '', title));
    const list = make('div', 'bazi-daymaster-chip-list');
    for (const factor of factors) {
      const chip = make('span', 'bazi-daymaster-chip');
      chip.append(make('b', '', factor.label));
      chip.append(
        document.createTextNode(
          ` · ${factor.relation} ${factor.contribution > 0 ? '+' : ''}${factor.contribution}`,
        ),
      );
      chip.title = factor.basis;
      list.append(chip);
    }
    if (!factors.length) list.append(make('span', 'bazi-daymaster-meta', '无'));
    section.append(list);
    host.append(section);
  };
  addFactors('生扶因素', data.supportingFactors);
  addFactors('克泄耗因素', data.restrainingFactors);

  const rootSection = make('div', 'bazi-daymaster-section');
  rootSection.append(make('h4', '', '地支根气'));
  const roots = make('div', 'bazi-daymaster-roots');
  if (data.rootAnalysis.roots.length) {
    for (const root of data.rootAnalysis.roots) {
      const item = make('span', 'bazi-daymaster-root');
      item.append(make('b', '', `${root.pillarLabel}${root.branch}藏${root.gan}`));
      item.append(
        document.createTextNode(
          ` · ${root.role === 'main' ? '主气' : root.role === 'middle' ? '中气' : '余气'} · 权重 ${root.weight}`,
        ),
      );
      roots.append(item);
    }
  } else {
    roots.append(make('span', 'bazi-daymaster-meta', '已知地支中无同五行藏干根'));
  }
  rootSection.append(roots);
  rootSection.append(make('p', 'bazi-daymaster-meta', userCopy(data.rootAnalysis.note)));
  host.append(rootSection);

  const details = document.createElement('details');
  details.className = 'bazi-daymaster-details';
  const summary = document.createElement('summary');
  summary.textContent = '查看每条计分依据';
  details.append(summary);
  const list = document.createElement('ul');
  for (const factor of data.factors) {
    const item = document.createElement('li');
    item.textContent = `${factor.label}：${factor.relation}，贡献 ${factor.contribution}。${factor.basis}`;
    list.append(item);
  }
  details.append(list);
  host.append(details);

  const limits = make(
    'p',
    'bazi-daymaster-limits',
    `限制与参考：${userCopy(data.limitations.join(' '))} ${userCopy(data.note)}`,
  );
  host.append(limits);
  method.textContent = '以上为结构参考，不是唯一判断标准。';
}

const FAVORABLE_STATUS_LABEL = {
  favorable: '扶抑候选',
  avoid: '需谨慎',
  uncertain: '不确定',
};

const CLIMATE_RELATION_LABEL = {
  agrees: '与调候参考同向',
  opposes: '与调候参考相反',
  neutral: '与调候参考无直接冲突',
  'not-applicable': '季节调候不强制方向',
};

function renderFavorableElements() {
  const host = $('bazi-favorable-content');
  const badge = $('bazi-favorable-badge');
  host.replaceChildren();
  const data = state.chart?.favorableElements;
  if (!data) {
    badge.textContent = '旧记录无数据';
    badge.className = 'bazi-badge muted';
    host.append(make('p', 'bazi-favorable-unavailable', '这条记录没有喜用神分析；不会自动补算。'));
    return;
  }
  badge.textContent = data.final.label;
  badge.className = 'bazi-badge muted';
  const main = make('div', 'bazi-favorable-main');
  main.append(
    make('span', 'bazi-favorable-title', `日主 ${data.dayMaster.gan}${data.dayMaster.element}`),
  );
  main.append(make('span', 'bazi-favorable-status', data.dayMaster.strength));
  main.append(
    make(
      'span',
      'bazi-favorable-meta',
      `扶抑方向：${data.direction === 'support' ? '生扶' : data.direction === 'drain-control' ? '泄耗/制约' : '暂未确定'}`,
    ),
  );
  host.append(main);
  host.append(make('p', 'bazi-favorable-meta', userCopy(data.final.summary)));
  host.append(make('p', 'bazi-favorable-meta', '以下只是参考方向，不是最终喜用神。'));

  const addChips = (title, items) => {
    const block = make('div', 'bazi-favorable-block');
    block.append(make('h4', '', title));
    const chips = make('div', 'bazi-favorable-chips');
    if (!items.length) chips.append(make('span', 'bazi-favorable-meta', '无'));
    for (const item of items) {
      const chip = make('span', 'bazi-favorable-chip');
      chip.append(make('b', '', item.element));
      chip.append(document.createTextNode(` · ${item.relation}`));
      chips.append(chip);
    }
    block.append(chips);
    host.append(block);
  };
  addChips('扶抑候选', data.favorableCandidates);
  addChips('需谨慎方向', data.avoidCandidates);

  const all = make('div', 'bazi-favorable-block');
  all.append(make('h4', '', '五行候选明细'));
  for (const candidate of data.candidates) {
    const row = make('div', 'bazi-favorable-candidate');
    const head = make('div', 'bazi-favorable-candidate-head');
    head.append(make('b', '', candidate.element));
    head.append(
      document.createTextNode(
        `${candidate.relation} · ${FAVORABLE_STATUS_LABEL[candidate.status] || candidate.status} · 已有 ${candidate.presence.count} 个（${candidate.presence.share}%）· 季节${candidate.seasonState} · ${CLIMATE_RELATION_LABEL[candidate.climateRelation]}`,
      ),
    );
    row.append(head);
    row.append(
      make('div', 'bazi-favorable-candidate-reason', userCopy(candidate.reasons.join(' '))),
    );
    if (candidate.conflicts.length) {
      row.append(
        make(
          'div',
          'bazi-favorable-candidate-reason',
          `冲突：${userCopy(candidate.conflicts.join(' '))}`,
        ),
      );
    }
    all.append(row);
  }
  host.append(all);

  const climate = make('div', 'bazi-favorable-block');
  climate.append(make('h4', '', '调候参考'));
  climate.append(
    make(
      'p',
      'bazi-favorable-meta',
      `${data.climateReference.season}季：${data.climateReference.label}；参考偏好：${data.climateReference.preferredElement || '不强制'}；是否应用：${data.climateReference.applied ? '是' : '否'}。${data.climateReference.note}`,
    ),
  );
  host.append(climate);

  if (data.conflicts.length) {
    const block = make('div', 'bazi-favorable-block');
    block.append(make('h4', '', '冲突因素'));
    for (const conflict of data.conflicts)
      block.append(make('p', 'bazi-favorable-meta', `· ${conflict}`));
    host.append(block);
  }
  if (data.missingInfo.length) {
    const block = make('div', 'bazi-favorable-block');
    block.append(make('h4', '', '缺失信息'));
    for (const item of data.missingInfo)
      block.append(make('p', 'bazi-favorable-meta', `· ${item}`));
    host.append(block);
  }
  host.append(make('p', 'bazi-favorable-note', `参考程度：${confidenceLabel(data.confidence)}。`));
  host.append(
    make('p', 'bazi-favorable-note', `已知限制：${userCopy(data.limitations.join(' '))}`),
  );
  const details = document.createElement('details');
  details.className = 'bazi-favorable-details';
  const summary = document.createElement('summary');
  summary.textContent = '查看每项理由';
  details.append(summary);
  const list = document.createElement('ul');
  list.append(make('li', '', '以上为参考方向，不作最终喜用神定论。'));
  for (const candidate of data.candidates) {
    list.append(make('li', '', `${candidate.element}：${candidate.reasons.join(' ')}`));
  }
  details.append(list);
  host.append(details);
}

const PATTERN_ROLE_LABEL = {
  main: '主气',
  middle: '中气',
  residual: '余气',
};

function renderPatternAnalysis() {
  const host = $('bazi-pattern-content');
  const badge = $('bazi-pattern-badge');
  host.replaceChildren();
  const data = state.chart?.patternAnalysis;
  if (!data) {
    badge.textContent = '旧记录无数据';
    badge.className = 'bazi-badge muted';
    host.append(make('p', 'bazi-pattern-unavailable', '这条记录没有格局分析；不会自动补算。'));
    return;
  }
  badge.textContent = data.final.label;
  badge.className = 'bazi-badge muted';
  const main = make('div', 'bazi-pattern-main');
  main.append(
    make('span', 'bazi-pattern-name', `日主 ${data.dayMaster.gan}${data.dayMaster.element}`),
  );
  main.append(make('span', 'bazi-pattern-status', data.final.label));
  main.append(
    make(
      'span',
      'bazi-pattern-meta',
      `月令 ${data.monthCommand.monthName} · ${data.monthCommand.ganZhi} · 参考度 ${confidenceLabel(data.confidence)}`,
    ),
  );
  host.append(main);
  host.append(make('p', 'bazi-pattern-meta', userCopy(data.final.summary)));
  host.append(make('p', 'bazi-pattern-meta', '以上为参考方向，不作最终定格。'));

  const hiddenBlock = make('div', 'bazi-pattern-block');
  hiddenBlock.append(make('h4', '', '月令藏干与透干'));
  const hidden = make('div', 'bazi-pattern-hidden');
  for (const item of data.monthHiddenStems) {
    const chip = make('span', '');
    chip.append(make('b', '', item.gan));
    chip.append(
      document.createTextNode(
        ` ${PATTERN_ROLE_LABEL[item.role] || item.role} · ${item.tenGod || '十神未提供'} · ${item.transparent ? `透干（${item.transparentIn.join('、')}）` : '未透干'}`,
      ),
    );
    hidden.append(chip);
  }
  hiddenBlock.append(hidden);
  host.append(hiddenBlock);

  const candidateBlock = make('div', 'bazi-pattern-block');
  candidateBlock.append(make('h4', '', '候选格局'));
  if (!data.candidates.length)
    candidateBlock.append(make('p', 'bazi-pattern-note', '无受支持的八格候选。'));
  for (const candidate of data.candidates) {
    const row = make('div', 'bazi-pattern-candidate');
    const head = make('div', 'bazi-pattern-candidate-head');
    head.append(make('b', '', candidate.name));
    head.append(
      document.createTextNode(
        `${candidate.tenGod} · ${PATTERN_ROLE_LABEL[candidate.sourceRole] || candidate.sourceRole}藏${candidate.sourceGan} · ${candidate.status === 'satisfied' ? '透干满足' : '未确认'}`,
      ),
    );
    row.append(head);
    for (const condition of candidate.conditions) {
      row.append(
        make(
          'div',
          'bazi-pattern-condition',
          `${condition.satisfied ? '✓' : '✗'} ${condition.required ? '必要条件' : '辅助条件'}：${userCopy(condition.text)}`,
        ),
      );
    }
    row.append(make('div', 'bazi-pattern-note', userCopy(candidate.reasons.join(' '))));
    if (candidate.conflicts.length) {
      row.append(make('div', 'bazi-pattern-note', `争议：${candidate.conflicts.join(' ')}`));
    }
    candidateBlock.append(row);
  }
  host.append(candidateBlock);

  if (data.unsupported.length) {
    const block = make('div', 'bazi-pattern-block');
    block.append(make('h4', '', '未纳入本版八格的藏干'));
    for (const item of data.unsupported) {
      block.append(
        make(
          'p',
          'bazi-pattern-note',
          `${item.gan}（${PATTERN_ROLE_LABEL[item.role] || item.role}，${item.tenGod || '十神未提供'}）：${item.reason}`,
        ),
      );
    }
    host.append(block);
  }
  if (data.conflicts.length) {
    const block = make('div', 'bazi-pattern-block');
    block.append(make('h4', '', '冲突与争议'));
    for (const item of data.conflicts) block.append(make('p', 'bazi-pattern-note', `· ${item}`));
    host.append(block);
  }
  if (data.missingInfo.length) {
    const block = make('div', 'bazi-pattern-block');
    block.append(make('h4', '', '缺失信息'));
    for (const item of data.missingInfo)
      block.append(make('p', 'bazi-pattern-note', `· ${userCopy(item)}`));
    host.append(block);
  }
  host.append(make('p', 'bazi-pattern-note', `参考结论：${data.final.primary || '暂不判定'}。`));
  host.append(make('p', 'bazi-pattern-note', `已知限制：${userCopy(data.limitations.join(' '))}`));
  const details = document.createElement('details');
  details.className = 'bazi-pattern-details';
  const summary = document.createElement('summary');
  summary.textContent = '查看支持范围与说明';
  details.append(summary);
  const list = document.createElement('ul');
  list.append(make('li', '', `支持格局：${data.supportedPatterns.join('、')}。`));

  details.append(list);
  host.append(details);
}

const OVERALL_STATUS_LABEL = {
  complete: '数据完整',
  partial: '部分信息缺失',
  insufficient: '关键数据不足',
};

function renderOverallInterpretation() {
  const host = $('bazi-overall-content');
  const badge = $('bazi-overall-badge');
  host.replaceChildren();
  const data = state.chart?.overallInterpretation;
  if (!data) {
    badge.textContent = '旧记录无数据';
    badge.className = 'bazi-badge muted';
    host.append(make('p', 'bazi-overall-unavailable', '这条记录没有综合解读；不会自动补算。'));
    return;
  }
  badge.textContent = OVERALL_STATUS_LABEL[data.status] || data.status;
  badge.className = 'bazi-badge';
  host.append(make('p', 'bazi-overall-summary', userCopy(data.conclusion.summary)));

  const overview = make('div', 'bazi-overall-block');
  overview.append(make('h4', '', '命局概览'));
  const tags = make('div', 'bazi-overall-tags');
  for (const value of [
    `日主 ${data.overview.dayMaster.gan}${data.overview.dayMaster.element}`,
    `月令 ${data.overview.month.name}`,
    `季节 ${data.overview.month.season}`,
    `强弱 ${data.overview.strength?.result || '未提供'}`,
  ]) {
    tags.append(make('span', 'bazi-overall-tag', value));
  }
  overview.append(tags);
  overview.append(
    make(
      'p',
      'bazi-overall-p',
      `原五行口径 ${data.overview.statistics.originalTotal ?? '未提供'}；含藏干口径 ${data.overview.statistics.hiddenTotal ?? '未提供'}；时柱${data.overview.timeKnown ? '已参与' : '未生成'}。`,
    ),
  );
  host.append(overview);

  const addList = (label, items) => {
    const section = make('div', 'bazi-overall-block');
    section.append(make('h4', '', label));
    if (!items.length) section.append(make('p', 'bazi-overall-p', '无'));
    for (const item of items) section.append(make('p', 'bazi-overall-p', `· ${item}`));
    host.append(section);
  };
  addList('关键事实', data.conclusion.facts.map(userCopy));
  addList('参考方向', data.conclusion.candidates.map(userCopy));
  addList('不确定与争议', data.conclusion.uncertainties.map(userCopy));
  addList('不做的判断', data.conclusion.cannotJudge.map(userCopy));

  const details = document.createElement('details');
  details.className = 'bazi-overall-details';
  const summary = document.createElement('summary');
  summary.textContent = '查看依据与说明';
  details.append(summary);
  const list = document.createElement('ul');
  for (const item of data.evidence) {
    list.append(
      make(
        'li',
        '',
        `${userCopy(item.statement)}${item.limitation ? ` 限制：${userCopy(item.limitation)}` : ''}`,
      ),
    );
  }
  for (const item of data.limitations) list.append(make('li', '', `限制：${userCopy(item)}`));
  details.append(list);
  host.append(details);
  host.append(make('p', 'bazi-overall-p', '以上为结构参考，不是吉凶结论。'));
}

const CONSISTENCY_STATUS_LABEL = {
  ok: '检查通过',
  warnings: '存在警告',
  inconsistent: '存在不一致',
  insufficient: '数据不足，无法充分检查',
};

function renderHistoryConsistency() {
  const section = $('bazi-consistency');
  const badge = $('bazi-consistency-badge');
  const host = $('bazi-consistency-content');
  const menuButton = $('bazi-menu-consistency');
  if (!state.historyMode) {
    section.hidden = true;
    if (menuButton) menuButton.hidden = true;
    if (state.activePanel === 'consistency') state.activePanel = 'core';
    return;
  }
  if (menuButton) menuButton.hidden = false;
  section.hidden = state.activePanel !== 'consistency';
  host.replaceChildren();
  if (state.consistencyStatus === 'loading') {
    badge.textContent = '检查中';
    badge.className = 'bazi-badge muted';
    host.append(make('p', 'bazi-consistency-summary', '正在对这条已保存记录做只读一致性检查…'));
    return;
  }
  if (state.consistencyStatus === 'error') {
    badge.textContent = '检查失败';
    badge.className = 'bazi-badge';
    host.append(make('p', 'bazi-consistency-status', '检查失败，原始历史结果仍然保留。'));
    host.append(
      make('p', 'bazi-consistency-summary', state.consistencyError || '一致性检查服务不可用。'),
    );
    return;
  }
  const consistency = state.consistency?.consistency;
  if (!consistency) {
    badge.textContent = '未检查';
    badge.className = 'bazi-badge muted';
    host.append(make('p', 'bazi-consistency-summary', '没有可展示的一致性检查结果。'));
    return;
  }
  badge.textContent = CONSISTENCY_STATUS_LABEL[consistency.status] || consistency.status;
  badge.className = 'bazi-badge';
  host.append(
    make(
      'p',
      'bazi-consistency-status',
      CONSISTENCY_STATUS_LABEL[consistency.status] || consistency.status,
    ),
  );
  host.append(make('p', 'bazi-consistency-summary', consistency.summary));
  const counts = make('div', 'bazi-consistency-counts');
  counts.append(
    make(
      'span',
      'bazi-consistency-count',
      `问题 ${consistency.issues.filter((item) => item.severity === 'error').length}`,
    ),
  );
  counts.append(
    make(
      'span',
      'bazi-consistency-count',
      `警告 ${consistency.issues.filter((item) => item.severity === 'warning').length}`,
    ),
  );
  counts.append(
    make('span', 'bazi-consistency-count', `检查来源 ${consistency.checkedSources.length}`),
  );
  host.append(counts);
  if (consistency.issues.length) {
    const details = document.createElement('details');
    details.className = 'bazi-consistency-details';
    const summary = document.createElement('summary');
    summary.textContent = '查看诊断问题';
    details.append(summary);
    const list = document.createElement('ul');
    for (const item of consistency.issues) {
      list.append(
        make('li', '', `[${item.severity}] ${item.id} · ${item.source}：${item.message}`),
      );
    }
    details.append(list);
    host.append(details);
  }
}

async function loadHistoryConsistency() {
  if (!state.historyMode || !state.chart) return;
  state.consistencyStatus = 'loading';
  state.consistencyError = null;
  renderHistoryConsistency();
  try {
    const data = await api('/api/bazi/consistency', {
      method: 'POST',
      body: JSON.stringify({ record: state.chart }),
    });
    state.consistency = data;
    state.consistencyStatus = 'done';
  } catch (error) {
    state.consistencyStatus = 'error';
    state.consistencyError = friendlyError(error);
  }
  renderHistoryConsistency();
}

function panelTarget(name) {
  return document.querySelector(`.bazi-analysis-panel[data-bazi-panel="${name}"]`);
}

function setAnalysisMenuOpen(open) {
  state.analysisMenuOpen = open;
  const body = $('bazi-analysis-menu-body');
  const toggle = $('bazi-analysis-toggle');
  if (body) body.hidden = !open;
  if (toggle) {
    toggle.textContent = open ? '收起分析' : '展开分析';
    toggle.setAttribute('aria-expanded', String(open));
  }
}

function selectedPanelLabel(name) {
  if (name === 'core') return '核心结果';
  const button = document.querySelector(`button[data-bazi-panel="${name}"]`);
  return button?.textContent?.trim() || '详细分析';
}

function selectAnalysisPanel(name) {
  const panels = [...document.querySelectorAll('.bazi-analysis-panel')];
  const allowed = new Set(panels.map((node) => node.dataset.baziPanel));
  const next = name !== 'core' && allowed.has(name) ? name : 'core';
  state.activePanel = next;
  setAnalysisMenuOpen(false);
  const current = $('bazi-analysis-current');
  if (current) current.textContent = selectedPanelLabel(next);
  for (const section of panels) {
    section.hidden = next === 'core' || section.dataset.baziPanel !== next;
  }
  for (const button of document.querySelectorAll('[data-bazi-panel-button]')) {
    const active = button.dataset.baziPanelButton === next;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  const menuButton = $('bazi-menu-consistency');
  if (menuButton) menuButton.hidden = !state.historyMode;
  const coreBack = $('bazi-core-back');
  if (coreBack) {
    coreBack.hidden = next === 'core';
    coreBack.classList.toggle('is-active', next === 'core');
  }
  if (next !== 'core') {
    const target = panelTarget(next);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderAnalysisMenu() {
  for (const button of document.querySelectorAll('[data-bazi-panel]')) {
    button.dataset.baziPanelButton = button.dataset.baziPanel;
  }
  const menuButton = $('bazi-menu-consistency');
  if (menuButton) menuButton.hidden = !state.historyMode;
  if (!state.historyMode && state.activePanel === 'consistency') state.activePanel = 'core';
  selectAnalysisPanel(state.activePanel);
}

function renderCoreSummary() {
  const host = $('bazi-core-summary');
  host.replaceChildren();
  const chart = state.chart;
  if (!chart) return;
  const strength = chart.dayMasterStrength;
  const season = chart.seasonalStrength;
  const stats = chart.wuXingStats;
  const dayMaster = chart.dayMaster;
  const month = chart.pillars?.month;
  const line = make('p', 'bazi-core-line');
  line.append(make('strong', '', `${dayMaster?.gan ?? '—'}${dayMaster?.element ?? ''}`));
  line.append(document.createTextNode(' 日主'));
  if (month?.ganZhi) line.append(document.createTextNode(` · 月令 ${month.ganZhi}`));
  if (season?.season) line.append(document.createTextNode(` · ${season.season}`));
  if (strength?.result) line.append(document.createTextNode(` · ${strength.result}`));
  host.append(line);
  const statsLine = make('p', 'bazi-core-note');
  if (stats?.percent) {
    statsLine.textContent = `五行数量：${Object.entries(stats.percent)
      .map(([element, value]) => `${element}${value}%`)
      .join(' · ')}`;
  } else {
    statsLine.textContent = '旧记录未保存五行统计。';
  }
  host.append(statsLine);
  if (strength?.confidence) {
    host.append(
      make(
        'p',
        'bazi-core-note',
        `日主强弱参考：${strength.result ?? '—'}（参考度${confidenceLabel(strength.confidence)}）；不是吉凶结论。`,
      ),
    );
  } else {
    host.append(make('p', 'bazi-core-note', '旧记录未保存日主强弱分析。'));
  }
}

function render() {
  const result = $('bazi-result');
  if (!state.chart) {
    result.hidden = true;
    $('bazi-setup').hidden = false;
    return;
  }
  $('bazi-setup').hidden = true;
  result.hidden = false;
  const favoriteButton = $('bazi-favorite');
  favoriteButton.hidden = false;
  favoriteButton.textContent = isFavorite(state.chart.id, 'bazi') ? '已收藏' : '收藏';
  const input = state.chart.input;
  $('bazi-birth').textContent = `${input.date}${input.time ? ` ${input.time}` : ' · 出生时间未知'}`;
  const badge = $('bazi-time-badge');
  badge.textContent = input.timeKnown ? '时间精确到分钟' : '时间未知 · 无时柱';
  badge.classList.toggle('muted', !input.timeKnown);
  $('bazi-computed-at').textContent = state.chart.computedAt
    ? formatRecordTime(state.chart.computedAt)
    : '';
  if (state.profile) {
    applyProfileToForm(state.profile);
  } else {
    $('bazi-date').value = input.date;
    $('bazi-gender').value = input.gender || 'unspecified';
    $('bazi-country').value = input.country || '';
    $('bazi-birthplace').value = input.birthplace || '';
    $('bazi-timezone').value = input.timezone || 'Asia/Shanghai';
    $('bazi-time-unknown').checked = !input.timeKnown;
    $('bazi-time').disabled = !input.timeKnown;
    $('bazi-time').value = input.time || '';
  }
  $('bazi-question').value = state.question || '';
  renderProfileLine();
  renderPillars();
  renderHiddenStems();
  renderHiddenWuXing();
  renderSeasonalStrength();
  renderDayMasterStrength();
  renderFavorableElements();
  renderPatternAnalysis();
  renderMeta();
  renderOverallInterpretation();
  renderHistoryConsistency();
  renderCoreSummary();
  renderAnalysisMenu();
  renderWuXing();
  renderDaYun();
  renderLiuNian();
  renderLiuYue();
  renderInterpretation();
}

function renderRecent() {
  const records = listBaziRecords();
  const host = $('bazi-recent');
  const list = $('bazi-recent-list');
  host.hidden = records.length === 0;
  list.replaceChildren();
  for (const record of records.slice(0, 8)) {
    const link = make('a', 'bazi-recent-item');
    link.href = `/pages/bazi.html?chart=${encodeURIComponent(record.id)}`;
    link.append(
      make(
        'span',
        '',
        record.pillars?.day
          ? `${record.input?.date || ''} · ${record.pillars.day.ganZhi}`
          : record.input?.date || '八字排盘',
      ),
    );
    link.append(make('time', '', formatRecordTime(record.computedAt || record.updatedAt)));
    list.append(link);
  }
}

function saveCurrent() {
  if (!state.chart) return;
  saveBaziRecord({
    ...state.chart,
    question: state.question,
    ...(state.interpretation ? { interpretation: state.interpretation } : {}),
  });
  setCurrentBaziId(state.chart.id);
  renderRecent();
}

async function chart() {
  if (state.busy) return;
  clearErrors();
  const date = $('bazi-date').value;
  const unknown = $('bazi-time-unknown').checked;
  const time = $('bazi-time').value;
  if (!date) {
    showError('bazi-error', '请选择公历出生日期。');
    $('bazi-date').focus();
    return;
  }
  if (!unknown && !time) {
    showError('bazi-error', '请填写出生时间，或勾选“不清楚时间”。');
    $('bazi-time').focus();
    return;
  }
  const question = $('bazi-question').value.trim();
  state.busy = true;
  $('bazi-chart').disabled = true;
  $('bazi-chart').textContent = '排盘中…';
  try {
    const chart = await api('/api/bazi/chart', {
      method: 'POST',
      body: JSON.stringify({
        date,
        time: unknown ? null : time,
        timeKnown: !unknown,
        timezone: $('bazi-timezone').value,
        gender: $('bazi-gender').value,
      }),
    });
    state.chart = chart;
    state.historyMode = false;
    state.activePanel = 'core';
    state.consistencyStatus = 'idle';
    state.consistency = null;
    state.consistencyError = null;
    state.interpretation = null;
    state.liuNianYear = null;
    state.liuYueYear = null;
    state.liuYueMonth = null;
    state.question = question;
    window.history.replaceState({}, '', `/pages/bazi.html?chart=${encodeURIComponent(chart.id)}`);
    saveCurrent();
    render();
    $('bazi-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    showError('bazi-error', friendlyError(error));
  } finally {
    state.busy = false;
    $('bazi-chart').disabled = false;
    $('bazi-chart').textContent = '排四柱';
    renderInterpretation();
  }
}

async function interpret() {
  if (state.busy || !state.chart) return;
  hideError('bazi-ai-error');
  if (!state.interpretationAvailable) {
    showError('bazi-ai-error', '解读暂不可用，排盘仍然保留。');
    return;
  }
  state.busy = true;
  $('bazi-interpret').disabled = true;
  setAiStatus('正在解读…');
  try {
    const interpretation = await api('/api/bazi/interpret', {
      method: 'POST',
      body: JSON.stringify({ chartId: state.chart.id, question: state.question || undefined }),
    });
    state.interpretation = interpretation;
    saveCurrent();
    renderInterpretation();
  } catch (error) {
    setAiStatus('解读失败', true);
    showError('bazi-ai-error', friendlyError(error));
  } finally {
    state.busy = false;
    $('bazi-interpret').disabled = false;
  }
}

function clearErrors() {
  hideError('bazi-error');
  hideError('bazi-ai-error');
}

async function loadHealth() {
  try {
    const response = await fetch('/api/health', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const health = await response.json();
    state.interpretationAvailable = health?.bazi?.interpretationAvailable === true;
  } catch {
    state.interpretationAvailable = false;
  }
  renderInterpretation();
}

function showBaziSetup() {
  state.chart = null;
  state.historyMode = false;
  state.activePanel = 'core';
  state.consistencyStatus = 'idle';
  state.consistency = null;
  state.consistencyError = null;
  state.interpretation = null;
  $('bazi-result').hidden = true;
  $('bazi-setup').hidden = false;
  window.history.replaceState({}, '', '/pages/bazi.html?baziNew=1');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function restore() {
  const params = new URLSearchParams(window.location.search);
  if (params.has('baziNew')) return false;
  const requested = params.get('chart');
  const id = requested || getCurrentBaziId();
  if (!id) return false;
  const record = getBaziRecord(id);
  if (!record) {
    if (requested) showError('bazi-error', '这条八字记录不存在或已被清理。');
    return false;
  }
  const readGuard = checkBaziRecordForRead(record);
  if (!readGuard.safe) {
    showError('bazi-error', readGuard.reason);
    return false;
  }
  state.chart = record;
  state.historyMode = true;
  state.activePanel = 'core';
  state.interpretation = record.interpretation || null;
  state.question = record.question || '';
  setCurrentBaziId(record.id);
  return true;
}

$('bazi-time-unknown').addEventListener('change', () => {
  const unknown = $('bazi-time-unknown').checked;
  $('bazi-time').disabled = unknown;
  if (unknown) $('bazi-time').value = '';
});
$('bazi-chart').addEventListener('click', chart);
$('bazi-interpret').addEventListener('click', interpret);
for (const button of document.querySelectorAll('[data-bazi-panel]')) {
  button.addEventListener('click', () => selectAnalysisPanel(button.dataset.baziPanel));
}
$('bazi-core-back')?.addEventListener('click', () => selectAnalysisPanel('core'));
$('bazi-analysis-toggle')?.addEventListener('click', () =>
  setAnalysisMenuOpen(!state.analysisMenuOpen),
);
$('bazi-save-profile').addEventListener('click', saveProfileFromForm);
$('bazi-new').addEventListener('click', showBaziSetup);
$('bazi-favorite').addEventListener('click', () => {
  if (!state.chart) return;
  const chart = state.chart;
  const title = `${chart.input.date} ${chart.pillars.year.ganZhi} ${chart.pillars.month.ganZhi} ${chart.pillars.day.ganZhi}${chart.pillars.hour ? ` ${chart.pillars.hour.ganZhi}` : ''}`;
  toggleFavorite(chart, 'bazi', { title });
  $('bazi-favorite').textContent = isFavorite(chart.id, 'bazi') ? '已收藏' : '收藏';
});
$('bazi-liunian-year').addEventListener('change', () => {
  state.liuNianYear = Number($('bazi-liunian-year').value);
  renderLiuNian();
});
$('bazi-liuyue-year').addEventListener('change', () => {
  state.liuYueYear = Number($('bazi-liuyue-year').value);
  state.liuYueMonth = null;
  renderLiuYue();
});
$('bazi-liuyue-month').addEventListener('change', () => {
  state.liuYueMonth = Number($('bazi-liuyue-month').value);
  renderLiuYue();
});

const loadedProfile = loadProfile();
state.profile = loadedProfile.profile;
if (loadedProfile.error) {
  $('bazi-profile-status').textContent = loadedProfile.error;
  $('bazi-profile-status').hidden = false;
}
if (restore()) {
  render();
  void loadHistoryConsistency();
} else if (state.profile) {
  applyProfileToForm(state.profile);
}
renderRecent();
void loadHealth();
