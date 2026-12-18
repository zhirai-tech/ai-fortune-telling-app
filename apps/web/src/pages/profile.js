import { mountSubpageBar } from '../core/subpage-bar.js';
import { mountTabbar } from '../core/tabbar.js';
import { clearProfile, loadProfile, saveProfile } from '../core/profile.js';

mountSubpageBar({ title: '个人资料', backHref: '/pages/me.html', backLabel: '返回' });
mountTabbar('me');

const $ = (id) => document.getElementById(id);

function fill(profile) {
  $('profile-name').value = profile?.name || '';
  $('profile-gender').value = profile?.gender || 'unspecified';
  $('profile-country').value = profile?.country || '';
  $('profile-birthplace').value = profile?.birthplace || '';
  $('profile-timezone').value = profile?.timezone || 'Asia/Shanghai';
  $('profile-birth-date').value = profile?.birthDate || '';
  $('profile-birth-time').value = profile?.birthTime || '';
  const unknown = !(profile?.timeKnown === true);
  $('profile-time-unknown').checked = unknown;
  $('profile-birth-time').disabled = unknown;
  if (unknown) $('profile-birth-time').value = '';
}

function showStatus(message) {
  $('profile-error').hidden = true;
  $('profile-status').textContent = message;
  $('profile-status').hidden = false;
}

function showError(message) {
  $('profile-status').hidden = true;
  $('profile-error').textContent = message;
  $('profile-error').hidden = false;
}

const loaded = loadProfile();
fill(loaded.profile);
if (loaded.error) showError(loaded.error);

$('profile-time-unknown').addEventListener('change', () => {
  const unknown = $('profile-time-unknown').checked;
  $('profile-birth-time').disabled = unknown;
  if (unknown) $('profile-birth-time').value = '';
});

$('profile-save').addEventListener('click', () => {
  try {
    saveProfile({
      name: $('profile-name').value,
      gender: $('profile-gender').value,
      country: $('profile-country').value,
      birthplace: $('profile-birthplace').value,
      timezone: $('profile-timezone').value,
      birthDate: $('profile-birth-date').value,
      birthTime: $('profile-birth-time').value,
      timeKnown: !$('profile-time-unknown').checked,
    });
    showStatus('已保存到本机。八字页面会自动预填。');
  } catch {
    showError('保存失败，请检查资料格式。');
  }
});

$('profile-clear').addEventListener('click', () => {
  const confirmed = window.confirm(
    '清除个人资料只会删除这份本地档案，不会删除八字、易经、塔罗历史或收藏。确定继续？',
  );
  if (!confirmed) return;
  clearProfile();
  fill(null);
  showStatus('个人资料已清除；历史记录和收藏未改变。');
});
