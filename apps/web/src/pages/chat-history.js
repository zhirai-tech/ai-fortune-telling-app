import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';
import { listChatSessions, clearChatSessions, formatRecordTime } from '../core/storage.js';
import { escapeHtml } from '../core/escape.js';

mountTabbar('me');
mountSubpageBar({ title: '对话记录', backHref: '/pages/me.html' });

const host = document.getElementById('chat-history-list');

function render() {
  const sessions = listChatSessions();
  if (!sessions.length) {
    host.innerHTML = '<p class="empty-state">还没有对话记录。</p>';
    return;
  }
  host.replaceChildren();
  for (const session of sessions) {
    const card = document.createElement('article');
    card.className = 'session-card';
    const details = document.createElement('details');
    details.innerHTML = `
      <summary>
        <div class="session-top">
          <span class="session-title">${escapeHtml(session.title || '一次对话')}</span>
          <span class="session-time">${formatRecordTime(session.updatedAt)}</span>
        </div>
        <div class="session-preview">${escapeHtml((session.messages || []).slice(-1)[0]?.content || '')}</div>
      </summary>
      <div class="session-messages">
        ${(session.messages || []).map((m) => `<p class="session-msg ${m.role}">${m.role === 'user' ? '你：' : '灵语：'}${escapeHtml(m.content)}</p>`).join('')}
      </div>
    `;
    const link = document.createElement('a');
    link.className = 'session-continue';
    link.href = `/pages/chat.html?session=${encodeURIComponent(session.id)}`;
    link.textContent = '继续这段对话 →';
    card.append(details, link);
    host.append(card);
  }
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'session-clear';
  clear.textContent = '清空对话记录';
  clear.addEventListener('click', () => {
    if (!window.confirm('清空所有对话记录？')) return;
    clearChatSessions();
    render();
  });
  host.append(clear);
}

render();
