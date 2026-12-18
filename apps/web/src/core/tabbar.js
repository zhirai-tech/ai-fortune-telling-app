const ITEMS = [
  { key: 'today', href: '/', label: '今日', icon: 'sun' },
  { key: 'divination', href: '/pages/divination.html', label: '测算', icon: 'spark' },
  { key: 'chat', href: '/pages/chat.html', label: '对话', icon: 'chat', className: 'chat' },
  { key: 'decision', href: '/pages/decision.html', label: '决策', icon: 'compass' },
  { key: 'me', href: '/pages/me.html', label: '我的', icon: 'user' },
];

const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41"/>',
  spark:
    '<path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z"/><path d="M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"/>',
  chat: '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H8l-5 3v-5.8A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 10h8M8 14h5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
};

export function mountTabbar(activeKey) {
  const root = document.getElementById('tabbar');
  if (!root) return;
  const active = activeKey || document.body.dataset.tab || '';
  root.innerHTML = `<div class="tabbar-wrap"><nav class="tabbar" aria-label="底部导航">${ITEMS.map(
    (item) => {
      const cls = ['tabbar-item', item.className || '', item.key === active ? 'active' : '']
        .filter(Boolean)
        .join(' ');
      return `<a class="${cls}" href="${item.href}" ${item.key === active ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[item.icon]}</svg><span>${item.label}</span></a>`;
    },
  ).join('')}</nav></div>`;
}
