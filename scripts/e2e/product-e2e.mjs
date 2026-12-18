import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:3101';
const CHROME =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACTS = resolve('tests/.tmp');
mkdirSync(ARTIFACTS, { recursive: true });

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function equal(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(
      `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

async function checkHealth() {
  const response = await fetch('http://127.0.0.1:3100/api/health');
  assert(response.ok, `API health returned ${response.status}`);
  const body = await response.json();
  assert(body.ok === true, 'API health body is not ok');
}

async function scenario(browser, name, fn) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  try {
    await fn(context, page);
    passed += 1;
    console.log(`[PASS] ${name}`);
  } catch (error) {
    failed += 1;
    const message = error instanceof Error ? error.message : String(error);
    failures.push({ name, message });
    console.error(`[FAIL] ${name}: ${message}`);
    try {
      await page.screenshot({
        path: resolve(ARTIFACTS, `e2e-failure-${failed}.png`),
        fullPage: false,
      });
    } catch {
      // Best effort only.
    }
  } finally {
    await context.close();
  }
}

const fixedIChing = {
  ok: true,
  data: {
    interpretation: {
      plainExplanation: 'E2E 固定白话解释，不调用模型。',
      questionAnalysis: 'E2E 固定问题分析。',
      advice: 'E2E 固定行动建议。',
      limitations: ['E2E 固定数据，不代表真实 AI。', 'E2E 核验状态为 PARTIALLY_VERIFIED。'],
    },
    model: { requested: '7b', modelId: 'e2e-fixed', actualModel: 'e2e-fixed', elapsedMs: 1 },
    validation: { jsonValid: true, quoteCheck: 'skip', unsupportedQuotes: [], ignoredFields: [] },
    sourceSummary: { datasetVersion: '1.0.0', selectedTextCount: 0, verificationStatuses: [] },
    disclaimer: 'E2E 固定数据，不代表真实 AI。',
  },
};

const decisionFixture = {
  ok: true,
  data: {
    status: 'analyzed',
    sessionId: 'e2e-decision',
    revision: 1,
    understanding: {
      problem: 'E2E 决策收藏',
      context: '',
      decisionType: 'career',
      options: [],
    },
    methods: ['compare'],
    meta: { source: 'local', notes: [] },
    analysis: {
      summary: 'E2E 决策摘要，不调用模型。',
      facts: ['E2E 事实'],
      options: [
        {
          label: '方案 A',
          summary: '先做小范围验证。',
          gains: ['成本低'],
          costs: ['需要时间'],
          risks: ['结果不确定'],
          unknowns: ['外部反馈'],
          fit: '谨慎',
          reversibility: '高',
        },
      ],
      basis: { inferences: ['E2E 推断'], verified: [], assumptions: [], unverifiedClaims: [] },
      keyUnknowns: [],
      recommendation: '先验证，再决定。',
      actions: [],
      reviewQuestions: [],
    },
    iching: null,
  },
};

async function main() {
  await checkHealth();
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--no-sandbox'],
  });

  await scenario(browser, 'I Ching cast and history reopen', async (context, page) => {
    let interpretCalls = 0;
    await context.route('**/api/iching/interpret', (route) => {
      interpretCalls += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(fixedIChing),
      });
    });
    await page.goto(`${BASE}/pages/iching.html`);
    await page.locator('#question').fill('E2E 起卦历史');
    await page.waitForFunction(
      () => {
        const button = [...document.querySelectorAll('button')].find((node) =>
          node.textContent?.includes('起卦测算'),
        );
        return Boolean(button && !button.disabled);
      },
      null,
      { timeout: 30000 },
    );
    await page.locator('#toss-button').click();
    try {
      await page.waitForFunction(
        () => {
          const node = document.querySelector('#cast-modal');
          return Boolean(node && !node.hidden);
        },
        null,
        { timeout: 5000 },
      );
    } catch {
      // Some browsers occasionally miss the first click while the 3D stage warms up.
      await page.locator('#toss-button').click();
    }
    await page.waitForFunction(
      () => (JSON.parse(localStorage.getItem('yj_cast_history_v1') || '[]') || []).length > 0,
      null,
      { timeout: 60000 },
    );
    await page.waitForFunction(
      () => Boolean(JSON.parse(localStorage.getItem('yj_cast_history_v1') || '[]')[0]?.ai),
      null,
      { timeout: 30000 },
    );
    await page.locator('#tab-ai-button').click();
    assert(
      (await page.locator('#ai-content').innerText()).includes('E2E 固定白话解释'),
      'I Ching auto AI tab is empty after auto interpretation',
    );
    assert(
      !(await page.locator('#ai-content').innerText()).includes('PARTIALLY_VERIFIED'),
      'I Ching AI kept raw verification enum',
    );
    equal(interpretCalls, 1, 'I Ching auto interpretation sent duplicate model requests');
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [430, 932],
      [1366, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(80);
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      assert(layout.scrollWidth <= layout.clientWidth, `I Ching result overflow at ${width}px`);
      assert(
        await page.locator('#favorite-button').isVisible(),
        `I Ching favorite hidden at ${width}px`,
      );
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const stored = await page.evaluate(() => localStorage.getItem('yj_cast_history_v1'));
    const before = JSON.parse(stored)[0];
    assert(before.primaryName, 'cast record has no primaryName');
    await page.reload();
    await page.waitForFunction(
      (expected) => document.querySelector('#result-hex-name')?.textContent === expected,
      before.primaryName,
      { timeout: 15000 },
    );
    const after = await page.evaluate(() => ({
      history: localStorage.getItem('yj_cast_history_v1'),
      current: localStorage.getItem('yj_current_cast_v1'),
      primary: document.querySelector('#result-hex-name')?.textContent,
    }));
    equal(after.primary, before.primaryName, 'I Ching primary after reload');
    equal(after.history, stored, 'I Ching history JSON changed');
    equal(interpretCalls, 1, 'I Ching history reload triggered a model request');
    assert(after.current, 'I Ching current cast id was not restored');

    await page.locator('#favorite-button').click();
    await page.waitForFunction(
      () => document.querySelector('#favorite-button')?.textContent?.trim() === '已收藏',
      null,
      { timeout: 15000 },
    );
    const favoriteId = await page.evaluate(() => {
      const records = JSON.parse(localStorage.getItem('yj_favorites_v1') || '[]');
      return records[0]?.id || null;
    });
    assert(favoriteId, 'favorite was not stored');
    await page.reload();
    await page.waitForFunction(
      () => document.querySelector('#favorite-button')?.textContent?.trim() === '已收藏',
      null,
      { timeout: 15000 },
    );
    await page.locator('#favorite-button').click();
    equal(await page.locator('#favorite-button').innerText(), '收藏', 'I Ching canceled favorite');
    await page.locator('#favorite-button').click();
    equal(await page.locator('#favorite-button').innerText(), '已收藏', 'I Ching re-favorited');
    equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem('yj_favorites_v1') || '[]').length),
      1,
      'duplicate I Ching favorite',
    );
    await page.goto(`${BASE}/pages/favorites.html`);
    await page.locator('button[data-filter="decision"]').click();
    assert(
      (await page.locator('body').innerText()).includes('还没有决策收藏'),
      'empty decision filter did not show empty state',
    );
    await page.locator('button[data-filter="all"]').click();
    const favoriteCard = await page.locator('.library-card').first().innerText();
    assert(favoriteCard.includes(before.primaryName), 'favorite list does not show saved cast');
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [430, 932],
      [1366, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(80);
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      assert(layout.scrollWidth <= layout.clientWidth, `favorites overflow at ${width}px`);
      assert(await page.locator('.library-card').isVisible(), `favorite card hidden at ${width}px`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/pages/history.html?record=${encodeURIComponent(favoriteId)}`);
    const historyFavorite = page.locator('[data-detail-favorite]');
    equal(await historyFavorite.innerText(), '已收藏', 'history favorite state');
    await historyFavorite.click();
    equal(await historyFavorite.innerText(), '收藏', 'history unfavorite state');
    await page.reload();
    equal(
      await page.locator('[data-detail-favorite]').innerText(),
      '收藏',
      'history favorite state after reload',
    );
    await page.goto(`${BASE}/pages/favorites.html`);
    assert(
      (await page.locator('body').innerText()).includes('还没有收藏'),
      'favorites list not empty after unfavorite',
    );
    await page.evaluate(() => localStorage.setItem('yj_favorites_v1', '{broken json'));
    await page.reload();
    assert(
      (await page.locator('body').innerText()).includes('还没有收藏'),
      'broken favorite storage did not degrade to empty state',
    );
    const favoriteStorageErrors = page.locator('[role="alert"]:visible');
    equal(await favoriteStorageErrors.count(), 0, 'broken favorite storage showed an alert');
    equal(
      await page.evaluate(() => localStorage.getItem('yj_cast_history_v1')),
      stored,
      'favorite toggling changed cast history data',
    );
    await page.evaluate(
      (record) => localStorage.setItem('yj_favorites_v1', JSON.stringify([record])),
      before,
    );
    await page.reload();
    assert(
      (await page.locator('.library-card').innerText()).includes(before.primaryName),
      'legacy raw cast favorite was not readable',
    );
    await page.locator('[data-remove]').click();
    equal(await page.locator('.library-card').count(), 0, 'legacy raw cast favorite removal');
  });

  await scenario(
    browser,
    'I Ching auto interpretation failure ends loading',
    async (context, page) => {
      await context.route('**/api/iching/interpret', (route) =>
        route.fulfill({
          status: 504,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'MODEL_TIMEOUT', message: 'E2E timeout' } }),
        }),
      );
      await page.goto(`${BASE}/pages/iching.html`);
      await page.locator('#question').fill('E2E 自动解读失败');
      await page.waitForFunction(
        () => {
          const button = [...document.querySelectorAll('button')].find((node) =>
            node.textContent?.includes('起卦测算'),
          );
          return Boolean(button && !button.disabled);
        },
        null,
        { timeout: 30000 },
      );
      await page.locator('#toss-button').click();
      try {
        await page.waitForFunction(
          () => {
            const node = document.querySelector('#cast-modal');
            return Boolean(node && !node.hidden);
          },
          null,
          { timeout: 5000 },
        );
      } catch {
        await page.locator('#toss-button').click();
      }
      await page.waitForFunction(
        () => (JSON.parse(localStorage.getItem('yj_cast_history_v1') || '[]') || []).length > 0,
        null,
        { timeout: 60000 },
      );
      await page.waitForFunction(
        () => document.querySelector('#result-ai-summary')?.textContent?.includes('暂时失败'),
        null,
        { timeout: 30000 },
      );
      assert(
        !(await page.locator('#ai-status').innerText()).includes('解读中'),
        'I Ching failure left loading status',
      );
      assert(
        (await page.locator('#ai-content').innerText()).includes('暂时失败'),
        'I Ching failure did not explain the empty AI tab',
      );
    },
  );

  await scenario(browser, 'Tarot draw and history reopen', async (context, page) => {
    await page.goto(`${BASE}/pages/tarot.html?new=1`);
    await page.locator('#tarot-question').fill('E2E 塔罗历史');
    await page.locator('#tarot-draw').click();
    await page.waitForFunction(() => location.search.includes('draw='), null, { timeout: 30000 });
    const tarotHistoryBeforeFavorite = await page.evaluate(() =>
      localStorage.getItem('yj_tarot_history_v1'),
    );
    await page.locator('#tarot-favorite').click();
    await page.waitForFunction(
      () => document.querySelector('#tarot-favorite')?.textContent?.trim() === '已收藏',
      null,
      { timeout: 15000 },
    );
    equal(
      await page.evaluate(() => localStorage.getItem('yj_tarot_history_v1')),
      tarotHistoryBeforeFavorite,
      'Tarot favorite changed tarot history',
    );
    const before = await page.evaluate(() => ({
      history: localStorage.getItem('yj_tarot_history_v1'),
      draw: JSON.parse(localStorage.getItem('yj_tarot_history_v1') || '[]')[0],
      url: location.href,
    }));
    assert(before.draw?.id, 'tarot draw not saved');
    await page.reload();
    await page.waitForFunction(
      (expected) => document.querySelector('#tarot-question-echo')?.textContent?.includes(expected),
      'E2E 塔罗历史',
      { timeout: 15000 },
    );
    const after = await page.evaluate(() => ({
      history: localStorage.getItem('yj_tarot_history_v1'),
      cards: document.querySelector('#tarot-cards')?.innerText,
      question: document.querySelector('#tarot-question-echo')?.textContent,
    }));
    equal(after.history, before.history, 'Tarot history JSON changed');
    assert(after.cards?.includes('星星') || after.cards?.length > 0, 'tarot cards not rendered');
    assert(after.question?.includes('E2E 塔罗历史'), 'tarot question not restored');
    equal(
      await page.locator('#tarot-favorite').innerText(),
      '已收藏',
      'tarot favorite after reload',
    );
    await page.locator('#tarot-favorite').click();
    equal(await page.locator('#tarot-favorite').innerText(), '收藏', 'tarot canceled favorite');
    await page.locator('#tarot-favorite').click();
    equal(await page.locator('#tarot-favorite').innerText(), '已收藏', 'tarot re-favorited');
    equal(
      await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('yj_favorites_v1') || '[]').filter(
            (item) => item.type === 'tarot',
          ).length,
      ),
      1,
      'duplicate Tarot favorite',
    );
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [430, 932],
      [1366, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(80);
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      assert(layout.scrollWidth <= layout.clientWidth, `Tarot result overflow at ${width}px`);
      assert(
        await page.locator('#tarot-favorite').isVisible(),
        `Tarot favorite hidden at ${width}px`,
      );
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/pages/favorites.html`);
    await page.locator('button[data-filter="tarot"]').click();
    equal(await page.locator('.library-card').count(), 1, 'tarot filter count');
    assert(
      (await page.locator('.library-card').innerText()).includes('E2E 塔罗历史'),
      'tarot favorite title missing',
    );
  });

  await scenario(
    browser,
    'Bazi chart, history, consistency and profile isolation',
    async (context, page) => {
      await page.goto(`${BASE}/pages/bazi.html?baziNew=1`);
      await page.locator('#bazi-date').fill('1990-05-01');
      await page.locator('#bazi-time').fill('08:00');
      await page.locator('#bazi-gender').selectOption('male');
      await page.locator('#bazi-chart').click();
      await page.waitForFunction(
        () => (JSON.parse(localStorage.getItem('yj_bazi_history_v1') || '[]') || []).length > 0,
        null,
        { timeout: 30000 },
      );
      const before = await page.evaluate(() => ({
        history: localStorage.getItem('yj_bazi_history_v1'),
        id: localStorage.getItem('yj_bazi_current_v1'),
        pillars: [...document.querySelectorAll('.bazi-pillar-ganzhi')].map(
          (node) => node.textContent,
        ),
      }));
      equal(before.pillars.join(','), '庚午,庚辰,丙寅,壬辰', 'Bazi pillars');
      await page.locator('#bazi-favorite').click();
      await page.waitForFunction(
        () => document.querySelector('#bazi-favorite')?.textContent?.trim() === '已收藏',
        null,
        { timeout: 15000 },
      );
      const baziFavorite = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('yj_favorites_v1') || '[]').find(
          (item) => item.type === 'bazi',
        ),
      );
      assert(baziFavorite, 'Bazi favorite was not stored');
      const defaultView = await page.evaluate(() => ({
        coreSummary: document.querySelector('#bazi-core-summary')?.innerText,
        menuVisible: !document.querySelector('#bazi-analysis-menu')?.hidden,
        menuBodyHidden: document.querySelector('#bazi-analysis-menu-body')?.hidden,
        toggleExpanded: document
          .querySelector('#bazi-analysis-toggle')
          ?.getAttribute('aria-expanded'),
        hiddenPanels: [...document.querySelectorAll('.bazi-analysis-panel')].filter(
          (node) => node.hidden,
        ).length,
        visiblePanels: [...document.querySelectorAll('.bazi-analysis-panel')].filter(
          (node) => !node.hidden,
        ).length,
      }));
      assert(defaultView.menuVisible, 'Bazi analysis menu is not visible');
      assert(defaultView.coreSummary?.includes('日主'), 'Bazi core summary missing day master');
      equal(defaultView.visiblePanels, 0, 'Bazi analysis opened by default');
      assert(defaultView.menuBodyHidden, 'Bazi analysis menu body not collapsed by default');
      equal(defaultView.toggleExpanded, 'false', 'Bazi analysis toggle expanded by default');

      const panelChecks = [
        ['dayun', 'bazi-dayun', '大运'],
        ['liunian', 'bazi-liunian', '流年'],
        ['liuyue', 'bazi-liuyue', '流月'],
        ['daymaster', 'bazi-daymaster', '日主强弱'],
        ['favorable', 'bazi-favorable', '喜用神'],
        ['pattern', 'bazi-pattern', '格局'],
        ['wuxing', 'bazi-wuxing-card', '五行'],
        ['hiddenwuxing', 'bazi-hidden-wuxing', '藏干'],
        ['seasonal', 'bazi-seasonal', '季节'],
        ['hidden', 'bazi-hidden', '藏干'],
        ['overall', 'bazi-overall', '综合'],
        ['ai', 'bazi-ai-card', 'AI 解读'],
        ['warnings', 'bazi-warnings-panel', '说明与限制'],
      ];
      for (const [panel, sectionId, text] of panelChecks) {
        await page.locator('#bazi-analysis-toggle').click();
        await page.waitForFunction(
          () => !document.querySelector('#bazi-analysis-menu-body')?.hidden,
          null,
          { timeout: 15000 },
        );
        await page.locator(`button[data-bazi-panel="${panel}"]`).click();
        await page.waitForFunction(
          (id) => {
            const node = document.getElementById(id);
            return Boolean(node && !node.hidden && node.innerText.trim());
          },
          sectionId,
          { timeout: 15000 },
        );
        const panelText = await page.locator(`#${sectionId}`).innerText();
        assert(panelText.includes(text), `${panel} panel content missing ${text}`);
        equal(
          await page.locator(`button[data-bazi-panel="${panel}"]`).getAttribute('aria-pressed'),
          'true',
          `${panel} menu selected state`,
        );
        equal(
          await page.evaluate(() => document.querySelector('#bazi-analysis-menu-body')?.hidden),
          true,
          `${panel} menu body did not collapse after selection`,
        );
      }
      await page.locator('#bazi-core-back').click();
      const backToCore = await page.evaluate(() => ({
        menuBodyHidden: document.querySelector('#bazi-analysis-menu-body')?.hidden,
        visiblePanels: [...document.querySelectorAll('.bazi-analysis-panel')].filter(
          (node) => !node.hidden,
        ).length,
        coreVisible: Boolean(document.querySelector('#bazi-core-summary')?.innerText),
      }));
      equal(backToCore.visiblePanels, 0, 'Bazi panels still visible after core back');
      assert(backToCore.coreVisible, 'Bazi core summary hidden after back');
      assert(backToCore.menuBodyHidden, 'Bazi menu body still open after core back');

      for (const [width, height] of [
        [360, 800],
        [390, 844],
        [430, 932],
        [1366, 768],
      ]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(80);
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        assert(metrics.scrollWidth <= metrics.clientWidth, `Bazi chart overflows at ${width}px`);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      await page.waitForFunction(
        () => document.querySelectorAll('.bazi-pillar-ganzhi').length === 4,
        null,
        { timeout: 30000 },
      );
      await page.waitForFunction(
        () =>
          document.querySelector('#bazi-menu-consistency') &&
          !document.querySelector('#bazi-menu-consistency').hidden,
        null,
        { timeout: 30000 },
      );
      const reloadedView = await page.evaluate(() => ({
        visiblePanels: [...document.querySelectorAll('.bazi-analysis-panel')].filter(
          (node) => !node.hidden,
        ).length,
        coreSummary: document.querySelector('#bazi-core-summary')?.innerText,
        history: localStorage.getItem('yj_bazi_history_v1'),
        pillars: [...document.querySelectorAll('.bazi-pillar-ganzhi')].map(
          (node) => node.textContent,
        ),
      }));
      equal(reloadedView.visiblePanels, 0, 'Bazi analysis opened after history reload');
      assert(reloadedView.coreSummary?.includes('日主'), 'Bazi core summary missing after reload');
      equal(reloadedView.history, before.history, 'Bazi history JSON changed after reload');
      equal(reloadedView.pillars.join(','), '庚午,庚辰,丙寅,壬辰', 'Bazi pillars after reload');
      equal(
        await page.locator('#bazi-favorite').innerText(),
        '已收藏',
        'Bazi favorite after reload',
      );
      await page.locator('#bazi-favorite').click();
      equal(await page.locator('#bazi-favorite').innerText(), '收藏', 'Bazi canceled favorite');
      await page.locator('#bazi-favorite').click();
      equal(await page.locator('#bazi-favorite').innerText(), '已收藏', 'Bazi re-favorited');
      equal(
        await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem('yj_favorites_v1') || '[]').filter(
              (item) => item.type === 'bazi',
            ).length,
        ),
        1,
        'duplicate Bazi favorite',
      );
      await page.setViewportSize({ width: 360, height: 800 });
      const baziLayout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      assert(baziLayout.scrollWidth <= baziLayout.clientWidth, 'Bazi result overflow at 360');
      assert(await page.locator('#bazi-favorite').isVisible(), 'Bazi favorite hidden at 360');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${BASE}/pages/favorites.html`);
      await page.locator('button[data-filter="bazi"]').click();
      equal(await page.locator('.library-card').count(), 1, 'Bazi filter count');
      await page.goto(`${BASE}/pages/bazi.html?chart=${encodeURIComponent(before.id)}`);
      const requestsAfterReload = [];
      page.on('request', (request) => {
        if (request.url().includes('/api/bazi/chart')) requestsAfterReload.push(request.url());
      });
      await page.locator('#bazi-analysis-toggle').click();
      await page.locator('#bazi-menu-consistency').click();
      await page.waitForFunction(
        () => {
          const node = document.querySelector('#bazi-consistency');
          return Boolean(node && !node.hidden && node.innerText.includes('检查'));
        },
        null,
        { timeout: 15000 },
      );
      equal(requestsAfterReload.length, 0, 'history menu triggered /api/bazi/chart');

      await page.goto(`${BASE}/pages/profile.html`);
      await page.locator('#profile-name').fill('E2E User');
      await page.locator('#profile-birthplace').fill('上海');
      await page.locator('#profile-gender').selectOption('male');
      await page.locator('#profile-time-unknown').uncheck();
      await page.locator('#profile-birth-date').fill('1990-05-01');
      await page.locator('#profile-birth-time').fill('08:00');
      await page.locator('#profile-save').click();
      await page.waitForTimeout(300);
      const afterProfile = await page.evaluate(() => ({
        profile: localStorage.getItem('yj_personal_profile_v1'),
        history: localStorage.getItem('yj_bazi_history_v1'),
      }));
      assert(afterProfile.profile?.includes('E2E User'), 'profile not saved');
      equal(afterProfile.history, before.history, 'profile change altered Bazi history');
      await page.reload();
      equal(
        await page.locator('#profile-name').inputValue(),
        'E2E User',
        'profile did not persist after reload',
      );
      await page.goto(`${BASE}/pages/bazi.html?baziNew=1`);
      const prefilled = await page.evaluate(() => ({
        date: document.querySelector('#bazi-date').value,
        time: document.querySelector('#bazi-time').value,
        gender: document.querySelector('#bazi-gender').value,
        birthplace: document.querySelector('#bazi-birthplace').value,
      }));
      equal(prefilled.date, '1990-05-01', 'profile birth date did not prefill Bazi');
      equal(prefilled.time, '08:00', 'profile birth time did not prefill Bazi');
      equal(prefilled.gender, 'male', 'profile gender did not prefill Bazi');
      equal(prefilled.birthplace, '上海', 'profile birthplace did not prefill Bazi');
      equal(
        await page.evaluate(() => localStorage.getItem('yj_bazi_history_v1')),
        before.history,
        'profile prefill rewrote Bazi history',
      );
    },
  );

  await scenario(browser, 'Bazi AI failure preserves chart', async (context, page) => {
    await context.route('**/api/bazi/interpret', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'BAZI_MODEL_UNAVAILABLE', message: 'E2E injected failure' },
        }),
      }),
    );
    await page.goto(`${BASE}/pages/bazi.html?baziNew=1`);
    await page.locator('#bazi-date').fill('1990-05-01');
    await page.locator('#bazi-time').fill('08:00');
    await page.locator('#bazi-gender').selectOption('male');
    await page.locator('#bazi-chart').click();
    await page.waitForSelector('.bazi-pillar-ganzhi');
    await page.locator('#bazi-analysis-toggle').click();
    await page.locator('button[data-bazi-panel="ai"]').click();
    await page.waitForFunction(
      () =>
        document.querySelector('#bazi-interpret') &&
        !document.querySelector('#bazi-interpret').disabled,
      null,
      { timeout: 30000 },
    );
    await page.locator('#bazi-interpret').click();
    await page.waitForFunction(
      () => {
        const node = document.querySelector('#bazi-ai-error');
        return Boolean(node && !node.hidden && node.textContent?.trim());
      },
      null,
      { timeout: 30000 },
    );
    const state = await page.evaluate(() => ({
      pillars: [...document.querySelectorAll('.bazi-pillar-ganzhi')].map(
        (node) => node.textContent,
      ),
      history: localStorage.getItem('yj_bazi_history_v1'),
    }));
    equal(state.pillars.length, 4, 'Bazi chart not preserved after AI failure');
    assert(state.history, 'Bazi history missing after AI failure');
  });

  await scenario(browser, 'Bazi AI technical fields are readable', async (context, page) => {
    await context.route('**/api/bazi/interpret', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          data: {
            chartId: 'e2e-bazi-ai',
            summary: '日主为丙火，置信度 low。分数：{"total":-1,"support":4.1}。',
            dimensions: [
              {
                title: '格局',
                content: '食神格（unconfirmed）；格局最终状态：insufficient。',
              },
            ],
            advice: '先观察。',
            limitations: ['本版本不计算真太阳时。'],
            disclaimer: '本系统规则模型未实现最终定论，仅供自我探索。',
          },
        }),
      }),
    );
    await page.goto(`${BASE}/pages/bazi.html?baziNew=1`);
    await page.locator('#bazi-date').fill('1990-05-01');
    await page.locator('#bazi-time').fill('08:00');
    await page.locator('#bazi-gender').selectOption('male');
    await page.locator('#bazi-chart').click();
    await page.waitForSelector('.bazi-pillar-ganzhi');
    await page.locator('#bazi-analysis-toggle').click();
    await page.locator('button[data-bazi-panel="ai"]').click();
    await page.waitForFunction(
      () => {
        const button = document.querySelector('#bazi-interpret');
        return Boolean(button && !button.disabled);
      },
      null,
      { timeout: 30000 },
    );
    await page.locator('#bazi-interpret').click();
    await page.waitForFunction(
      () => document.querySelector('#bazi-ai-content')?.innerText.includes('评分：-1'),
      null,
      { timeout: 30000 },
    );
    const text = await page.locator('#bazi-ai-content').innerText();
    assert(!text.includes('置信度 low'), 'Bazi AI kept raw confidence');
    assert(!text.includes('{"total"'), 'Bazi AI kept raw score JSON');
    assert(!text.includes('unconfirmed'), 'Bazi AI kept raw enum');
    assert(!text.includes('insufficient'), 'Bazi AI kept raw status');
    assert(text.includes('参考度较低'), 'Bazi AI readable confidence missing');
    assert(text.includes('未确认'), 'Bazi AI readable enum missing');
    assert(text.includes('信息不足'), 'Bazi AI readable status missing');
    assert(!text.includes('规则模型'), 'Bazi AI disclaimer kept raw rule-model wording');
    assert(!text.includes('未实现'), 'Bazi AI disclaimer kept implementation wording');
  });

  await scenario(browser, 'Decision save, favorite, detail and removal', async (context, page) => {
    await context.route('**/api/decision/analyze', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(decisionFixture),
      }),
    );
    await page.goto(`${BASE}/pages/decision.html`);
    await page.locator('#decision-problem').fill('E2E 决策收藏');
    await page.locator('#decision-start').click();
    await page.waitForFunction(() => !document.querySelector('#decision-result')?.hidden, null, {
      timeout: 15000,
    });
    equal(
      await page.evaluate(() => localStorage.getItem('yj_decision_records_v2')),
      null,
      'unsaved decision analysis wrote decision history',
    );
    equal(await page.locator('#favorite-analysis').isDisabled(), true, 'favorite before save');
    await page.locator('#save-analysis').click();
    equal(await page.locator('#favorite-analysis').isDisabled(), false, 'favorite after save');
    await page.locator('#favorite-analysis').click();
    equal(
      await page.locator('#favorite-analysis').innerText(),
      '已收藏',
      'decision favorite state',
    );
    await page.locator('#favorite-analysis').click();
    equal(
      await page.locator('#favorite-analysis').innerText(),
      '收藏分析',
      'decision canceled favorite',
    );
    await page.locator('#favorite-analysis').click();
    equal(await page.locator('#favorite-analysis').innerText(), '已收藏', 'decision re-favorited');
    const ids = await page.evaluate(() => ({
      favorite: JSON.parse(localStorage.getItem('yj_favorites_v1') || '[]').find(
        (item) => item.type === 'decision',
      )?.id,
      records: localStorage.getItem('yj_decision_records_v2'),
    }));
    assert(ids.favorite, 'decision favorite was not stored');
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [430, 932],
      [1366, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(80);
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      assert(layout.scrollWidth <= layout.clientWidth, `Decision result overflow at ${width}px`);
      assert(
        await page.locator('#favorite-analysis').isVisible(),
        `Decision favorite hidden at ${width}px`,
      );
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/pages/favorites.html`);
    await page.locator('button[data-filter="decision"]').click();
    equal(await page.locator('.library-card').count(), 1, 'decision filter count');
    await page.reload();
    await page.locator('button[data-filter="decision"]').click();
    equal(await page.locator('.library-card').count(), 1, 'decision favorite after reload');
    await page.locator('.library-card a').click();
    await page.waitForFunction(() => document.querySelector('details')?.open === true, null, {
      timeout: 15000,
    });
    assert(
      (await page.locator('body').innerText()).includes('E2E 决策摘要'),
      'decision favorite detail did not open',
    );
    await page.goto(`${BASE}/pages/favorites.html`);
    await page.locator('button[data-filter="decision"]').click();
    await page.locator('[data-remove]').click();
    equal(await page.locator('.library-card').count(), 0, 'decision favorite not removed');
    equal(
      await page.evaluate(() => localStorage.getItem('yj_decision_records_v2')),
      ids.records,
      'decision favorite changed decision history',
    );
    await page.goto(`${BASE}/pages/decision-history.html`);
    assert(
      (await page.locator('body').innerText()).includes('E2E 决策收藏'),
      'decision history lost after favorite removal',
    );
    await page.evaluate(() =>
      localStorage.setItem(
        'yj_decision_favorites_v1',
        JSON.stringify([
          {
            id: 'legacy-decision-1',
            createdAt: new Date().toISOString(),
            problem: '旧版决策收藏',
            summary: '旧记录摘要',
          },
        ]),
      ),
    );
    await page.goto(`${BASE}/pages/favorites.html`);
    await page.locator('button[data-filter="decision"]').click();
    assert(
      (await page.locator('.library-card').innerText()).includes('旧版决策收藏'),
      'legacy decision favorite was not readable',
    );
    assert(
      (await page.locator('.library-card').innerText()).includes('原始记录已不存在'),
      'missing legacy decision did not explain unavailable original',
    );
    await page.locator('[data-remove]').click();
    equal(
      await page.evaluate(() => localStorage.getItem('yj_decision_favorites_v1')),
      '[]',
      'legacy decision favorite removal did not preserve compatible storage',
    );
  });

  await scenario(browser, 'Main Agent routing without model calls', async (context, page) => {
    await page.goto(`${BASE}/pages/chat.html`);
    await page.locator('#chat-input').fill('用八字帮我看看');
    await page.locator('#chat-send').click();
    await page.waitForFunction(() => document.body.innerText.includes('需要你的公历出生日期'), {
      timeout: 15000,
    });
    assert((await page.locator('#chat-messages').innerText()).includes('八字'), 'Bazi route label');
    assert(
      !(await page.locator('body').innerText()).includes('已接入真实测算'),
      'chat still shows developer capability announcement',
    );

    await page.locator('#chat-input').fill('紫微斗数能看我的事业吗');
    await page.locator('#chat-send').click();
    await page.waitForFunction(() => document.body.innerText.includes('尚未开放'), {
      timeout: 15000,
    });
    assert(
      !(await page.locator('#chat-messages').innerText()).includes('命盘已生成'),
      'fake chart claim',
    );
  });

  await scenario(
    browser,
    'Main Agent normal response UI and context continuity (fixed fixture)',
    async (context, page) => {
      let calls = 0;
      const bodies = [];
      await context.route('**/api/chat', (route) => {
        calls += 1;
        bodies.push(JSON.parse(route.request().postData() || '{}'));
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            data: {
              content: `E2E 固定聊天回复${calls}，不调用模型。`,
              model: 'e2e-fixed',
              elapsedMs: 0,
              agent: { key: 'system', name: '灵语', title: '灵语' },
            },
          }),
        });
      });
      await page.goto(`${BASE}/pages/chat.html`);
      await page.locator('#chat-input').fill('第一句');
      await page.locator('#chat-send').click();
      await page.waitForFunction(
        () => document.body.innerText.includes('E2E 固定聊天回复1'),
        null,
        { timeout: 30000 },
      );
      await page.locator('#chat-input').fill('第二句');
      await page.locator('#chat-send').click();
      await page.waitForFunction(
        () => document.body.innerText.includes('E2E 固定聊天回复2'),
        null,
        { timeout: 30000 },
      );
      equal(calls, 2, 'chat did not send two turns');
      equal(bodies[1]?.messages?.length, 3, 'chat second request did not include prior context');
      equal(bodies[1]?.messages?.[0]?.content, '第一句', 'chat lost first user turn');
      equal(
        bodies[1]?.messages?.[1]?.content,
        'E2E 固定聊天回复1，不调用模型。',
        'chat lost first assistant turn',
      );
      equal(bodies[1]?.messages?.[2]?.content, '第二句', 'chat lost second user turn');

      const firstSessionId = await page.evaluate(() => localStorage.getItem('yj_chat_current_v1'));
      assert(firstSessionId, 'chat current session id not stored');
      equal(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem('yj_chat_sessions_v1') || '[]').length,
        ),
        1,
        'chat created more than one session',
      );
      await page.reload();
      assert(
        (await page.locator('#chat-messages').innerText()).includes('第一句'),
        'chat current session did not restore after reload',
      );
      assert(
        (await page.locator('#chat-messages').innerText()).includes('E2E 固定聊天回复2'),
        'chat restored only part of the session',
      );
      equal(
        await page.evaluate(() => localStorage.getItem('yj_chat_current_v1')),
        firstSessionId,
        'chat current id changed after reload',
      );

      await page.locator('#chat-new').click();
      assert(
        (await page.locator('#chat-messages').innerText()).includes('你好，我是灵语'),
        'new chat did not show welcome',
      );
      assert(
        !(await page.locator('#chat-messages').innerText()).includes('第一句'),
        'new chat kept old messages',
      );
      equal(
        await page.evaluate(() => localStorage.getItem('yj_chat_current_v1')),
        null,
        'new chat did not clear current session',
      );

      await page.goto(`${BASE}/pages/chat-history.html`);
      await page.locator('.session-continue').first().click();
      await page.waitForFunction(() => document.body.innerText.includes('第一句'), null, {
        timeout: 15000,
      });
      assert(
        (await page.locator('#chat-messages').innerText()).includes('E2E 固定聊天回复2'),
        'switching back to saved chat lost messages',
      );
      equal(
        await page.evaluate(() => localStorage.getItem('yj_chat_current_v1')),
        firstSessionId,
        'switching saved chat did not update current session',
      );
    },
  );

  await scenario(
    browser,
    'Chat API failure is visible and retry does not duplicate',
    async (context, page) => {
      let attempts = 0;
      const bodies = [];
      await context.route('**/api/chat', (route) => {
        attempts += 1;
        bodies.push(JSON.parse(route.request().postData() || '{}'));
        if (attempts === 1) {
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ error: { code: 'CHAT_UNAVAILABLE', message: 'E2E injected' } }),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            data: { content: 'E2E 重试成功', agent: { key: 'system' } },
          }),
        });
      });
      await page.goto(`${BASE}/pages/chat.html`);
      await page.locator('#chat-input').fill('你好');
      await page.locator('#chat-send').click();
      await page.waitForFunction(
        () => document.querySelector('.msg.error')?.textContent?.includes('这次没接上'),
        null,
        { timeout: 30000 },
      );
      equal(
        await page.locator('#chat-input').inputValue(),
        '你好',
        'chat failed draft was not restored',
      );
      equal(
        await page.locator('.msg.user').filter({ hasText: '你好' }).count(),
        0,
        'failed chat turn stayed in message list',
      );
      equal(
        await page.evaluate(() => localStorage.getItem('yj_chat_current_v1')),
        null,
        'failed first chat turn kept a current session id',
      );
      equal(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem('yj_chat_sessions_v1') || '[]').length,
        ),
        0,
        'failed first chat turn stayed in saved sessions',
      );
      await page.locator('#chat-send').click();
      await page.waitForFunction(() => document.body.innerText.includes('E2E 重试成功'), null, {
        timeout: 30000,
      });
      equal(attempts, 2, 'chat retry did not send a second request');
      equal(
        bodies[1]?.messages?.filter((message) => message.role === 'user').length,
        1,
        'chat retry duplicated the failed user turn in context',
      );
      equal(
        await page.locator('.msg.user').filter({ hasText: '你好' }).count(),
        1,
        'chat retry rendered duplicate user bubbles',
      );
      await page.reload();
      equal(
        await page.locator('.msg.user').filter({ hasText: '你好' }).count(),
        1,
        'chat retry persisted duplicate user bubbles',
      );
      assert(
        (await page.locator('#chat-messages').innerText()).includes('E2E 重试成功'),
        'chat retry success was not restored after reload',
      );
    },
  );

  await scenario(
    browser,
    'Responsive entry layouts and user-facing copy',
    async (context, page) => {
      const banned =
        /已接入真实测算|当前可用|逐步接入|即将开放|后续接入|开发中|测试中|localStorage|规则版本|模型已配置|\bms\b|qwen/i;
      const pages = [
        '/',
        '/pages/divination.html',
        '/pages/iching.html',
        '/pages/bazi.html',
        '/pages/tarot.html',
        '/pages/chat.html',
        '/pages/me.html',
      ];
      for (const path of pages) {
        await page.goto(`${BASE}${path}`);
        for (const [width, height] of [
          [360, 800],
          [390, 844],
          [430, 932],
          [1366, 768],
        ]) {
          await page.setViewportSize({ width, height });
          await page.waitForTimeout(80);
          const metrics = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }));
          assert(
            metrics.scrollWidth <= metrics.clientWidth,
            `${path} overflows at ${width}px: ${metrics.scrollWidth}/${metrics.clientWidth}`,
          );
        }
        const visible = await page.locator('body').innerText();
        assert(!banned.test(visible), `${path} still shows developer-facing copy`);
      }
      assert(
        (await page.locator('a.stat-cell[href="/pages/favorites.html"]').count()) === 1,
        'favorites stat is not linked',
      );
    },
  );

  await browser.close();
  console.log(`\nE2E result: ${passed} passed, ${failed} failed`);
  if (failures.length) {
    console.log(JSON.stringify(failures, null, 2));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
