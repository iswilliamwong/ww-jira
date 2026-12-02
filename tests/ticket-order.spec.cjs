const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const origin = 'https://tracker.test';
const recoveryKey = 'jiraTrackerData_v3_2_recovery_/';
const viewKey = 'jiraTrackerData_v3_2_view_v1_/';
const ticket = (num, fields = {}) => ({
  prefix: 'TEST', num: String(num), desc: 'Fixture ticket ' + num,
  priority: 'P2', type: '', status: 'Not Start', lastReview: '',
  remarks: '', foDashboard: false, edd: '', actionOwner: '', ...fields,
});
const snapshot = (tickets, fields = {}) => ({
  version: 3, savedAt: '2026-01-01T00:00:00.000Z',
  tickets, actionOwners: [], discussionTopics: [], topicDrafts: [], ...fields,
});

async function boot(page, tickets, options = {}) {
  const remote = { state: snapshot(tickets), sha: 'fixture-sha', writes: [], ...options.remote };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  // All network traffic is intercepted. No real GitHub credentials or data are used.
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return route.fulfill({ contentType: 'text/html', body: html });
    if (url.hostname === 'api.github.com' && options.github) {
      if (url.pathname.endsWith('/settings.json')) {
        return route.fulfill({ json: { content: Buffer.from(JSON.stringify({
          jiraBrowseUrl: 'https://jira.example.test/browse/',
        })).toString('base64') } });
      }
      if (url.pathname.endsWith('/tickets.json')) {
        if (request.method() === 'PUT') {
          const body = request.postDataJSON();
          remote.writes.push(body);
          if (remote.failWrite) return route.fulfill({ status: 500, json: { message: 'Fixture failure' } });
          remote.state = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
          remote.sha = 'fixture-saved-' + remote.writes.length;
          return route.fulfill({ json: { content: { sha: remote.sha } } });
        }
        return route.fulfill({ json: {
          sha: remote.sha, encoding: 'base64',
          content: Buffer.from(JSON.stringify(remote.state)).toString('base64'),
        } });
      }
    }
    return route.abort();
  });
  await page.addInitScript(({ state, recoveryKey, viewKey }) => {
    if (!localStorage.getItem(recoveryKey)) {
      localStorage.setItem(recoveryKey, JSON.stringify(state));
      localStorage.setItem(viewKey, JSON.stringify({ collapsed: {}, hideDoneDefaultApplied: true,
        filters: { hideDone: true } }));
    }
  }, { state: snapshot(tickets, options.state), recoveryKey, viewKey });
  await page.goto(origin);
  return { remote, errors };
}

const row = (page, id) => page.locator('#tbody tr[data-ticket="' + id + '"]');
const move = (page, id, action) => row(page, id).locator('[data-order-action="' + action + '"]');
const ids = page => page.locator('#tbody tr[data-ticket]').evaluateAll(rows => rows.map(row => row.dataset.ticket));
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), recoveryKey);
async function importTickets(page, data) {
  await page.locator('#importBtn').click();
  await page.locator('#importText').fill(JSON.stringify(data));
  await page.locator('#confirmImport').click();
}
async function connect(page) {
  await page.locator('#managementTools').evaluate(element => { element.open = true; });
  await page.locator('#githubPanel').evaluate(element => { element.open = true; });
  await page.locator('#githubToken').fill('fixture-token-not-real');
  await page.locator('#connectGithub').click();
  await expect(page.locator('#githubConnection')).toHaveText('Connected');
}

for (const version of [1, 2, 3]) {
  test('legacy snapshot ' + version + ' keeps priority/number order', async ({ page }, testInfo) => {
    const { errors } = await boot(page, [ticket(10), ticket(2), ticket(3, { priority: 'P1' }),
      ticket(1, { prefix: 'OTHER' })], { state: { version } });
    expect(await ids(page)).toEqual(['OTHER-1', 'TEST-3', 'TEST-2', 'TEST-10']);
    expect(errors).toEqual([]);
    if (version === 3) await page.screenshot({ path: testInfo.outputPath('desktop.png'), fullPage: true });
  });
}

test('keyboard reorder preserves hidden slots, other projects and browser recovery', async ({ page }) => {
  const { errors } = await boot(page, [ticket(1), ticket(2, { status: 'Completed' }),
    ticket(3), ticket(4, { prefix: 'OTHER' })]);
  await move(page, 'TEST-3', 'drag').focus();
  await page.keyboard.press('ArrowUp');
  expect(await ids(page)).toEqual(['OTHER-4', 'TEST-3', 'TEST-1']);
  await expect(move(page, 'TEST-3', 'drag')).toBeFocused();
  const state = await saved(page);
  expect(state.version).toBe(4);
  expect(state.tickets.map(t => [t.num, t.manualOrder])).toEqual([['1', 2], ['2', 1], ['3', 0], ['4', undefined]]);
  expect(state.tickets.every(t => t.lastReview === '')).toBe(true);
  await page.reload();
  await page.locator('#hideDoneBtn').click();
  expect(await ids(page)).toEqual(['OTHER-4', 'TEST-3', 'TEST-2', 'TEST-1']);
  await expect(move(page, 'TEST-3', 'up')).toBeDisabled();
  await expect(move(page, 'TEST-1', 'down')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('native drag moves before and after rows but cannot cross projects', async ({ page }) => {
  await boot(page, [ticket(1), ticket(2), ticket(3), ticket(1, { prefix: 'OTHER' })]);
  await move(page, 'TEST-3', 'drag').dragTo(row(page, 'TEST-1'), { targetPosition: { x: 10, y: 4 } });
  expect(await ids(page)).toEqual(['OTHER-1', 'TEST-3', 'TEST-1', 'TEST-2']);
  const rect = await row(page, 'TEST-2').boundingBox();
  await move(page, 'TEST-3', 'drag').dragTo(row(page, 'TEST-2'),
    { targetPosition: { x: 10, y: rect.height - 4 } });
  expect(await ids(page)).toEqual(['OTHER-1', 'TEST-1', 'TEST-2', 'TEST-3']);
  const before = await saved(page);
  await move(page, 'TEST-3', 'drag').dragTo(row(page, 'OTHER-1'), { targetPosition: { x: 10, y: 4 } });
  expect(await saved(page)).toEqual(before);
  expect(await ids(page)).toEqual(['OTHER-1', 'TEST-1', 'TEST-2', 'TEST-3']);
  await expect(page.locator('.drop-before, .drop-after, .ticket-dragging')).toHaveCount(0);
});

test('explicit invalid cross-project drop is rejected and Escape cancels a drag', async ({ page }) => {
  await boot(page, [ticket(1), ticket(2), ticket(1, { prefix: 'OTHER' })]);
  const transfer = await page.evaluateHandle(() => new DataTransfer());
  await move(page, 'TEST-1', 'drag').dispatchEvent('dragstart', { dataTransfer: transfer });
  await row(page, 'OTHER-1').dispatchEvent('drop', { dataTransfer: transfer });
  await expect(page.locator('#toast')).toContainText('same Jira Project');
  expect((await saved(page)).version).toBe(3);
  await move(page, 'TEST-1', 'drag').dispatchEvent('dragstart', { dataTransfer: transfer });
  await page.keyboard.press('Escape');
  await row(page, 'TEST-2').dispatchEvent('drop', { dataTransfer: transfer });
  expect((await saved(page)).version).toBe(3);
  await expect(page.locator('.ticket-dragging')).toHaveCount(0);
});

test('search reorder uses visible slots and retains frozen filter membership', async ({ page }) => {
  await boot(page, [ticket(1, { desc: 'selected' }), ticket(2), ticket(3, { desc: 'selected' }), ticket(4)]);
  await page.locator('#search').fill('selected');
  await expect(page.locator('#tbody tr[data-ticket]')).toHaveCount(2);
  await row(page, 'TEST-1').locator('[data-field="desc"]').fill('changed');
  await row(page, 'TEST-1').locator('[data-field="desc"]').blur();
  await move(page, 'TEST-3', 'up').click();
  expect(await ids(page)).toEqual(['TEST-3', 'TEST-1']);
  await page.locator('#search').fill('');
  await expect(page.locator('#tbody tr[data-ticket]')).toHaveCount(4);
  expect(await ids(page)).toEqual(['TEST-3', 'TEST-2', 'TEST-1', 'TEST-4']);
});

test('manual order survives priority edits, additions, deletion and legacy imports', async ({ page }) => {
  await boot(page, [ticket(1), ticket(2), ticket(3)]);
  await move(page, 'TEST-3', 'up').click();
  await row(page, 'TEST-3').locator('[data-field="priority"]').selectOption('P99');
  await importTickets(page, { tickets: [ticket(4, { priority: 'P1' }), { prefix: 'TEST', num: '1', desc: 'Updated' }] });
  expect(await ids(page)).toEqual(['TEST-1', 'TEST-3', 'TEST-2', 'TEST-4']);
  await row(page, 'TEST-3').locator('[data-delete]').click();
  expect(await ids(page)).toEqual(['TEST-1', 'TEST-2', 'TEST-4']);
  expect((await saved(page)).tickets.find(t => t.num === '1').manualOrder).toBe(0);
});

test('first reorder follows rendered rows after a priority edit under frozen filters', async ({ page }) => {
  await boot(page, [ticket(1), ticket(2), ticket(3)]);
  await row(page, 'TEST-3').locator('[data-field="priority"]').selectOption('P1');
  expect(await ids(page)).toEqual(['TEST-1', 'TEST-2', 'TEST-3']);
  await move(page, 'TEST-3', 'up').click();
  expect(await ids(page)).toEqual(['TEST-1', 'TEST-3', 'TEST-2']);
  expect((await saved(page)).tickets.map(t => t.manualOrder)).toEqual([0, 2, 1]);
});

test('new and converted tickets append after manually ordered tickets', async ({ page }) => {
  await boot(page, [ticket(1), ticket(2)], { state: { discussionTopics: [{
    id: 'fixture-topic', title: 'Fixture discussion', project: 'TEST', priority: 'P1',
    status: 'Ready for Jira', actionOwner: '', lastReview: '', edd: '', remarks: '',
  }] } });
  await move(page, 'TEST-2', 'up').click();
  await page.locator('#addTicketBtn').click();
  await page.locator('#newTicketId').fill('TEST-3');
  await page.locator('#newDesc').fill('New fixture');
  await page.locator('#newPriority').selectOption('P1');
  await page.locator('#confirmAdd').click();
  expect(await ids(page)).toEqual(['TEST-2', 'TEST-1', 'TEST-3']);
  await page.locator('#topicsTab').click();
  await page.getByLabel('Actions for Fixture discussion', { exact: true }).click();
  await page.getByRole('button', { name: 'Convert to Jira', exact: true }).click();
  await page.locator('#convertId').fill('TEST-4');
  await page.locator('#confirmConvert').click();
  await page.locator('#ticketsTab').click();
  expect(await ids(page)).toEqual(['TEST-2', 'TEST-1', 'TEST-3', 'TEST-4']);
});

test('markdown and copied filtered IDs match the shared display order', async ({ page }) => {
  await boot(page, [ticket(1), ticket(2), ticket(3)]);
  await page.evaluate(() => {
    window.fixtureClipboard = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async text => { window.fixtureClipboard = text; },
    } });
  });
  await move(page, 'TEST-3', 'up').click();
  await page.locator('#managementTools').evaluate(element => { element.open = true; });
  await page.locator('#exportBtn').click();
  const markdown = await page.evaluate(() => window.fixtureClipboard);
  expect(markdown.indexOf('TEST-1')).toBeLessThan(markdown.indexOf('TEST-3'));
  expect(markdown.indexOf('TEST-3')).toBeLessThan(markdown.indexOf('TEST-2'));
  await page.locator('#copyFilteredIdsBtn').click();
  expect(await page.evaluate(() => window.fixtureClipboard)).toBe('TEST-1\nTEST-3\nTEST-2');
});

test('JSON order round-trips and malformed order is rejected without partial import', async ({ page }) => {
  await boot(page, []);
  await importTickets(page, { version: 6, tickets: [ticket(1, { manualOrder: 1 }), ticket(2, { manualOrder: 0 })] });
  expect(await ids(page)).toEqual(['TEST-2', 'TEST-1']);
  await page.locator('#managementTools').evaluate(element => { element.open = true; });
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportJsonBtn').click();
  const download = await downloadPromise;
  const data = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  expect(data.version).toBe(6);
  expect(data.tickets.map(t => t.manualOrder)).toEqual([1, 0]);
  for (const invalid of [-1, 1.5, '0', null, Number.MAX_SAFE_INTEGER + 1]) {
    await importTickets(page, { tickets: [ticket(3), ticket(4, { manualOrder: invalid })] });
    await expect(page.locator('#toast')).toContainText('Manual order must be');
    expect((await saved(page)).tickets).toHaveLength(2);
    await page.locator('#cancelImport').click();
  }
  await importTickets(page, data);
  expect(await ids(page)).toEqual(['TEST-2', 'TEST-1']);
});

test('GitHub sync sends shared order and another device loads it', async ({ page, browser }) => {
  const fixtures = [ticket(1), ticket(2), ticket(3)];
  const { remote, errors } = await boot(page, fixtures, { github: true });
  await connect(page);
  await move(page, 'TEST-3', 'up').click();
  await expect(page.locator('#githubSyncState')).toHaveText('Unsynced');
  await expect.poll(() => remote.writes.length).toBe(1);
  await expect(page.locator('#githubSyncState')).toHaveText('Synced');
  expect(remote.writes[0].sha).toBe('fixture-sha');
  expect(remote.state.version).toBe(4);
  expect(remote.state.tickets.map(t => t.manualOrder)).toEqual([0, 2, 1]);
  const secondDevice = await browser.newContext();
  try {
    const second = await secondDevice.newPage();
    await boot(second, fixtures, { github: true, remote: { state: remote.state, sha: remote.sha } });
    await connect(second);
    expect(await ids(second)).toEqual(['TEST-1', 'TEST-3', 'TEST-2']);
  } finally {
    await secondDevice.close();
  }
  expect(errors).toEqual([]);
});

test('remote conflicts never write and preserve the local reordered recovery copy', async ({ page }) => {
  const { remote } = await boot(page, [ticket(1), ticket(2)], { github: true });
  await connect(page);
  await move(page, 'TEST-2', 'up').click();
  remote.sha = 'changed-on-another-device';
  await page.locator('#syncGithub').click();
  await expect(page.locator('#githubStatusDetail')).toContainText('Nothing was overwritten');
  expect(remote.writes).toHaveLength(0);
  expect((await saved(page)).tickets.map(t => t.manualOrder)).toEqual([1, 0]);
  remote.state = snapshot([ticket(1, { manualOrder: 0 }), ticket(2, { manualOrder: 1 })], { version: 4 });
  await page.locator('#loadGithubUpdates').click();
  await expect(page.locator('#githubSyncState')).toHaveText('Synced');
  expect(await ids(page)).toEqual(['TEST-1', 'TEST-2']);
  const backup = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.includes('_conflict_backup_'));
    return JSON.parse(localStorage.getItem(key));
  });
  expect(backup.tickets.map(t => t.manualOrder)).toEqual([1, 0]);
});

test('failed sync shows error, pauses automatic writes and retries without losing order', async ({ page }) => {
  const { remote } = await boot(page, [ticket(1), ticket(2)], { github: true, remote: { failWrite: true } });
  await connect(page);
  await move(page, 'TEST-2', 'up').click();
  await page.locator('#syncGithub').click();
  await expect(page.locator('#githubStatusDetail')).toContainText('Sync failed; automatic sync paused');
  expect((await saved(page)).tickets.map(t => t.manualOrder)).toEqual([1, 0]);
  remote.failWrite = false;
  await page.locator('#syncGithub').click();
  await expect(page.locator('#githubSyncState')).toHaveText('Synced');
  expect(remote.state.tickets.map(t => t.manualOrder)).toEqual([1, 0]);
});

test('reset from GitHub retains shared order in recovery', async ({ page }) => {
  const { remote } = await boot(page, [ticket(1), ticket(2)], { github: true });
  await connect(page);
  remote.state = snapshot([ticket(1, { manualOrder: 1 }), ticket(2, { manualOrder: 0 })], { version: 4 });
  remote.sha = 'updated-order';
  await page.locator('#resetBrowserData').click();
  await expect(page.locator('#githubSyncState')).toHaveText('Synced');
  expect(await ids(page)).toEqual(['TEST-2', 'TEST-1']);
  expect((await saved(page)).version).toBe(4);
  await page.reload();
  expect(await ids(page)).toEqual(['TEST-2', 'TEST-1']);
  expect(remote.writes).toHaveLength(0);
});

test('malformed remote order cannot replace valid local tickets', async ({ page }) => {
  await boot(page, [ticket(1)], { github: true,
    remote: { state: snapshot([ticket(2, { manualOrder: -1 })], { version: 4 }) } });
  await page.locator('#managementTools').evaluate(element => { element.open = true; });
  await page.locator('#githubPanel').evaluate(element => { element.open = true; });
  await page.locator('#githubToken').fill('fixture-token-not-real');
  await page.locator('#connectGithub').click();
  await expect(page.locator('#githubStatusDetail')).toContainText('Could not connect: Invalid saved tracker state');
  expect(await ids(page)).toEqual(['TEST-1']);
});

test.describe('touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('touch buttons move tickets with adequate targets and without horizontal overflow', async ({ page }, testInfo) => {
    const { errors } = await boot(page, [ticket(1), ticket(2)]);
    const button = move(page, 'TEST-1', 'down');
    const box = await button.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await button.tap();
    expect(await ids(page)).toEqual(['TEST-2', 'TEST-1']);
    await expect(move(page, 'TEST-1', 'drag')).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true });
  });
});
