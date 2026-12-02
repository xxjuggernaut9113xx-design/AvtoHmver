const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require(process.env.FANSERVICE_PLAYWRIGHT_MODULE || './browser/node_modules/playwright');

const root = path.resolve(__dirname, '../static/fanservice');
const origin = 'http://127.0.0.1:42182';
const library = 'media-recovery-fixture';
const tags = ['slow', 'medium', 'fast', 'succubus', 'cum'];
const live = [
  {id: 1, type: 'image', url: '/fixture/1.gif', tags},
  {id: 2, type: 'video', url: '/fixture/2.mp4', tags},
  {id: 3, type: 'image', url: '/fixture/3.gif', tags},
];
const saved = [...live, {id: 4, type: 'image', url: '/fixture/4.gif', tags}];
const image = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json'};

test('active session recovers the failed media ID and returns to the same frozen live selection', {timeout: 15000}, async () => {
  const video = await fs.readFile(path.join(__dirname, 'fixtures/fanservice/resume.mp4'));
  const browser = await chromium.launch({headless: true, executablePath: process.env.FANSERVICE_BROWSER_EXECUTABLE});
  const releaseDelayedProbe = Promise.withResolvers();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let available = true;
    let failedImageRequests = 0;
    let capabilityCalls = 0;
    let resolveCalls = 0;
    await page.route(`${origin}/**`, async route => {
      const {pathname} = new URL(route.request().url());
      if (pathname === '/api/fanservice/v1/capabilities') {
        if (++capabilityCalls === 1) await releaseDelayedProbe.promise;
        return route.fulfill({json: {library_id: library}});
      }
      if (pathname === '/api/fanservice/v1/resolve') {
        resolveCalls++;
        if (!available) return route.fulfill({status: 503, body: 'Service unavailable'});
        return route.fulfill({json: {library_id: library, media: live}});
      }
      if (pathname.startsWith('/fixture/')) {
        // Fail the next image, even if the previous video is still requesting data.
        if (!available && pathname === '/fixture/3.gif') {
          failedImageRequests++;
          return route.fulfill({status: 503, body: 'Service unavailable'});
        }
        const isImage = pathname.endsWith('.gif');
        return route.fulfill({body: isImage ? image : video, contentType: isImage ? 'image/gif' : 'video/mp4'});
      }
      if (pathname === '/seed') {
        return route.fulfill({contentType: 'text/html', body: '<script src="/fanservice/store.js"></script>'});
      }
      const file = path.resolve(root, pathname.replace(/^\/fanservice\//, ''));
      if (pathname.startsWith('/fanservice/') && file.startsWith(root + path.sep)) {
        const body = await fs.readFile(file).catch(() => null);
        if (body) return route.fulfill({body, contentType: types[path.extname(file)] || 'application/octet-stream'});
      }
      return route.fulfill({status: 404, body: ''});
    });
    await page.goto(`${origin}/seed`);
    await page.evaluate(async ({library, live, saved}) => {
      const store = FanserviceStore;
      const pack = {
        id: 'custom:media-recovery-fixture', name: 'Media recovery fixture', library_id: library,
        device_id: store.device, owned: true, enabled: true,
        selection: {ids: live.map(item => item.id), rules: [], local_ids: []},
      };
      store.rememberLibrary(library);
      localStorage.setItem(`fanservice-profile-v1:${library}`, JSON.stringify({version: 1, unlock_points: 0, packs: [pack]}));
      await store.download(pack, {library_id: library, media: saved}, location.origin, null);
    }, {library, live, saved});

    await page.addInitScript(() => { Math.random = () => 0; });
    await page.goto(`${origin}/fanservice/play.html?library=${library}`);
    const status = page.locator('#status');
    try {
      await status.filter({hasText: /^Ready\. Tap Start/}).waitFor({state: 'attached', timeout: 5000});
    } catch {
      assert.fail(`Player did not start. Status: ${await status.textContent()}. ${errors.join(' ')}`);
    }
    // Always draw from Slow so the real deck advances from image to video to image.
    await page.evaluate(() => { FanserviceMediaSelection.weightedEvents = rows => rows.find(row => row.eventCode === 0); });
    const checkpoint = () => page.evaluate(library => JSON.parse(localStorage.getItem(`fanservice-session-v1:${library}`)), library);
    const next = () => page.locator('#draw').evaluate(button => button.click());
    const source = page.locator('#source');
    await page.getByRole('button', {name: 'Start', exact: true}).click();
    await next();
    assert.equal((await checkpoint()).view.id, 2);
    assert.equal(await page.locator('#video').getAttribute('src'), `${origin}/fixture/2.mp4`);
    assert.match(await source.textContent(), /Live contents resolved · frozen/);

    available = false;
    await next();
    await page.waitForFunction(() => {
      const image = document.querySelector('#image');
      return currentMedia?.id === 3 && image.src.startsWith('blob:') && image.naturalWidth > 0;
    }, null, {timeout: 5000});
    assert.ok(failedImageRequests > 0);
    assert.equal((await checkpoint()).view.id, 3);
    assert.deepEqual((await checkpoint()).media.map(item => item.id), [1, 2, 3]);
    assert.match(await source.textContent(), /Server media unavailable · playing saved snapshot/);

    available = true;
    await Promise.all([page.waitForRequest(request => request.url().endsWith('/capabilities'), {timeout: 5000}), next()]);
    assert.equal((await checkpoint()).view.id, 1);
    assert.match(await page.locator('#image').getAttribute('src'), /^blob:/);
    await next();
    await page.waitForFunction(expected => currentMedia?.id === 2 && document.querySelector('#video').src === expected,
      `${origin}/fixture/2.mp4`, {timeout: 5000});
    assert.match(await source.textContent(), /Server reconnected · playing frozen live media/);
    assert.match(await status.textContent(), /Server reconnected\. Live media resumed\./);
    const lateReply = page.waitForResponse(response => response.url().endsWith('/capabilities'), {timeout: 5000});
    releaseDelayedProbe.resolve();
    await (await lateReply).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => currentMedia.id), 2);
    assert.equal((await checkpoint()).view.id, 2, 'a late reply for the previous draw must not replace the current video');
    assert.equal(await page.locator('#video').getAttribute('src'), `${origin}/fixture/2.mp4`);
    assert.equal(capabilityCalls, 2);
    assert.equal(resolveCalls, 1, 'reconnection must not resolve or replace frozen membership');
    assert.deepEqual((await checkpoint()).media.map(item => item.id), [1, 2, 3]);
    assert.deepEqual(errors, []);
  } finally {
    releaseDelayedProbe.resolve();
    await browser.close();
  }
});
