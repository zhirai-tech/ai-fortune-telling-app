import { mountTabbar } from '../core/tabbar.js';

mountTabbar('divination');

const host = document.getElementById('method-list');
const title = document.getElementById('method-title');

async function loadAlgorithms() {
  const response = await fetch('/api/algorithms', { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.json();
  const algorithms = body?.data?.algorithms;
  if (!Array.isArray(algorithms) || !algorithms.length) throw new Error('empty algorithm registry');
  return algorithms;
}

async function render() {
  host.innerHTML = '<p class="empty-state">正在加载…</p>';
  try {
    const algorithms = await loadAlgorithms();
    const available = algorithms.filter((item) => item.available);
    if (available[0]) title.textContent = available[0].name;
    host.replaceChildren();
    if (!available.length) {
      host.innerHTML = '<p class="empty-state">暂时没有可用的测算方式。</p>';
      return;
    }

    for (const method of available) {
      const link = document.createElement('a');
      link.className = 'method-card available';
      link.dataset.algorithm = method.id;
      if (method.executionPath) link.href = method.executionPath;
      link.innerHTML = `
        <span class="method-watermark" aria-hidden="true">${method.icon}</span>
        <span class="method-text">
          <span class="method-name">${method.name}</span>
          <span class="method-desc">${method.description}</span>
        </span>
      `;
      const select = () => {
        title.textContent = method.name;
        for (const card of host.querySelectorAll('.method-card')) {
          card.classList.toggle('selected', card === link);
        }
      };
      link.addEventListener('click', select);
      link.addEventListener('focus', select);
      host.append(link);
    }
  } catch {
    host.innerHTML = '<p class="empty-state">暂时无法加载，请稍后再试。</p>';
  }
}

await render();
