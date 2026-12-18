import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';
import {
  clearCastHistory,
  clearFavorites,
  clearChatSessions,
  clearAllLocalData,
} from '../core/storage.js';

mountTabbar('me');
mountSubpageBar({ title: '设置', backHref: '/pages/me.html' });

function run(message, action) {
  if (!window.confirm(message)) return;
  action();
  window.alert('已清空。');
}

document.getElementById('clear-history').addEventListener('click', () => {
  run('清空所有测算历史？', clearCastHistory);
});
document.getElementById('clear-favorites').addEventListener('click', () => {
  run('清空所有收藏？', clearFavorites);
});
document.getElementById('clear-chats').addEventListener('click', () => {
  run('清空所有对话记录？', clearChatSessions);
});
document.getElementById('clear-all').addEventListener('click', () => {
  run(
    '清空测算历史、塔罗记录、八字记录、个人资料、收藏、对话记录和决策记录？此操作不可恢复。',
    clearAllLocalData,
  );
});
