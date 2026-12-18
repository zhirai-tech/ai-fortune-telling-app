export function mountSubpageBar({ title, backHref = '/', backLabel = '返回' } = {}) {
  const host = document.getElementById('subpage-bar');
  if (!host) return;
  host.className = 'subpage-bar';
  host.innerHTML = `
    <a class="subpage-back" href="${backHref}" aria-label="${backLabel}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
      <span>${backLabel}</span>
    </a>
    <h1 class="subpage-title">${title || ''}</h1>
    <button class="subpage-lang" type="button" disabled aria-label="语言翻译（后续接入）" title="语言翻译后续接入">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 4 5.8 4 9s-1.5 6.4-4 9c-2.5-2.6-4-5.8-4-9s1.5-6.4 4-9Z"/></svg>
    </button>
  `;
}
