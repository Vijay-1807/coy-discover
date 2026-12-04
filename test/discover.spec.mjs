import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

let directory, stateFile, server, origin;

async function startServer() {
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '0'], {
    env: { ...process.env, COY_DATA_FILE: stateFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stderr.on('data', data => { output += data; });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`Next exited with ${code}: ${output}`)));
    server.stdout.on('data', data => {
      output += data;
      const address = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (address && output.includes('Ready')) {
        origin = address;
        resolve();
      }
    });
  });
}

async function stopServer() {
  if (server?.exitCode !== null || server.signalCode) return;
  const exited = once(server, 'exit');
  server.kill();
  await exited;
}

function seed(swipes = {}, incoming = ['p2', 'p3']) {
  writeFileSync(stateFile, JSON.stringify({ incoming, swipes }));
}

test.beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), 'coy-browser-'));
  stateFile = join(directory, 'state.json');
  await startServer();
});

test.beforeEach(() => seed());

test.afterAll(async () => {
  if (server?.pid) await stopServer();
  if (directory) rmSync(directory, { recursive: true, force: true });
});

async function dragTouch(page, direction) {
  const card = await page.getByRole('article').boundingBox();
  const x = Math.round(card.x + card.width / 2);
  const y = Math.round(card.y + card.height / 3);
  const input = await page.context().newCDPSession(page);
  try {
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const distance of [30, 60, 95, 120]) {
      await input.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: x + direction * distance, y }],
      });
    }
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await input.detach();
  }
}

test.describe('mobile touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('left passes, right creates a mutual match, and both decisions survive a restart', async ({ page }) => {
    await page.goto(origin);
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByText('32 left')).toBeVisible();
    await expect.poll(() => page.locator('article img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await dragTouch(page, -1);
    await expect(page.getByText('31 left')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await dragTouch(page, 1);
    const dialog = page.getByRole('dialog', { name: 'It’s a match!' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'View matches' })).toBeFocused();
    await dialog.getByRole('button', { name: 'View matches' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Matches', exact: true })).toBeFocused();

    await page.reload();
    await expect(page.getByText('30 left')).toBeVisible();
    await stopServer();
    await startServer();
    await page.goto(origin);
    await expect(page.getByText('30 left')).toBeVisible();
    await page.getByRole('button', { name: 'Matches', exact: true }).click();
    await expect(page.getByRole('listitem')).toHaveCount(1);
  });
});

test('desktop rapid and conflicting actions stay locked and a lost response reconciles the deck', async ({ page }) => {
  await page.goto(origin);
  const like = page.getByRole('button', { name: 'Like', exact: true });
  const pass = page.getByRole('button', { name: 'Pass', exact: true });
  const home = page.getByRole('button', { name: 'Home', exact: true });
  let swipes = 0;
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/swipe', async route => {
    swipes++;
    if (swipes === 1) {
      await hold;
      await route.fulfill({ status: 503, body: 'Unavailable' });
    } else if (swipes === 3) {
      await route.fetch();
      await route.abort();
    } else {
      await route.continue();
    }
  });
  await expect(page.getByText('32 left')).toBeVisible();
  await like.click();
  try {
    await expect(home).toBeDisabled();
    await pass.dispatchEvent('click');
    await like.dispatchEvent('click');
    await home.dispatchEvent('click');
    await expect(page.getByRole('heading', { name: 'Discover.' })).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Could not save');
  await expect(page.getByText('32 left')).toBeVisible();
  expect(swipes).toBe(1);

  await like.click();
  await expect(page.getByText('31 left')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await like.click();
  await expect(page.getByText('30 left')).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('already been processed');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Matches', exact: true }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await home.click();
  await expect(page.getByRole('main')).toBeEmpty();
});

test('keyboard focus survives swipes, Escape and the final card', async ({ page }) => {
  seed(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [
    `p${i + 3}`, { direction: 'pass', matched: false },
  ])), ['p1']);
  await page.goto(origin);
  const pass = page.getByRole('button', { name: 'Pass', exact: true });
  const like = page.getByRole('button', { name: 'Like', exact: true });
  await expect(pass).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(pass).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(like).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(like).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { name: "You're all caught up." })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Discover', exact: true })).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { name: "You're all caught up." })).toBeVisible();
});

test('a failed feed can be retried and leaving a loading tab keeps its result off the new tab', async ({ page }) => {
  await page.route('**/feed', route => route.fulfill({ status: 503, body: 'Unavailable' }), { times: 1 });
  await page.goto(origin);
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('32 left')).toBeVisible();

  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/matches', async route => {
    await hold;
    await route.fulfill({ status: 503, body: 'Unavailable' });
  });
  await page.getByRole('button', { name: 'Matches', exact: true }).click();
  try {
    await expect(page.getByRole('status')).toHaveText('Finding matches…');
    await expect(page.getByText('No matches yet.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Discover', exact: true }).click();
    await expect(page.getByText('32 left')).toBeVisible();
  } finally {
    release();
  }
  await page.unrouteAll({ behavior: 'wait' });
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});
