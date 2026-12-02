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
const topic = (id, fields = {}) => ({
  id, title: 'Topic ' + id, project: 'ALPHA', priority: '', status: 'Under discussion',
  actionOwner: '', lastReview: '', edd: '', remarks: '', ...fields,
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
const topicRow = (page, id) => page.locator('#topicsBody tr[data-topic="' + id + '"]');
const topicMove = (page, id, action) => topicRow(page, id).locator('[data-order-action="' + action + '"]');
const topicIds = page => page.locator('#topicsBody tr[data-topic]').evaluateAll(rows => rows.map(row => row.dataset.topic));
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
  await expect(page.locator('.drop-before, .drop-after, .order-dragging')).toHaveCount(0);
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
  await expect(page.locator('.order-dragging')).toHaveCount(0);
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

test.describe('discussion topic order', () => {
  for (const version of [2, 3, 4]) {
    test('version ' + version + ' preserves its existing topic order', async ({ page }, testInfo) => {
      const topics = [topic('a', { project: 'BETA' }), topic('b', { project: 'ALPHA' }),
        topic('c', { project: '' })];
      const { errors } = await boot(page, [], { state: { version, discussionTopics: topics } });
      await page.locator('#topicsTab').click();
      expect(await topicIds(page)).toEqual(['a', 'b', 'c']);
      expect((await saved(page)).discussionTopics.map(item => item.project)).toEqual(['BETA', 'ALPHA', '']);
      expect(errors).toEqual([]);
      if (version === 4) await page.screenshot({ path: testInfo.outputPath('desktop-topics.png'), fullPage: true });
    });
  }

  test('drag before and after topics across projects without changing either project', async ({ page }) => {
    const topics = [topic('a', { project: 'ALPHA' }), topic('b', { project: 'BETA' }),
      topic('c', { project: '' })];
    await boot(page, [], { state: { discussionTopics: topics } });
    await page.locator('#topicsTab').click();
    await topicMove(page, 'c', 'drag').dragTo(topicRow(page, 'a'), { targetPosition: { x: 10, y: 4 } });
    expect(await topicIds(page)).toEqual(['c', 'a', 'b']);
    const rect = await topicRow(page, 'b').boundingBox();
    await topicMove(page, 'c', 'drag').dragTo(topicRow(page, 'b'),
      { targetPosition: { x: 10, y: rect.height - 4 } });
    expect(await topicIds(page)).toEqual(['a', 'b', 'c']);
    expect((await saved(page)).discussionTopics.map(item => [item.id, item.project]))
      .toEqual([['a', 'ALPHA'], ['b', 'BETA'], ['c', '']]);
    await expect(topicMove(page, 'a', 'up')).toBeDisabled();
    await expect(topicMove(page, 'c', 'down')).toBeDisabled();
    await expect(page.locator('.drop-before, .drop-after, .order-dragging')).toHaveCount(0);
  });

  test('Escape cancels a drag and a drop outside topics reports an error', async ({ page }) => {
    await boot(page, [], { state: { discussionTopics: [topic('a'), topic('b')] } });
    await page.locator('#topicsTab').click();
    const transfer = await page.evaluateHandle(() => new DataTransfer());
    await topicMove(page, 'a', 'drag').dispatchEvent('dragstart', { dataTransfer: transfer });
    await page.keyboard.press('Escape');
    await topicRow(page, 'b').dispatchEvent('drop', { dataTransfer: transfer });
    expect((await saved(page)).discussionTopics.map(item => item.id)).toEqual(['a', 'b']);
    await topicMove(page, 'a', 'drag').dispatchEvent('dragstart', { dataTransfer: transfer });
    await page.locator('#topicsBody').dispatchEvent('drop', { dataTransfer: transfer });
    await expect(page.locator('#toast')).toContainText('Drop on a visible discussion topic');
    await expect(page.locator('.order-dragging')).toHaveCount(0);
    expect((await saved(page)).discussionTopics.map(item => item.id)).toEqual(['a', 'b']);
  });

  test('keyboard reorder keeps filtered slots and frozen membership after editing a title', async ({ page }) => {
    const topics = [topic('a', { title: 'Match alpha' }), topic('b', { title: 'Hidden beta', project: 'BETA' }),
      topic('c', { title: 'Match gamma' }), topic('d', { title: 'Hidden delta', project: '' }),
      topic('e', { title: 'Match epsilon', project: 'BETA' })];
    await boot(page, [], { state: { discussionTopics: topics } });
    await page.locator('#topicsTab').click();
    await page.locator('#topicSearch').fill('Match');
    expect(await topicIds(page)).toEqual(['a', 'c', 'e']);
    await topicRow(page, 'a').locator('[data-topic-field="title"]').fill('Changed alpha');
    await expect(topicMove(page, 'a', 'up')).toHaveAccessibleName('Move topic Changed alpha up');
    await topicMove(page, 'e', 'drag').focus();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    expect(await topicIds(page)).toEqual(['e', 'a', 'c']);
    await expect(topicMove(page, 'e', 'drag')).toBeFocused();
    await expect(page.locator('#toast')).toContainText('position 1 of 3 visible topics');
    expect((await saved(page)).discussionTopics.map(item => item.id)).toEqual(['e', 'b', 'a', 'd', 'c']);
    await page.locator('#topicSearch').fill('');
    expect(await topicIds(page)).toEqual(['e', 'b', 'a', 'd', 'c']);
    await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)).topicFilters?.search, viewKey))
      .toBe('');
    await page.reload();
    await page.locator('#topicsTab').click();
    expect(await topicIds(page)).toEqual(['e', 'b', 'a', 'd', 'c']);
  });

  test('project filtering retains hidden slots and never changes project membership', async ({ page }) => {
    const topics = [topic('a'), topic('b', { project: 'BETA' }), topic('c'),
      topic('d', { project: '' })];
    await boot(page, [], { state: { discussionTopics: topics } });
    await page.locator('#topicsTab').click();
    await page.locator('#topicProjectFilter').selectOption('project:ALPHA');
    expect(await topicIds(page)).toEqual(['a', 'c']);
    await topicMove(page, 'c', 'up').click();
    await page.locator('#topicProjectFilter').selectOption('');
    expect(await topicIds(page)).toEqual(['c', 'b', 'a', 'd']);
    expect((await saved(page)).discussionTopics.map(item => [item.id, item.project]))
      .toEqual([['c', 'ALPHA'], ['b', 'BETA'], ['a', 'ALPHA'], ['d', '']]);
  });

  test('new, edited, deleted and converted topics preserve the remaining order', async ({ page }) => {
    await boot(page, [], { state: { discussionTopics: [topic('a'), topic('b'), topic('c')] } });
    await page.locator('#topicsTab').click();
    await topicMove(page, 'c', 'up').click();
    await topicRow(page, 'a').locator('.topic-actions summary').click();
    await topicRow(page, 'a').getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('#topicProject').fill('BETA');
    await page.locator('#saveTopic').click();
    expect(await topicIds(page)).toEqual(['a', 'c', 'b']);
    expect((await saved(page)).discussionTopics.find(item => item.id === 'a').project).toBe('BETA');
    await page.locator('#addTopic').click();
    await page.locator('#topicTitle').fill('New topic');
    await page.locator('#saveTopic').click();
    const newId = (await topicIds(page))[3];
    expect(await topicIds(page)).toEqual(['a', 'c', 'b', newId]);
    await topicRow(page, 'c').locator('.topic-actions summary').click();
    await topicRow(page, 'c').getByRole('button', { name: 'Delete', exact: true }).click();
    await topicRow(page, 'b').locator('.topic-actions summary').click();
    await topicRow(page, 'b').getByRole('button', { name: 'Convert to Jira', exact: true }).click();
    await page.locator('#convertId').fill('ALPHA-10');
    await page.locator('#confirmConvert').click();
    expect(await topicIds(page)).toEqual(['a', newId]);
    expect((await saved(page)).discussionTopics.map(item => item.id)).toEqual(['a', newId]);
  });

  test('JSON backup import restores saved topic order and keeps local-only slots', async ({ page, browser }) => {
    const a = topic('a'), b = topic('b'), c = topic('c');
    const localTopics = [a, topic('x'), b, topic('y')];
    await boot(page, [], { state: { discussionTopics: localTopics } });
    await page.locator('#topicsTab').click();
    await importTickets(page, { version: 6, tickets: [], discussionTopics: [b, c, a] });
    expect(await topicIds(page)).toEqual(['b', 'x', 'c', 'y', 'a']);
    expect((await saved(page)).discussionTopics.map(item => item.id)).toEqual(['b', 'x', 'c', 'y', 'a']);
    await page.locator('#managementTools').evaluate(element => { element.open = true; });
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#exportJsonBtn').click();
    const download = await downloadPromise;
    const data = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    expect(data.discussionTopics.map(item => item.id)).toEqual(['b', 'x', 'c', 'y', 'a']);
    const freshDevice = await browser.newContext();
    try {
      const fresh = await freshDevice.newPage();
      await boot(fresh, []);
      await importTickets(fresh, data);
      await fresh.locator('#topicsTab').click();
      expect(await topicIds(fresh)).toEqual(['b', 'x', 'c', 'y', 'a']);
    } finally {
      await freshDevice.close();
    }
  });

  test('JSON import reports conflicting topics without changing their order', async ({ page }) => {
    await boot(page, [], { state: { discussionTopics: [topic('a'), topic('b')] } });
    await page.locator('#topicsTab').click();
    await importTickets(page, { tickets: [], discussionTopics: [topic('b'), topic('a', { title: 'Different' })] });
    await expect(page.locator('#toast')).toContainText('Discussion topic already exists with different content');
    expect((await saved(page)).discussionTopics.map(item => item.id)).toEqual(['a', 'b']);
    await page.locator('#cancelImport').click();
    expect(await topicIds(page)).toEqual(['a', 'b']);
  });

  test('GitHub sync shares ordered topics with another device', async ({ page, browser }) => {
    const topics = [topic('a'), topic('b', { project: 'BETA' }), topic('c', { project: '' })];
    const remoteState = snapshot([], { version: 4, discussionTopics: topics });
    const { remote, errors } = await boot(page, [], { github: true,
      state: { version: 4, discussionTopics: topics }, remote: { state: remoteState } });
    await connect(page);
    await page.locator('#topicsTab').click();
    await topicMove(page, 'c', 'up').click();
    await expect(page.locator('#githubSyncState')).toHaveText('Unsynced');
    await expect.poll(() => remote.writes.length).toBe(1);
    await expect(page.locator('#githubSyncState')).toHaveText('Synced');
    expect(remote.writes[0].sha).toBe('fixture-sha');
    expect(remote.state.version).toBe(4);
    expect(remote.state.discussionTopics.map(item => [item.id, item.project]))
      .toEqual([['a', 'ALPHA'], ['c', ''], ['b', 'BETA']]);
    const secondDevice = await browser.newContext();
    try {
      const second = await secondDevice.newPage();
      await boot(second, [], { github: true, state: { discussionTopics: topics },
        remote: { state: remote.state, sha: remote.sha } });
      await connect(second);
      await second.locator('#topicsTab').click();
      expect(await topicIds(second)).toEqual(['a', 'c', 'b']);
    } finally {
      await secondDevice.close();
    }
    expect(errors).toEqual([]);
  });

  test('conflict recovery can import and resync a local topic order', async ({ page }) => {
    const topics = [topic('a'), topic('b', { project: 'BETA' })];
    const { remote } = await boot(page, [], { github: true, state: { discussionTopics: topics },
      remote: { state: snapshot([], { version: 4, discussionTopics: topics }) } });
    await connect(page);
    await page.locator('#topicsTab').click();
    await topicMove(page, 'b', 'up').click();
    remote.sha = 'updated-on-another-device';
    await page.locator('#syncGithub').click();
    await expect(page.locator('#githubStatusDetail')).toContainText('Nothing was overwritten');
    expect(remote.writes).toHaveLength(0);
    await page.locator('#loadGithubUpdates').click();
    await expect(page.locator('#githubSyncState')).toHaveText('Synced');
    expect(await topicIds(page)).toEqual(['a', 'b']);
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#exportConflictBackup').click();
    const download = await downloadPromise;
    const recovery = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    expect(recovery.discussionTopics.map(item => item.id)).toEqual(['b', 'a']);
    await importTickets(page, recovery);
    expect(await topicIds(page)).toEqual(['b', 'a']);
    await expect(page.locator('#githubSyncState')).toHaveText('Unsynced');
    await page.locator('#syncGithub').click();
    await expect(page.locator('#githubSyncState')).toHaveText('Synced');
    expect(remote.state.discussionTopics.map(item => item.id)).toEqual(['b', 'a']);
  });

  test('reordering keeps invalid drafts and blocks GitHub sync until fixed', async ({ page }) => {
    const topics = [topic('a'), topic('b')];
    const { remote } = await boot(page, [], { github: true, state: { discussionTopics: topics },
      remote: { state: snapshot([], { version: 4, discussionTopics: topics }) } });
    await connect(page);
    await page.locator('#topicsTab').click();
    await topicRow(page, 'a').locator('[data-topic-field="title"]').fill('');
    await topicMove(page, 'b', 'up').click();
    expect(await topicIds(page)).toEqual(['b', 'a']);
    await expect(topicRow(page, 'a').locator('[data-topic-field="title"]')).toHaveAttribute('aria-invalid', 'true');
    expect((await saved(page)).topicDrafts).toEqual([{ topicId: 'a', field: 'title', value: '' }]);
    await expect(page.locator('#githubStatusDetail')).toContainText('Fix invalid discussion fields before syncing');
    await expect(page.locator('#syncGithub')).toBeDisabled();
    expect(remote.writes).toHaveLength(0);
    await topicRow(page, 'a').locator('[data-topic-field="title"]').fill('Fixed title');
    await page.locator('#syncGithub').click();
    await expect(page.locator('#githubSyncState')).toHaveText('Synced');
    expect(remote.state.discussionTopics.map(item => item.id)).toEqual(['b', 'a']);
    expect(remote.state.discussionTopics.find(item => item.id === 'a').title).toBe('Fixed title');
  });

  test('browser backup failures are shown after reordering', async ({ page }) => {
    await boot(page, [], { state: { discussionTopics: [topic('a'), topic('b')] } });
    await page.locator('#topicsTab').click();
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key.includes('_recovery_')) throw new Error('Fixture storage quota exceeded');
        return original.call(this, key, value);
      };
    });
    await topicMove(page, 'b', 'up').click();
    expect(await topicIds(page)).toEqual(['b', 'a']);
    await expect(page.locator('#htmlSaveStatus')).toContainText('Browser backup failed: Fixture storage quota exceeded');
  });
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

  test('topic buttons work on touch without horizontal overflow', async ({ page }, testInfo) => {
    const { errors } = await boot(page, [], { state: { discussionTopics: [
      topic('a', { project: 'ALPHA' }), topic('b', { project: 'BETA' }),
    ] } });
    await page.locator('#topicsTab').click();
    const button = topicMove(page, 'a', 'down');
    const box = await button.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await button.tap();
    expect(await topicIds(page)).toEqual(['b', 'a']);
    await expect(topicMove(page, 'a', 'drag')).toBeFocused();
    await page.setViewportSize({ width: 320, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('mobile-topics.png'), fullPage: true });
  });
});
