import { mountTabbar } from '../core/tabbar.js';
import {
  listCastHistory,
  clearCastHistory,
  formatRecordTime,
  getCastHistory,
  isFavorite,
  toggleFavorite,
} from '../core/storage.js';
import { escapeHtml } from '../core/escape.js';

mountTabbar('me');

const list = document.getElementById('history-list');
const params = new URLSearchParams(window.location.search);
const recordId = params.get('record');

function card(record) {
  const node = document.createElement('article');
  node.className = 'history-card';
  node.innerHTML = `
    <div class="history-top">
      <span class="history-question">${escapeHtml(record.question || '未命名问题')}</span>
      <span class="history-time">${formatRecordTime(record.createdAt)}</span>
    </div>
    <p class="history-meta">${escapeHtml(record.primaryName || '')}${escapeHtml(record.relatingName && record.relatingName !== record.primaryName ? ` → ${record.relatingName}` : '')}</p>
    <p class="history-values">${escapeHtml((record.values || []).join(' · '))}</p>
    <div class="history-actions">
      <a href="/pages/history.html?record=${encodeURIComponent(record.id)}">查看记录 →</a>
      <a href="/pages/iching.html">再测一次 →</a>
    </div>
  `;
  return node;
}

function renderList() {
  const records = listCastHistory();
  if (!records.length) {
    list.innerHTML = '<p class="empty-state">还没有测算记录。去起一卦吧。</p>';
    return;
  }
  list.replaceChildren();
  for (const record of records) list.append(card(record));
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

function renderAI(record) {
  const ai = record.ai;
  const wrap = document.createElement('section');
  wrap.className = 'detail-section';
  const heading = document.createElement('h3');
  heading.textContent = '保存的解读';
  wrap.append(heading);
  if (!ai || !ai.interpretation) {
    const empty = document.createElement('p');
    empty.className = 'detail-muted';
    empty.textContent = '这次记录没有保存解读；卦象、问题与六爻已保存。';
    wrap.append(empty);
    return wrap;
  }
  const meta = document.createElement('p');
  meta.className = 'detail-meta';
  meta.textContent = '本次解读已随记录保存。';
  wrap.append(meta);
  for (const [title, value] of [
    ['白话解释', ai.interpretation.plainExplanation],
    ['结合问题的分析', ai.interpretation.questionAnalysis],
    ['行动建议', ai.interpretation.advice],
  ]) {
    const item = document.createElement('div');
    item.className = 'detail-block';
    const label = document.createElement('h4');
    label.textContent = title;
    const body = document.createElement('p');
    body.textContent = value || '—';
    item.append(label, body);
    wrap.append(item);
  }
  const limitations = Array.isArray(ai.interpretation.limitations)
    ? ai.interpretation.limitations
    : [];
  if (limitations.length) {
    const item = document.createElement('div');
    item.className = 'detail-block';
    const label = document.createElement('h4');
    label.textContent = '限制说明';
    const ul = document.createElement('ul');
    for (const limitation of limitations) {
      const li = document.createElement('li');
      li.textContent = readableVerification(limitation);
      ul.append(li);
    }
    item.append(label, ul);
    wrap.append(item);
  }
  if (ai.disclaimer) {
    const disclaimer = document.createElement('p');
    disclaimer.className = 'detail-muted';
    disclaimer.textContent = String(ai.disclaimer).replace(/本地\s*AI\s*模型|本地模型/g, 'AI');
    wrap.append(disclaimer);
  }
  return wrap;
}

function renderCitations(record) {
  const citations = Array.isArray(record.ai?.classicalTexts) ? record.ai.classicalTexts : [];
  if (!citations.length) return null;
  const wrap = document.createElement('section');
  wrap.className = 'detail-section';
  const heading = document.createElement('h3');
  heading.textContent = '本次引用的经典原文';
  wrap.append(heading);
  for (const citation of citations) {
    const item = document.createElement('div');
    item.className = 'detail-citation';
    const label = document.createElement('span');
    label.textContent = `${citation.hexagramName || ''} · ${citation.contentType || ''}${citation.position ? ` · 第 ${citation.position} 爻` : ''}`;
    const body = document.createElement('p');
    body.textContent = citation.text || '';
    item.append(label, body);
    wrap.append(item);
  }
  return wrap;
}

function renderFollowUps(record) {
  const followUps = Array.isArray(record.followUps) ? record.followUps : [];
  if (!followUps.length) return null;
  const wrap = document.createElement('section');
  wrap.className = 'detail-section';
  const heading = document.createElement('h3');
  heading.textContent = '连续追问';
  wrap.append(heading);
  for (const message of followUps) {
    const item = document.createElement('div');
    item.className = `detail-followup ${message.role === 'user' ? 'user' : 'assistant'}`;
    const label = document.createElement('span');
    label.textContent = message.role === 'user' ? '我' : 'AI';
    const body = document.createElement('p');
    body.textContent = message.content;
    item.append(label, body);
    wrap.append(item);
  }
  return wrap;
}

function renderDetail(record) {
  document.querySelector('.subpage-title').textContent = '测算详情';
  const back = document.querySelector('.back-link');
  if (back) {
    back.href = '/pages/history.html';
    back.textContent = '← 测算历史';
  }
  document.getElementById('clear-history').hidden = true;

  const head = document.createElement('div');
  head.className = 'detail-head';
  const question = document.createElement('h2');
  question.textContent = record.question || '未命名问题';
  const time = document.createElement('p');
  time.className = 'detail-muted';
  time.textContent = `${formatRecordTime(record.createdAt)} · ${record.primaryName || ''}${record.relatingName && record.relatingName !== record.primaryName ? ` → ${record.relatingName}` : ''}`;
  head.append(question, time);

  const cast = document.createElement('section');
  cast.className = 'detail-section';
  const castTitle = document.createElement('h3');
  castTitle.textContent = '本次卦象';
  const values = document.createElement('p');
  values.textContent = `六爻：${(record.values || []).join(' · ')}`;
  const changing = document.createElement('p');
  changing.textContent = `变爻：${(record.changingLines || []).join('、') || '无'}`;
  cast.append(castTitle, values, changing);

  list.replaceChildren(head, cast, renderAI(record));
  const citations = renderCitations(record);
  if (citations) list.append(citations);
  const followUps = renderFollowUps(record);
  if (followUps) list.append(followUps);

  const actions = document.createElement('div');
  actions.className = 'detail-actions';
  actions.innerHTML = `
    <button class="button" type="button" data-detail-favorite></button>
    <a class="button" href="/pages/history.html">返回历史</a>
    <a class="button primary" href="/pages/iching.html">再测一次</a>
  `;
  const favoriteButton = actions.querySelector('[data-detail-favorite]');
  const syncFavorite = () => {
    favoriteButton.textContent = isFavorite(record.id) ? '已收藏' : '收藏';
  };
  syncFavorite();
  favoriteButton.addEventListener('click', () => {
    const current = getCastHistory(record.id);
    if (current) toggleFavorite(current);
    syncFavorite();
  });
  list.append(actions);
}

function render() {
  if (recordId) {
    const record = getCastHistory(recordId);
    if (!record) {
      list.innerHTML = '<p class="empty-state">这条记录不存在或已被清理。</p>';
      return;
    }
    renderDetail(record);
    return;
  }
  renderList();
}

document.getElementById('clear-history').addEventListener('click', () => {
  clearCastHistory();
  renderList();
});

render();
