import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';

mountTabbar('me');
mountSubpageBar({ title: '意见反馈', backHref: '/pages/me.html' });

const form = document.getElementById('feedback-form');
const status = document.getElementById('feedback-status');

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const textarea = document.getElementById('feedback-text');
  const text = textarea.value.trim();
  const contact = document.getElementById('feedback-contact').value.trim();
  if (!text) {
    status.hidden = false;
    status.textContent = '请先填写反馈内容。';
    textarea.focus();
    return;
  }
  const subject = encodeURIComponent('易经反馈');
  const body = encodeURIComponent(`${text}\n\n联系方式：${contact || '未填写'}`);
  status.hidden = false;
  status.textContent = '正在打开邮件应用…';
  window.location.href = `mailto:xtang3125@gmail.com?subject=${subject}&body=${body}`;
});

document.getElementById('feedback-text').addEventListener('input', () => {
  if (!status.hidden && status.textContent === '请先填写反馈内容。') status.hidden = true;
});
