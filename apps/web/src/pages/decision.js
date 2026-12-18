import { mountTabbar } from '../core/tabbar.js';
import { isFavorite, saveDecisionRecord, toggleFavorite } from '../core/storage.js';

mountTabbar('decision');

const form = document.getElementById('decision-form');
const problemInput = document.getElementById('decision-problem');
const contextInput = document.getElementById('decision-context');
const optionsInput = document.getElementById('decision-options-input');
const hint = document.getElementById('decision-hint');
const startButton = document.getElementById('decision-start');
const methodChips = [...document.querySelectorAll('.method-chip')];
const methodDesc = document.getElementById('method-desc');
const castToggle = document.getElementById('cast-toggle');
const addIChing = document.getElementById('add-iching');
const clarification = document.getElementById('clarification');
const clarificationQuestion = document.getElementById('clarification-question');
const clarificationAnswer = document.getElementById('clarification-answer');
const clarificationHint = document.getElementById('clarification-hint');
const sessionConflict = document.getElementById('session-conflict');
const conflictTitle = document.getElementById('session-conflict-title');
const conflictDetail = document.getElementById('session-conflict-detail');
const conflictResume = document.getElementById('conflict-resume');
const resultHost = document.getElementById('decision-result');
const ichingSection = document.getElementById('iching-section');

const METHOD_DESC = {
  auto: '根据问题自动选择比较、风险或行动验证。',
  compare: '列出多个方向的收益、代价、风险和未知项。',
  dilemma: '比较两边的最好和最坏结果，寻找可承受的代价。',
  scenario: '推演乐观、基准、悲观情景，不编造概率。',
  self: '看清你真正想要什么、不能失去什么。',
  action: '先找低成本验证动作，而不是空想。',
  iching: '用起卦和经典资料做传统文化反思。',
};

const METHOD_LABEL = {
  compare: '多方案比较',
  dilemma: '两难抉择',
  scenario: '情景推演',
  self: '自我探索',
  action: '行动验证',
  iching: '易经解读',
};

const TYPE_LABEL = {
  career: '工作与职业',
  business: '事业与商业',
  relationship: '关系与沟通',
  finance: '财富相关',
  location: '居住与生活',
  learning: '学习与成长',
  purchase: '消费与购买',
  health: '健康与生活安排',
  other: '开放式问题',
};

let state = {
  method: 'auto',
  useIChing: false,
  result: null,
  pending: null,
  savedId: null,
  choice: null,
  sessionId: '',
  revision: 0,
  busy: false,
  conflict: null,
};

function showHint(node, text) {
  node.textContent = text;
  node.hidden = false;
}

function hideHint(node) {
  node.hidden = true;
  node.textContent = '';
}

function currentPayload(extra = {}) {
  const problem = problemInput.value.trim();
  return {
    problem,
    ...(contextInput.value.trim() ? { context: contextInput.value.trim() } : {}),
    ...(() => {
      const options = optionsInput.value
        .split(/[、,，;；\n]/)
        .map((item) => item.trim())
        .filter(Boolean);
      return options.length ? { options } : {};
    })(),
    method: state.method,
    useIChing: state.method === 'iching' || state.useIChing,
    ...extra,
  };
}

async function analyze(payload) {
  state.busy = true;
  startButton.disabled = true;
  startButton.textContent = '分析中…';
  document.getElementById('continue-clarification').disabled = true;
  document.getElementById('skip-clarification').disabled = true;
  hideHint(hint);
  try {
    const response = await fetch('/api/decision/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(body?.error?.message || `HTTP ${response.status}`);
      error.code = body?.error?.code || 'REQUEST_FAILED';
      error.status = response.status;
      error.details = body?.error?.details || null;
      throw error;
    }
    return body.data;
  } finally {
    state.busy = false;
    startButton.disabled = false;
    startButton.textContent = '开始分析';
    document.getElementById('continue-clarification').disabled = false;
    document.getElementById('skip-clarification').disabled = false;
  }
}

function setMethod(method) {
  state.method = method;
  for (const chip of methodChips) {
    chip.classList.toggle('active', chip.dataset.method === method);
  }
  methodDesc.textContent = METHOD_DESC[method] || METHOD_DESC.auto;
  const isIChing = method === 'iching';
  const isCombined = state.useIChing && !isIChing;
  if (isIChing) {
    state.useIChing = false;
    addIChing.checked = false;
  }
  castToggle.classList.toggle('is-disabled', isIChing);
  addIChing.disabled = isIChing;
  addIChing.checked = isIChing ? false : addIChing.checked;
  castToggle.hidden = isIChing;
  if (isCombined) addIChing.checked = true;
}

for (const chip of methodChips) {
  chip.addEventListener('click', () => setMethod(chip.dataset.method || 'auto'));
}

addIChing.addEventListener('change', () => {
  state.useIChing = addIChing.checked;
});

function appendText(parent, tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}

function renderOption(option) {
  const card = document.createElement('article');
  card.className = 'option-card';
  appendText(card, 'h3', '', option.label || '未命名方向');
  appendText(card, 'p', 'option-summary', option.summary || '');

  const dl = document.createElement('dl');
  const rows = [
    ['收益', option.gains],
    ['代价', option.costs],
    ['风险', option.risks],
    ['待确认', option.unknowns],
  ];
  for (const [label, values] of rows) {
    appendText(dl, 'dt', '', label);
    appendText(dl, 'dd', '', (values || []).join('；') || '未知');
  }
  card.append(dl);
  appendText(
    card,
    'p',
    'option-meta',
    `适配：${option.fit || '未知'} · 可逆性：${option.reversibility || '未知'}`,
  );
  return card;
}

function renderIChing(iching) {
  if (!iching) {
    ichingSection.hidden = true;
    return;
  }
  ichingSection.hidden = false;
  document.getElementById('iching-primary').textContent =
    `${iching.primary.name} #${iching.primary.id}`;
  document.getElementById('iching-relating').textContent =
    `${iching.relating.name} #${iching.relating.id}`;
  document.getElementById('iching-changing').textContent = iching.changingLines.length
    ? `${iching.changingLines.length} 条（${iching.changingLines.join('、')}）`
    : '无';
  document.getElementById('iching-trigram').textContent = iching.trigramNote || '';
  document.getElementById('iching-reflection').textContent = iching.reflection || '';

  const texts = document.getElementById('iching-texts');
  texts.replaceChildren();
  const summary = document.createElement('summary');
  summary.textContent = `查看卦辞 / 爻辞（${iching.citations.length}）`;
  texts.append(summary);
  for (const citation of iching.citations) {
    const wrap = document.createElement('div');
    wrap.className = 'citation';
    const label = `${citation.hexagramName} · ${citation.contentType}${
      citation.position ? ` · 第${citation.position}爻` : ''
    }`;
    appendText(wrap, 'div', 'citation-label', label);
    appendText(wrap, 'div', 'citation-text', citation.text);
    const sources = (citation.sources || []).map((source) => source.label).filter(Boolean);
    if (sources.length) appendText(wrap, 'div', 'citation-source', `来源：${sources.join('、')}`);
    texts.append(wrap);
  }
}

function appendMethodList(host, title, items) {
  if (!items || !items.length) return;
  appendText(host, 'h3', 'method-subtitle', title);
  const list = document.createElement('ul');
  list.className = 'plain-list';
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item;
    list.append(li);
  }
  host.append(list);
}

function renderMethodSections(data) {
  const dilemmaSection = document.getElementById('dilemma-section');
  const scenarioSection = document.getElementById('scenario-section');
  const selfSection = document.getElementById('self-section');
  const validationSection = document.getElementById('validation-section');
  dilemmaSection.hidden = true;
  scenarioSection.hidden = true;
  selfSection.hidden = true;
  validationSection.hidden = true;

  if (data.analysis?.dilemma) {
    dilemmaSection.hidden = false;
    const host = document.getElementById('dilemma-options');
    host.replaceChildren();
    for (const item of data.analysis.dilemma.options) {
      const card = document.createElement('article');
      card.className = 'option-card';
      appendText(card, 'h3', '', item.label);
      const dl = document.createElement('dl');
      const rows = [
        ['最好', item.bestCase],
        ['最坏', item.worstCase],
        ['机会成本', item.opportunityCost],
        ['放弃', item.givingUp],
        ['可接受', item.acceptableIf],
      ];
      for (const [label, value] of rows) {
        appendText(dl, 'dt', '', label);
        appendText(dl, 'dd', '', value);
      }
      card.append(dl);
      host.append(card);
    }
    const extra = document.getElementById('dilemma-extra');
    extra.replaceChildren();
    appendMethodList(extra, '第三条路径', data.analysis.dilemma.thirdPaths);
    appendMethodList(extra, '不可妥协', data.analysis.dilemma.nonNegotiables);
  }

  if (data.analysis?.scenarios) {
    scenarioSection.hidden = false;
    const host = document.getElementById('scenario-options');
    host.replaceChildren();
    for (const item of data.analysis.scenarios.options) {
      const card = document.createElement('article');
      card.className = 'option-card';
      appendText(card, 'h3', '', item.label);
      const dl = document.createElement('dl');
      const rows = [
        ['乐观', item.optimistic],
        ['基准', item.base],
        ['悲观', item.pessimistic],
        ['继续', item.continueIf],
        ['暂停', item.pauseIf],
        ['退出', item.exitIf],
      ];
      for (const [label, value] of rows) {
        appendText(dl, 'dt', '', label);
        appendText(dl, 'dd', '', value);
      }
      card.append(dl);
      appendMethodList(card, '关键假设', item.assumptions);
      appendMethodList(card, '风险触发', item.triggers);
      appendMethodList(card, '可观察信号', item.signals);
      host.append(card);
    }
    if (data.analysis.scenarios.sharedAssumptions.length) {
      appendMethodList(host, '共同假设', data.analysis.scenarios.sharedAssumptions);
    }
  }

  if (data.analysis?.selfExploration) {
    selfSection.hidden = false;
    const host = document.getElementById('self-content');
    host.replaceChildren();
    appendMethodList(host, '你已说出的目标', data.analysis.selfExploration.statedGoals);
    appendMethodList(host, '顾虑', data.analysis.selfExploration.concerns);
    appendMethodList(host, '价值冲突', data.analysis.selfExploration.valueConflicts);
    appendMethodList(host, '底线', data.analysis.selfExploration.boundaries);
    appendMethodList(host, '继续问自己', data.analysis.selfExploration.questions);
  }

  if (data.analysis?.validationPlan) {
    validationSection.hidden = false;
    const host = document.getElementById('validation-content');
    host.replaceChildren();
    for (const item of data.analysis.validationPlan.items) {
      const card = document.createElement('div');
      card.className = 'option-card';
      appendText(card, 'h3', '', item.assumption);
      appendText(card, 'p', 'option-summary', item.action);
      const dl = document.createElement('dl');
      appendText(dl, 'dt', '', '观察');
      appendText(dl, 'dd', '', item.signal);
      appendText(dl, 'dt', '', '判断');
      appendText(dl, 'dd', '', item.decisionRule);
      appendText(dl, 'dt', '', '成本');
      appendText(dl, 'dd', '', item.cost);
      card.append(dl);
      host.append(card);
    }
  }
}

function syncFavoriteButton() {
  const button = document.getElementById('favorite-analysis');
  if (!button) return;
  button.disabled = !state.savedId;
  button.textContent = !state.savedId
    ? '保存后可收藏'
    : isFavorite(state.savedId, 'decision')
      ? '已收藏'
      : '收藏分析';
}

function renderResult(data) {
  state.result = data;
  state.savedId = null;
  state.choice = null;
  syncFavoriteButton();
  form.hidden = true;
  clarification.hidden = true;
  resultHost.hidden = false;
  document.getElementById('decision-saved').hidden = true;

  document.getElementById('result-type').textContent =
    TYPE_LABEL[data.understanding.decisionType] || '分析结果';
  const onlyIChing = data.methods.length === 1 && data.methods[0] === 'iching';
  const source = onlyIChing ? '易经参考' : data.meta.source === 'ai' ? '分析参考' : '基础分析';
  const methods = data.methods.map((method) => METHOD_LABEL[method] || method).join(' + ');
  document.getElementById('result-source').textContent = onlyIChing ? '易经' : '参考';
  document.getElementById('result-summary').textContent =
    data.analysis?.summary || '本次信息不足，先不下结论。';
  document.getElementById('result-method').textContent = `${source} · ${methods}`;
  const facts = document.getElementById('result-facts');
  facts.replaceChildren();
  for (const fact of data.analysis?.facts || []) {
    const li = document.createElement('li');
    li.textContent = fact;
    facts.append(li);
  }
  const inferences = document.getElementById('result-inferences');
  inferences.replaceChildren();
  for (const inference of data.analysis?.basis?.inferences || data.analysis?.inferences || []) {
    const li = document.createElement('li');
    li.textContent = inference;
    inferences.append(li);
  }
  const verified = document.getElementById('result-verified');
  verified.replaceChildren();
  for (const item of data.analysis?.basis?.verified || []) {
    const li = document.createElement('li');
    li.textContent = item;
    verified.append(li);
  }
  const assumptions = document.getElementById('result-assumptions');
  assumptions.replaceChildren();
  const assumptionItems =
    data.analysis?.basis?.assumptions ||
    data.analysis?.basis?.unknowns ||
    (data.analysis?.keyUnknowns || []).map((item) => item.text);
  for (const assumption of assumptionItems || []) {
    const li = document.createElement('li');
    li.textContent = assumption;
    assumptions.append(li);
  }
  const unverified = document.getElementById('result-unverified');
  unverified.replaceChildren();
  const unverifiedItems = data.analysis?.basis?.unverifiedClaims || [];
  if (!unverifiedItems.length) {
    const li = document.createElement('li');
    li.textContent = '本次没有需要单独标出的数字或外部事实。';
    unverified.append(li);
  } else {
    for (const item of unverifiedItems) {
      const li = document.createElement('li');
      li.textContent = item;
      unverified.append(li);
    }
  }
  document.getElementById('result-notes').textContent = (data.meta.notes || []).join('；');

  const optionsHost = document.getElementById('result-options');
  optionsHost.replaceChildren();
  for (const option of data.analysis?.options || []) optionsHost.append(renderOption(option));
  renderMethodSections(data);

  const unknowns = document.getElementById('result-unknowns');
  unknowns.replaceChildren();
  for (const item of data.analysis?.keyUnknowns || []) {
    const li = document.createElement('li');
    const label = item.kind === 'user_fact' ? '待确认' : item.kind === 'external' ? '外部' : '假设';
    li.textContent = `[${label}] ${item.text}`;
    unknowns.append(li);
  }

  document.getElementById('result-recommendation').textContent =
    data.analysis?.recommendation || '';
  const actions = document.getElementById('result-actions');
  actions.replaceChildren();
  for (const action of data.analysis?.actions || []) {
    const card = document.createElement('div');
    card.className = 'action-card';
    appendText(card, 'strong', '', action.title);
    appendText(card, 'p', '', action.detail);
    if (action.verify) appendText(card, 'small', '', `验证：${action.verify}`);
    actions.append(card);
  }

  renderIChing(data.iching);

  const questions = document.getElementById('result-questions');
  questions.replaceChildren();
  for (const question of data.analysis?.reviewQuestions || []) {
    const li = document.createElement('li');
    li.textContent = question;
    questions.append(li);
  }

  const choices = document.getElementById('choice-buttons');
  choices.replaceChildren();
  for (const option of data.understanding.options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choice-button';
    button.textContent = option.label;
    button.addEventListener('click', () => chooseOption(option.label));
    choices.append(button);
  }

  resultHost.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildRecord(extra = {}) {
  const data = state.result;
  if (!data) return null;
  const now = new Date().toISOString();
  const reviewAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: state.savedId || `decision-${Date.now()}`,
    createdAt: now,
    reviewAt,
    problem: data.understanding.problem,
    context: data.understanding.context,
    decisionType: data.understanding.decisionType,
    methods: data.methods,
    options: data.understanding.options,
    summary: data.analysis?.summary || '',
    recommendation: data.analysis?.recommendation || '',
    actions: data.analysis?.actions || [],
    keyUnknowns: data.analysis?.keyUnknowns || [],
    iching: data.iching || null,
    source: data.meta.source,
    choice: state.choice,
    ...extra,
  };
}

function saveCurrent(extra = {}) {
  const record = buildRecord(extra);
  if (!record) return;
  state.savedId = saveDecisionRecord(record);
  syncFavoriteButton();
  const saved = document.getElementById('decision-saved');
  saved.hidden = false;
  saved.textContent = '已保存到决策记录。你可以在「我的 → 决策记录」里回看和复盘。';
}

function chooseOption(label) {
  state.choice = label;
  for (const button of document.querySelectorAll('.choice-button')) {
    button.classList.toggle('is-chosen', button.textContent === label);
  }
  saveCurrent({ choice: label, chosenAt: new Date().toISOString() });
}

document.getElementById('save-analysis').addEventListener('click', () => saveCurrent());

document.getElementById('favorite-analysis').addEventListener('click', () => {
  if (!state.savedId) return;
  const record = buildRecord();
  if (!record) return;
  toggleFavorite(record, 'decision', { title: record.problem || '决策分析' });
  syncFavoriteButton();
});

document.getElementById('reset-analysis').addEventListener('click', () => {
  resultHost.hidden = true;
  form.hidden = false;
  clarification.hidden = true;
  state.result = null;
  state.savedId = null;
  state.choice = null;
  state.sessionId = '';
  state.revision = 0;
  state.conflict = null;
  sessionConflict.hidden = true;
  syncFavoriteButton();
  problemInput.focus();
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

function handleSessionError(error) {
  if (error?.code === 'SESSION_REVISION_CONFLICT') {
    const current = error.details;
    state.conflict = current;
    conflictTitle.textContent = '分析已更新';
    conflictDetail.textContent = '这次分析已经更新。你刚才填写的内容还保留着，可以继续。';
    conflictResume.hidden = false;
    sessionConflict.hidden = false;
    sessionConflict.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  }
  if (error?.code === 'SESSION_EXPIRED') {
    state.conflict = null;
    conflictTitle.textContent = '分析已过期';
    conflictDetail.textContent = '这次分析已经过期，请重新开始。之前的输入仍保留在页面上。';
    conflictResume.hidden = true;
    sessionConflict.hidden = false;
    sessionConflict.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  }
  if (error?.code === 'SESSION_REVISION_REQUIRED') {
    state.conflict = null;
    conflictTitle.textContent = '分析无法继续';
    conflictDetail.textContent = '本次分析无法继续，请重新开始。';
    conflictResume.hidden = true;
    sessionConflict.hidden = false;
    sessionConflict.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  }
  return false;
}

function restoreSession(snapshot) {
  if (!snapshot) return;
  state.sessionId = snapshot.sessionId;
  state.revision = snapshot.revision;
  state.pending = {
    problem: snapshot.problem,
    context: snapshot.context,
    options: snapshot.options,
    method: snapshot.method,
    useIChing: snapshot.useIChing,
  };
  problemInput.value = snapshot.problem || problemInput.value;
  if (snapshot.context) contextInput.value = snapshot.context;
  if (snapshot.options?.length) optionsInput.value = snapshot.options.join('、');
  const pendingQuestion = [...(snapshot.askedQuestions || [])]
    .reverse()
    .find((question) => !(snapshot.answers || []).some((answer) => answer.question === question));
  sessionConflict.hidden = true;
  if (pendingQuestion) {
    clarificationQuestion.textContent = pendingQuestion;
    clarification.hidden = false;
    clarification.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else {
    clarification.hidden = true;
    showHint(clarificationHint, '已恢复到最新分析；当前没有待回答问题，请重新提交。');
  }
}

function handleData(data) {
  state.sessionId = data.sessionId || state.sessionId;
  state.revision = data.revision || state.revision;
  if (data.status === 'needs_clarification') {
    state.result = data;
    clarificationQuestion.textContent = data.clarifications[0]?.question || '';
    clarificationAnswer.value = '';
    hideHint(clarificationHint);
    clarification.hidden = false;
    clarification.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  renderResult(data);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  hideHint(hint);
  if (!problemInput.value.trim()) {
    showHint(hint, '先写下你正在纠结的事。');
    problemInput.focus();
    return;
  }
  state.sessionId = '';
  state.revision = 0;
  const payload = currentPayload();
  state.pending = payload;
  try {
    handleData(await analyze(payload));
  } catch (error) {
    if (!handleSessionError(error)) {
      showHint(hint, error.message || '分析失败，请稍后再试。');
    }
  }
});

document.getElementById('continue-clarification').addEventListener('click', async () => {
  const answer = clarificationAnswer.value.trim();
  if (!answer) {
    showHint(clarificationHint, '写一句就行，或者点左边先按现有信息分析。');
    return;
  }
  const question = clarificationQuestion.textContent || '';
  hideHint(clarificationHint);
  try {
    const data = await analyze({
      ...state.pending,
      sessionId: state.sessionId,
      revision: state.revision,
      clarifications: [{ question, answer }],
    });
    handleData(data);
  } catch (error) {
    if (!handleSessionError(error)) {
      showHint(clarificationHint, error.message || '分析失败，请稍后再试。');
    }
  }
});

document.getElementById('skip-clarification').addEventListener('click', async () => {
  hideHint(clarificationHint);
  try {
    const data = await analyze({
      ...state.pending,
      sessionId: state.sessionId,
      revision: state.revision,
      skipClarification: true,
    });
    handleData(data);
  } catch (error) {
    if (!handleSessionError(error)) {
      showHint(clarificationHint, error.message || '分析失败，请稍后再试。');
    }
  }
});

conflictResume.addEventListener('click', () => restoreSession(state.conflict));
document.getElementById('conflict-restart').addEventListener('click', () => {
  state.sessionId = '';
  state.revision = 0;
  state.conflict = null;
  sessionConflict.hidden = true;
  clarification.hidden = true;
  form.hidden = false;
  resultHost.hidden = true;
  clarificationAnswer.value = '';
  hideHint(clarificationHint);
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

state.useIChing = false;
setMethod('auto');
