import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';
import {
  FAVORITE_TYPE_LABELS,
  formatRecordTime,
  getBaziRecord,
  getCastHistory,
  getDecisionRecord,
  getTarotRecord,
  listFavorites,
  toggleFavorite,
} from '../core/storage.js';
import { escapeHtml } from '../core/escape.js';

mountTabbar('me');
mountSubpageBar({ title: '收藏', backHref: '/pages/me.html' });

const filtersHost = document.getElementById('favorites-filters');
const host = document.getElementById('favorites-list');
let activeFilter = 'all';

const FILTERS = [
  ['all', '全部'],
  ['iching', '易经'],
  ['bazi', '八字'],
  ['tarot', '塔罗'],
  ['decision', '决策'],
];

function originalRecord(type, id) {
  if (type === 'iching') return getCastHistory(id);
  if (type === 'bazi') return getBaziRecord(id);
  if (type === 'tarot') return getTarotRecord(id);
  if (type === 'decision') return getDecisionRecord(id);
  return null;
}

function originalHref(type, id) {
  if (type === 'iching') return `/pages/history.html?record=${encodeURIComponent(id)}`;
  if (type === 'bazi') return `/pages/bazi.html?chart=${encodeURIComponent(id)}`;
  if (type === 'tarot') return `/pages/tarot.html?draw=${encodeURIComponent(id)}`;
  if (type === 'decision') return `/pages/decision-history.html?record=${encodeURIComponent(id)}`;
  return null;
}

function cardDetails(favorite) {
  const data = favorite.data || {};
  if (favorite.type === 'iching') {
    return {
      name: data.primaryName || '',
      values: (data.values || []).join(' · '),
    };
  }
  if (favorite.type === 'bazi') {
    const pillars = data.pillars || {};
    return {
      name: [pillars.year?.ganZhi, pillars.month?.ganZhi, pillars.day?.ganZhi, pillars.hour?.ganZhi]
        .filter(Boolean)
        .join(' / '),
      values: data.input?.date || '',
    };
  }
  if (favorite.type === 'tarot') {
    return {
      name: (data.cards || [])
        .map((item) => item.card?.name)
        .filter(Boolean)
        .join(' / '),
      values: data.question || '',
    };
  }
  if (favorite.type === 'decision') {
    return {
      name: data.problem || data.question || favorite.title || '',
      values: data.analysis?.summary || '',
    };
  }
  return { name: favorite.title || '', values: '' };
}

function renderFilters() {
  filtersHost.replaceChildren();
  for (const [key, label] of FILTERS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `favorites-filter${activeFilter === key ? ' is-active' : ''}`;
    button.dataset.filter = key;
    button.textContent = label;
    button.setAttribute('aria-pressed', String(activeFilter === key));
    button.addEventListener('click', () => {
      activeFilter = key;
      render();
    });
    filtersHost.append(button);
  }
}

function renderCard(favorite) {
  const type = favorite.type;
  const label = FAVORITE_TYPE_LABELS[type] || '收藏';
  const details = cardDetails(favorite);
  const exists = Boolean(originalRecord(type, favorite.id));
  const href = exists ? originalHref(type, favorite.id) : null;
  const card = document.createElement('article');
  card.className = 'library-card';
  card.innerHTML = `
    <div class="library-top">
      <span class="library-type">${escapeHtml(label)}</span>
      <span class="library-time">${escapeHtml(
        formatRecordTime(favorite.savedAt || favorite.createdAt || ''),
      )}</span>
    </div>
    <p class="library-question">${escapeHtml(favorite.title || details.name || '未命名收藏')}</p>
    ${details.name && details.name !== favorite.title ? `<p class="library-name">${escapeHtml(details.name)}</p>` : ''}
    ${details.values ? `<p class="library-values">${escapeHtml(details.values)}</p>` : ''}
    ${exists ? '' : '<p class="library-missing">原始记录已不存在，仅保留收藏摘要。</p>'}
    <div class="library-actions">
      <button type="button" data-remove>取消收藏</button>
      ${href ? `<a href="${href}">查看原内容 →</a>` : ''}
    </div>
  `;
  card.querySelector('[data-remove]').addEventListener('click', () => {
    toggleFavorite(favorite, type);
    render();
  });
  return card;
}

function render() {
  const all = listFavorites();
  renderFilters();
  host.replaceChildren();
  const visible = all.filter((item) => activeFilter === 'all' || item.type === activeFilter);
  if (!visible.length) {
    const message =
      activeFilter === 'all'
        ? '还没有收藏。'
        : `还没有${FAVORITE_TYPE_LABELS[activeFilter] || ''}收藏。`;
    host.innerHTML = `<p class="empty-state">${message}</p>`;
    return;
  }
  for (const favorite of visible) host.append(renderCard(favorite));
}

render();
