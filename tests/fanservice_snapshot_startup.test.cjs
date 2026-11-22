const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require(process.env.FANSERVICE_PLAYWRIGHT_MODULE || './browser/node_modules/playwright');

const root = path.resolve(__dirname, '../static/fanservice');
const library = 'startup-fixture';
const media = [
  {id: 1, type: 'image', url: '/fixture.gif', tags: ['slow', 'medium', 'succubus']},
  {id: 2, type: 'video', url: '/fixture.mp4', tags: ['fast', 'cum']},
];
const image = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json'};

test('ordinary startup freezes saved mixed media during a resolver outage and rejects a foreign library', async () => {
  const video = await fs.readFile(path.join(__dirname, 'fixtures/fanservice/resume.mp4'));
  let outcome = 'live', resolveCalls = 0;
  const server = http.createServer(async (req, res) => {
    const {pathname} = new URL(req.url, 'http://localhost');
    if (pathname === '/api/fanservice/v1/resolve') {
      resolveCalls++;
      if (outcome === 'unavailable') {
        res.writeHead(503, {'Content-Type': 'text/plain'}).end('Service unavailable');
        return;
      }
      res.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({
        library_id: outcome === 'foreign' ? 'other-library' : library, media,
      }));
      return;
    }
    if (pathname === '/fixture.gif' || pathname === '/fixture.mp4') {
      const isImage = pathname.endsWith('.gif');
      res.writeHead(200, {'Content-Type': isImage ? 'image/gif' : 'video/mp4'}).end(isImage ? image : video);
      return;
    }
    if (pathname === '/seed') {
      res.writeHead(200, {'Content-Type': 'text/html'}).end('<script src="/fanservice/store.js"></script>');
      return;
    }
    const file = path.resolve(root, pathname === '/fanservice/' ? 'index.html' : pathname.replace(/^\/fanservice\//, ''));
    if (pathname.startsWith('/fanservice/') && file.startsWith(root + path.sep)) {
      const body = await fs.readFile(file).catch(() => null);
      if (body) {
        res.writeHead(200, {'Content-Type': types[path.extname(file)] || 'application/octet-stream'}).end(body);
        return;
      }
    }
    res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({headless: true, executablePath: process.env.FANSERVICE_BROWSER_EXECUTABLE});
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/seed`);
    const snapshot = await page.evaluate(async ({library, media}) => {
      const store = FanserviceStore;
      const pack = {
        id: 'custom:startup-fixture', name: 'Startup fixture', library_id: library,
        device_id: store.device, owned: true, enabled: true,
        selection: {ids: media.map(item => item.id), rules: [], local_ids: []},
      };
      store.rememberLibrary(library);
      localStorage.setItem(`fanservice-profile-v1:${library}`, JSON.stringify({version: 1, unlock_points: 0, packs: [pack]}));
      return store.download(pack, {library_id: library, media}, location.origin, null);
    }, {library, media});

    const play = `${origin}/fanservice/play.html?library=${library}`;
    const start = page.getByRole('button', {name: 'Start', exact: true});
    const source = page.locator('#source');
    const waitForStatus = async pattern => {
      try {
        await page.locator('#status').filter({hasText: pattern}).waitFor({state: 'attached', timeout: 5000});
      } catch {
        assert.fail(`Expected ${pattern}, got ${await page.locator('#status').textContent()}. ${errors.join(' ')}`);
      }
    };
    const ready = () => waitForStatus(/^Ready\. Tap Start/);
    await page.goto(play);
    await ready();
    assert.match(await source.textContent(), /Live contents resolved · frozen/);
    assert.equal(await start.isEnabled(), true);

    outcome = 'foreign';
    await page.reload();
    await waitForStatus(/Server library identity changed/);
    assert.equal(await start.isDisabled(), true);
    assert.equal(await source.textContent(), '');

    outcome = 'unavailable';
    await page.reload();
    await ready();
    assert.match(await source.textContent(), /Server unavailable · saved snapshots frozen/);
    assert.equal(await start.isEnabled(), true);
    await start.click();
    const checkpoint = await page.evaluate(library => JSON.parse(localStorage.getItem(`fanservice-session-v1:${library}`)), library);
    assert.deepEqual(checkpoint.pinnedPacks, [snapshot.pack_id]);
    assert.deepEqual(checkpoint.media.map(({id, type, storage_key}) => ({id, type, storage_key})),
      snapshot.media.map(({id, type, storage_key}) => ({id, type, storage_key})));
    assert.ok(checkpoint.media.every(item => item.url.startsWith('blob:')));
    assert.equal(resolveCalls, 3);

    await page.goto(`${origin}/seed`);
    await page.evaluate(async library => {
      const key = `fanservice-session-v1:${library}`;
      const checkpoint = JSON.parse(localStorage.getItem(key));
      await Promise.all(checkpoint.pinnedPacks.map(pack => FanserviceStore.releaseSession(checkpoint.id + ':' + pack)));
      localStorage.removeItem(key);
      await navigator.serviceWorker.register('/fanservice/sw.js');
    }, library);
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration('/fanservice/'))?.active?.state === 'activated');
    outcome = 'live';
    await page.goto(play);
    await ready();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    assert.equal(resolveCalls, 4);
    await new Promise(resolve => server.close(resolve));
    await page.evaluate(() => { location.href += '&offline=1'; });
    await page.waitForURL(/offline=1$/);
    await ready();
    assert.match(await source.textContent(), /Server unavailable · saved snapshots frozen/);
    assert.equal(await start.isEnabled(), true);
    assert.equal(resolveCalls, 4, 'the offline shell must start without a resolver request reaching the fixture');
    assert.deepEqual(errors, []);
  } finally {
    try { await browser?.close(); } finally { if (server.listening) await new Promise(resolve => server.close(resolve)); }
  }
});
