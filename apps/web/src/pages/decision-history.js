import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';
import {
  listDecisionRecords,
  clearDecisionRecords,
  updateDecisionRecord,
  formatRecordTime,
} from '../core/storage.js';
import { escapeHtml } from '../core/escape.js';

mountTabbar('me');
mountSubpageBar({ title: '决策记录', backHref: '/pages/me.html' });

const host = document.getElementById('decision-records');
const requestedRecord = new URLSearchParams(window.location.search).get('record');

const METHOD_LABEL = {
  compare: '多方案比较',
  dilemma: '两难抉择',
  scenario: '情景推演',
  self: '自我探索',
  action: '行动验证',
  iching: '易经解读',
};

function render() {
  const records = listDecisionRecords();
  host.replaceChildren();
  if (!records.length) {
    host.innerHTML = '<p class="empty-state">还没有决策记录。<br>在决策页分析后可以保存。</p>';
    return;
  }
  for (const record of records) {
    const card = document.createElement('article');
    card.className = 'record-card';
    const methods = (record.methods || [])
      .map((method) => METHOD_LABEL[method] || method)
      .join(' + ');
    const reviewDate = record.reviewAt
      ? new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit' }).format(
          new Date(record.reviewAt),
        )
      : '未设置';
    card.innerHTML = `
      <div class="record-head">
        <span class="record-problem">${escapeHtml(record.problem || '未命名决策')}</span>
        <span class="record-time">${formatRecordTime(record.createdAt)}</span>
      </div>
      <p class="record-meta">${escapeHtml(methods || '未记录方法')} · 建议复盘 ${escapeHtml(reviewDate)}</p>
      ${record.choice ? `<p class="record-choice">你的决定：${escapeHtml(record.choice)}</p>` : ''}
      <details>
        <summary>查看分析与复盘</summary>
        <div class="record-body">
          <p class="record-summary">${escapeHtml(record.summary || '')}</p>
          <p class="record-recommendation">${escapeHtml(record.recommendation || '')}</p>
          <div class="record-review">
            <label for="review-${escapeHtml(record.id)}">真实结果 / 复盘</label>
            <textarea id="review-${escapeHtml(record.id)}" placeholder="后来发生了什么？当时的判断哪里对、哪里错？">${escapeHtml(record.reviewNotes || '')}</textarea>
            <button type="button" data-save-review="${escapeHtml(record.id)}">保存复盘</button>
            <p class="saved" data-review-status="${escapeHtml(record.id)}" hidden>已保存复盘。</p>
          </div>
        </div>
      </details>
    `;
    host.append(card);
    if (record.id === requestedRecord) {
      const details = card.querySelector('details');
      if (details) details.open = true;
      card.scrollIntoView({ block: 'start' });
    }
    card.querySelector('[data-save-review]').addEventListener('click', () => {
      const textarea = card.querySelector(`#review-${CSS.escape(record.id)}`);
      const status = card.querySelector(`[data-review-status="${CSS.escape(record.id)}"]`);
      updateDecisionRecord(record.id, {
        reviewNotes: textarea.value.trim(),
        reviewedAt: new Date().toISOString(),
      });
      status.hidden = false;
    });
  }
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'record-clear';
  clear.textContent = '清空决策记录';
  clear.addEventListener('click', () => {
    if (!window.confirm('清空所有决策记录？')) return;
    clearDecisionRecords();
    render();
  });
  host.append(clear);
}

render();
