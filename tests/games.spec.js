const { test, expect, chromium } = require('@playwright/test');

const BASE = 'http://localhost:8090';

async function setup(page, name = 'TESTER') {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE);
  await page.fill('#nicknameInput', name);
  await page.click('#continueBtn');
  await page.waitForSelector('#hostModeBtn', { state: 'visible' });
  return errors;
}

async function hostGame(page, hostBtnId, settingsBtnId = null, createBtnId = null) {
  await page.click('#hostModeBtn');
  await page.waitForSelector(`#${hostBtnId}`, { state: 'visible' });
  await page.click(`#${hostBtnId}`);
  if (settingsBtnId) {
    await page.waitForSelector(`#${settingsBtnId}`, { state: 'visible' });
  }
  if (createBtnId) {
    await page.click(`#${createBtnId}`);
  }
}

async function getRoomCode(page) {
  await page.waitForSelector('#lobbyScreen.active', { timeout: 10000 });
  const code = await page.textContent('#roomCodeDisplay');
  return code.trim();
}

async function joinAsGuest(code, name = 'GUEST') {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.fill('#nicknameInput', name);
  await page.click('#continueBtn');
  await page.waitForSelector('#joinModeBtn', { state: 'visible' });
  await page.click('#joinModeBtn');
  await page.fill('#modeJoinCodeInput', code);
  await page.click('#modeConnectBtn');
  await page.waitForSelector('#lobbyScreen.active', { timeout: 10000 });
  return { browser, page };
}

// ─── NEON BLITZ ──────────────────────────────────────────────────────────────
test('Neon Blitz — host lobby + start', async ({ page }) => {
  const errors = await setup(page, 'HOST1');
  await hostGame(page, 'hostNeonBtn');
  const code = await getRoomCode(page);
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const { browser: b2, page: p2 } = await joinAsGuest(code, 'GUEST1');
  await page.click('#startBtn');
  await page.waitForSelector('#gameScreen.active', { timeout: 10000 });
  await b2.close();
  expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
});

// ─── PICTIONARY ───────────────────────────────────────────────────────────────
test('Pictionary — host lobby + start', async ({ page }) => {
  const errors = await setup(page, 'PICHOST');
  await hostGame(page, 'hostPicBtn', 'picSettingsPanel', 'createPicRoomBtn');
  const code = await getRoomCode(page);
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const { browser: b2, page: p2 } = await joinAsGuest(code, 'PICGUEST');
  await page.click('#startBtn');
  await Promise.race([
    page.waitForSelector('#picChooseScreen.active', { timeout: 10000 }),
    page.waitForSelector('#picDrawScreen.active', { timeout: 10000 }),
  ]);
  await b2.close();
  expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
});

// ─── WORD BOMB ────────────────────────────────────────────────────────────────
test('Word Bomb — host lobby + start', async ({ page }) => {
  const errors = await setup(page, 'BOMBHOST');
  await hostGame(page, 'hostBombBtn', 'bombSettingsPanel', 'createBombRoomBtn');
  const code = await getRoomCode(page);
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const { browser: b2, page: p2 } = await joinAsGuest(code, 'BOMBGUEST');
  await page.click('#startBtn');
  await page.waitForSelector('#wbScreen.active', { timeout: 10000 });
  await b2.close();
  expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
});

// ─── TRIVIA ───────────────────────────────────────────────────────────────────
test('Trivia — host lobby + start', async ({ page }) => {
  const errors = await setup(page, 'TRIVHOST');
  await hostGame(page, 'hostTriviaBtn', 'triviaSettingsPanel', 'createTriviaRoomBtn');
  const code = await getRoomCode(page);
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const { browser: b2, page: p2 } = await joinAsGuest(code, 'TRIVGUEST');
  await page.click('#startBtn');
  await page.waitForSelector('#triviaScreen.active', { timeout: 10000 });
  await b2.close();
  expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
});

// ─── SNAKE ────────────────────────────────────────────────────────────────────
test('Snake Battle — host lobby + start', async ({ page }) => {
  const errors = await setup(page, 'SNAKEHOST');
  await hostGame(page, 'hostSnakeBtn');
  const code = await getRoomCode(page);
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const { browser: b2, page: p2 } = await joinAsGuest(code, 'SNAKEGUEST');
  await page.click('#startBtn');
  await page.waitForSelector('#snakeScreen.active', { timeout: 10000 });
  await b2.close();
  expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
});

// ─── SCATTERGORIES ────────────────────────────────────────────────────────────
test('Scattergories — host lobby (team game)', async ({ page }) => {
  const errors = await setup(page, 'SCATHOST');
  await hostGame(page, 'hostScatterBtn', 'scatterSettingsPanel', 'createScatterRoomBtn');
  const code = await getRoomCode(page);
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const { browser: b2, page: p2 } = await joinAsGuest(code, 'SCATGUEST');
  await page.waitForSelector('#lobbyScreen.active', { timeout: 10000 });
  const playerCount = await p2.$$eval('.player-item', els => els.length);
  expect(playerCount).toBeGreaterThanOrEqual(1);
  await b2.close();
  expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
});

// ─── QUIPLASH ─────────────────────────────────────────────────────────────────
test('Quiplash — host lobby (team game)', async ({ page }) => {
  const errors = await setup(page, 'QHOST');
  await hostGame(page, 'hostQuiplashBtn', 'quiplashSettingsPanel', 'createQuiplashRoomBtn');
  const code = await getRoomCode(page);
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const { browser: b2, page: p2 } = await joinAsGuest(code, 'QGUEST');
  await page.waitForSelector('#lobbyScreen.active', { timeout: 10000 });
  const playerCount = await p2.$$eval('.player-item', els => els.length);
  expect(playerCount).toBeGreaterThanOrEqual(1);
  await b2.close();
  expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
});

// ─── CODENAMES ────────────────────────────────────────────────────────────────
test('Codenames — host lobby (team game)', async ({ page }) => {
  const errors = await setup(page, 'CNHOST');
  await hostGame(page, 'hostCodenamesBtn', 'codenamesSettingsPanel', 'createCodenamesRoomBtn');
  const code = await getRoomCode(page);
  expect(code).toMatch(/^[A-Z0-9]{5}$/);

  const { browser: b2, page: p2 } = await joinAsGuest(code, 'CNGUEST');
  await page.waitForSelector('#lobbyScreen.active', { timeout: 10000 });
  const playerCount = await p2.$$eval('.player-item', els => els.length);
  expect(playerCount).toBeGreaterThanOrEqual(1);
  await b2.close();
  expect(errors.filter(e => !e.includes('favicon'))).toHaveLength(0);
});
