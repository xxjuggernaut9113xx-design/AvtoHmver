import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer, get, request} from 'node:http';
import {lstat, mkdtemp, rename, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {NativeVideoRelay, VIDEO_LIBRARY_HEADER} from './video-relay.mjs';

const libraryId = 'fixture-library';

async function upstream(t, handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });
  return 'http://127.0.0.1:' + server.address().port;
}

async function setup(t, options, origin, assertCurrent = async () => {}, snapshot) {
  const relay = new NativeVideoRelay(options);
  await relay.listen();
  t.after(() => relay.close());
  const lease = relay.add({origin, libraryId, ids: [42], assertCurrent, snapshot});
  return {...lease, relay, url: lease.urls.get(42)};
}

async function snapshotFixture(t, contents = 'offline-video') {
  const directory = await mkdtemp(join(tmpdir(), 'video-relay-'));
  const path = join(directory, '42.mp4');
  await writeFile(path, contents);
  t.after(() => rm(directory, {recursive: true, force: true}));
  return new Map([[42, {path, bytes: Buffer.byteLength(contents), contentType: 'video/mp4', identity: await lstat(path, {bigint:true})}]]);
}

test('streams fixed media ranges and forwards only selected headers', async t => {
  const requests = [];
  const origin = await upstream(t, (req, res) => {
    assert.equal(req.headers[VIDEO_LIBRARY_HEADER], libraryId);
    res.setHeader(VIDEO_LIBRARY_HEADER, libraryId);
    requests.push([req.method, req.url, req.headers.range, req.headers.cookie]);
    if (req.headers.range === 'bytes=99-') {
      res.writeHead(416, {'content-range': 'bytes */7'}).end();
      return;
    }
    const headers = {
      'accept-ranges': 'bytes', 'content-range': 'bytes 2-4/7', 'content-length': '3',
      'content-type': 'video/mp4', 'set-cookie': 'secret=1', 'x-server-only': 'secret',
    };
    res.writeHead(206, headers).end(req.method === 'HEAD' ? undefined : '234');
  });
  const {url} = await setup(t, {}, origin);
  for (const method of ['GET', 'HEAD']) {
    const response = await fetch(url, {method, headers: {range: 'bytes=2-4', cookie: 'private=1'}});
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), 'bytes 2-4/7');
    assert.equal(response.headers.get('content-length'), '3');
    assert.equal(response.headers.get('content-type'), 'video/mp4');
    assert.equal(response.headers.get('accept-ranges'), 'bytes');
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(response.headers.get('x-server-only'), null);
    assert.equal(response.headers.get(VIDEO_LIBRARY_HEADER), null);
    assert.equal(await response.text(), method === 'HEAD' ? '' : '234');
  }
  const unsatisfiable = await fetch(url, {headers: {range: 'bytes=99-'}});
  assert.equal(unsatisfiable.status, 416);
  assert.equal(unsatisfiable.headers.get('content-range'), 'bytes */7');
  await unsatisfiable.text();
  assert.deepEqual(requests, [
    ['GET', '/api/media/42/stream', 'bytes=2-4', undefined],
    ['HEAD', '/api/media/42/stream', 'bytes=2-4', undefined],
    ['GET', '/api/media/42/stream', 'bytes=99-', undefined],
  ]);
});

test('rejects unknown routes and invalid methods and ranges before contacting the Server', async t => {
  let calls = 0;
  const {url, revoke, relay} = await setup(t, {fetch: async () => {
    calls++;
    return new Response();
  }}, 'https://example.invalid');
  assert.throws(() => relay.add({origin: 'http://example.invalid', libraryId, ids: [42], assertCurrent() {}}));
  assert.throws(() => relay.add({origin: 'https://example.invalid/media', libraryId, ids: [42], assertCurrent() {}}));
  for (const bad of [url + '?x=1', url + '/', url.replace(/42$/, '43'),
    url.replace(/42$/, '%34%32'), new URL('/42', url)]) {
    assert.equal((await fetch(bad)).status, 404);
  }
  assert.equal((await fetch(url, {method: 'POST'})).status, 405);
  for (const range of ['bytes=0-1,3-4', 'bytes=a-b', 'bytes=1-0', 'bytes=-', 'bytes=-0', 'items=1-2']) {
    assert.equal((await fetch(url, {headers: {range}})).status, 400);
  }
  const [duplicate] = await once(request(url, {headers: ['Range', 'bytes=1-2', 'Range', 'bytes=3-4']}).end(), 'response');
  duplicate.resume();
  assert.equal(duplicate.statusCode, 400);
  revoke();
  revoke();
  assert.equal((await fetch(url)).status, 404);
  assert.equal(calls, 0);
});

test('rejects upstream redirects and expires a delayed response before its headers', async t => {
  let redirected = false;
  const origin = await upstream(t, (req, res) => {
    if (req.url === '/outside') redirected = true;
    res.writeHead(302, {location: '/outside'}).end();
  });
  const {url} = await setup(t, {}, origin);
  assert.equal((await fetch(url)).status, 502);
  assert.equal(redirected, false);

  let signal;
  let finish;
  const delayed = await setup(t, {headerTimeoutMs: 30, fetch: (_, options) => {
    signal = options.signal;
    return new Promise(resolve => { finish = resolve; });
  }}, origin);
  assert.equal((await fetch(delayed.url)).status, 504);
  assert.equal(signal.aborted, true);
  finish(new Response('late'));
});

test('rechecks identity after headers before exposing an upstream body', async t => {
  let current = true;
  const reasons = [];
  const {url} = await setup(t, {onLeaseRevoked: reason => reasons.push(reason), fetch: async () => {
    current = false;
    return new Response('private payload');
  }}, 'https://example.invalid', async () => current);
  const response = await fetch(url);
  assert.equal(response.status, 410);
  assert.equal(await response.text(), '');
  assert.equal((await fetch(url)).status, 404);
  assert.deepEqual(reasons, ['request-authorization-rejected']);
});

test('revokes a session when the same Server address returns an unproved library', async t => {
  const origin = await upstream(t, (req, res) => {
    assert.equal(req.headers[VIDEO_LIBRARY_HEADER], libraryId);
    res.writeHead(206, {[VIDEO_LIBRARY_HEADER]: 'replacement-library', 'content-range': 'bytes 0-2/3'});
    res.end('new');
  });
  const reasons = [];
  const {url} = await setup(t, {onLeaseRevoked: reason => reasons.push(reason)}, origin);
  const response = await fetch(url, {headers: {range: 'bytes=0-'}});
  assert.equal(response.status, 410);
  assert.equal(await response.text(), '');
  assert.equal((await fetch(url)).status, 404);
  assert.deepEqual(reasons, ['server-library-mismatch']);
});

test('a replacement library cannot select a saved snapshot through its error response', async t => {
  const origin = await upstream(t, (req, res) => {
    res.writeHead(503, {[VIDEO_LIBRARY_HEADER]: 'different-library'}).end();
  });
  const snapshot = await snapshotFixture(t);
  const {url} = await setup(t, {}, origin, async () => {}, snapshot);
  assert.equal((await fetch(url + '/open/1')).status, 410);
  assert.equal((await fetch(url + '/open/2')).status, 404);
});

test('admits parallel decoder opens that arrive out of order and rejects expired or rebound sequences', async t => {
  let online = false;
  const origin = await upstream(t, (req, res) => {
    if (!online) return res.writeHead(503).end();
    res.writeHead(200, {[VIDEO_LIBRARY_HEADER]: libraryId}).end('live');
  });
  const relay = new NativeVideoRelay();
  await relay.listen();
  t.after(() => relay.close());
  const lease = relay.add({origin, libraryId, ids: [42, 43], assertCurrent() {}, snapshot: await snapshotFixture(t)});
  const first = lease.urls.get(42);
  const second = lease.urls.get(43);
  assert.equal(await (await fetch(first + '/open/4')).text(), 'offline-video');
  online = true;
  assert.equal(await (await fetch(second + '/open/3')).text(), 'live');
  assert.equal((await fetch(second + '/open/4')).status, 404);
  assert.equal(await (await fetch(first + '/open/4')).text(), 'offline-video');
  assert.equal(await (await fetch(second + '/open/260')).text(), 'live');
  assert.equal((await fetch(first + '/open/4')).status, 410);
});

test('uses the snapshot when the Server disconnects before headers', async t => {
  const origin = await upstream(t, req => req.socket.destroy());
  const {url} = await setup(t, {}, origin, undefined, await snapshotFixture(t));
  const response = await fetch(url + '/open/1');
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'offline-video');
});

test('does not use the snapshot on a TLS identity error', async t => {
  const {url} = await setup(t, {fetch: async () => {
    const cause = Object.assign(new Error('wrong certificate'), {code: 'ERR_TLS_CERT_ALTNAME_INVALID'});
    throw new TypeError('fetch failed', {cause});
  }}, 'https://example.invalid', undefined, await snapshotFixture(t));
  assert.equal((await fetch(url + '/open/1')).status, 502);
});

test('pins an offline snapshot for one open and retries live on the next open', async t => {
  let available = false;
  let calls = 0;
  const origin = await upstream(t, (req, res) => {
    calls++;
    if (!available) return res.writeHead(503).end();
    res.writeHead(206, {
      [VIDEO_LIBRARY_HEADER]: libraryId, 'content-range': 'bytes 2-4/10',
      'content-length': '3', 'content-type': 'video/mp4',
    }).end('234');
  });
  const snapshot = await snapshotFixture(t, '0123456789');
  const {url} = await setup(t, {}, origin, async () => {}, snapshot);

  const first = await fetch(url + '/open/1', {headers: {range: 'bytes=2-4'}});
  assert.equal(first.status, 206);
  assert.equal(first.headers.get('x-fanservice-source'), 'offline');
  assert.equal(first.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(await first.text(), '234');

  available = true;
  const sameOpen = await fetch(url + '/open/1', {headers: {range: 'bytes=5-7'}});
  assert.equal(sameOpen.headers.get('x-fanservice-source'), 'offline');
  assert.equal(await sameOpen.text(), '567');
  assert.equal(calls, 1, 'a pinned offline open must not probe or mix in live bytes');

  const nextOpen = await fetch(url + '/open/2', {headers: {range: 'bytes=2-4'}});
  assert.equal(nextOpen.headers.get('x-fanservice-source'), 'live');
  assert.equal(await nextOpen.text(), '234');
  assert.equal(calls, 2);
});

test('a stalled range on an older decoder open no longer controls the waiting notice', async t => {
  const firstRange = Promise.withResolvers();
  const resumedRange = Promise.withResolvers();
  const ranges = new Map([
    ['bytes=0-3', firstRange],
    ['bytes=4-7', resumedRange],
  ]);
  const origin = await upstream(t, (req, res) => {
    const finish = () => res.writeHead(200, {[VIDEO_LIBRARY_HEADER]: libraryId}).end('live');
    const blocked = ranges.get(req.headers.range);
    if (blocked) blocked.resolve(finish);
    else finish();
  });
  const {url, isWaitingForServer} = await setup(t, {waitNoticeMs: 0}, origin);
  const older = fetch(url + '/open/1', {headers: {range: 'bytes=0-3'}});
  const finishOlder = await firstRange.promise;
  try {
    assert.equal(isWaitingForServer(), true);
    const next = await fetch(url + '/open/2');
    assert.equal(await next.text(), 'live');
    assert.equal(isWaitingForServer(), false);

    const sameOpen = fetch(url + '/open/2', {headers: {range: 'bytes=4-7'}});
    const finishCurrent = await resumedRange.promise;
    try {
      assert.equal(isWaitingForServer(), true);
    } finally {
      finishCurrent();
      assert.equal(await (await sameOpen).text(), 'live');
    }
    assert.equal(isWaitingForServer(), false);
  } finally {
    finishOlder();
    assert.equal(await (await older).text(), 'live');
  }
});

test('a disconnected live open stops probing and only a fresh open can change its source', {timeout: 3000}, async t => {
  let reachable = true;
  let attempts = 0;
  let authorizationChecks = 0;
  const origin = await upstream(t, (req, res) => {
    res.writeHead(200, {[VIDEO_LIBRARY_HEADER]: libraryId}).end('live');
  });
  const fetchUpstream = (url, options) => {
    attempts++;
    if (reachable) return fetch(url, options);
    throw Object.assign(new Error('Server exited'), {code: 'ECONNREFUSED'});
  };
  const snapshot = await snapshotFixture(t);
  const {url} = await setup(t, {fetch: fetchUpstream}, origin, async () => { authorizationChecks++; }, snapshot);
  assert.equal(await (await fetch(url + '/open/1')).text(), 'live');
  reachable = false;
  assert.equal((await fetch(url + '/open/1')).status, 502);
  const checksAfterFailure = authorizationChecks;
  for (let i = 0; i < 12; i++) {
    const repeated = await fetch(url + '/open/1');
    assert.equal(repeated.status, 410);
    assert.equal(await repeated.text(), '');
  }
  assert.equal(authorizationChecks, checksAfterFailure, 'retired opens must not recheck live game state');
  assert.equal(attempts, 2);
  assert.equal((await fetch(url)).status, 502);
  assert.equal(await (await fetch(url + '/open/2')).text(), 'offline-video');
  reachable = true;
  assert.equal((await fetch(url + '/open/1')).status, 410);
  assert.equal(await (await fetch(url + '/open/3')).text(), 'live');
});

test('serves offline HEAD and suffix ranges but keeps legacy URLs live-only', async t => {
  const origin = await upstream(t, (req, res) => res.writeHead(404).end());
  const snapshot = await snapshotFixture(t, '0123456789');
  const {url} = await setup(t, {}, origin, async () => {}, snapshot);
  assert.equal((await fetch(url)).status, 502);

  const head = await fetch(url + '/open/1', {method: 'HEAD', headers: {range: 'bytes=-3'}});
  assert.equal(head.status, 206);
  assert.equal(head.headers.get('content-range'), 'bytes 7-9/10');
  assert.equal(head.headers.get('content-length'), '3');
  assert.equal(await head.text(), '');
  const unsatisfiable = await fetch(url + '/open/1', {headers: {range: 'bytes=10-'}});
  assert.equal(unsatisfiable.status, 416);
  assert.equal(unsatisfiable.headers.get('content-range'), 'bytes */10');
});

test('rejects a replaced saved file before sending headers and recovers on a fresh live open', async t => {
  let offline = true;
  const origin = await upstream(t, (req, res) => {
    if (offline) return res.writeHead(503).end();
    res.writeHead(200, {[VIDEO_LIBRARY_HEADER]: libraryId}).end('current video');
  });
  const snapshot = await snapshotFixture(t, '0123456789');
  const {url} = await setup(t, {}, origin, async () => {}, snapshot);
  const firstOpen = url + '/open/1';
  assert.equal(await (await fetch(firstOpen)).text(), '0123456789');
  const file = snapshot.get(42).path;
  await rename(file, file + '.original');
  await writeFile(file, 'abcdefghij');
  const rejected = await fetch(firstOpen, {headers: {range: 'bytes=2-4'}});
  assert.equal(rejected.status, 502);
  assert.equal(rejected.headers.get('x-fanservice-source'), null);
  assert.equal(await rejected.text(), '');
  assert.equal((await fetch(firstOpen)).status, 410);
  const head = await fetch(url + '/open/2', {method: 'HEAD'});
  assert.equal(head.status, 502);
  assert.equal(head.headers.get('x-fanservice-source'), null);
  offline = false;
  assert.equal(await (await fetch(url + '/open/3')).text(), 'current video');
});

test('uses the saved video when a fresh Server response stalls before its first byte', {timeout: 3000}, async t => {
  let stalled = true;
  let requests = 0;
  const headersSent = Promise.withResolvers();
  const origin = await upstream(t, (_, response) => {
    requests++;
    response.writeHead(206, {[VIDEO_LIBRARY_HEADER]: libraryId,
      'content-range': 'bytes 0-7/8', 'content-length': '8'});
    if (stalled) {
      response.flushHeaders();
      headersSent.resolve();
    }
    else response.end('01234567');
  });
  const snapshot = await snapshotFixture(t, 'abcdefgh');
  const {url, isUsingSnapshot, hasRecentlyReconnected} =
    await setup(t, {bodyIdleTimeoutMs: 100}, origin, async () => {}, snapshot);
  const headers = {range: 'bytes=0-'};
  const first = fetch(url + '/open/1', {headers});
  await headersSent.promise;
  const [saved, parallel] = await Promise.all([
    first, fetch(url + '/open/1', {headers: {range: 'bytes=2-4'}}),
  ]);
  assert.equal(saved.status, 206);
  assert.equal(saved.headers.get('x-fanservice-source'), 'offline');
  assert.equal(await saved.text(), 'abcdefgh');
  assert.equal(parallel.headers.get('x-fanservice-source'), 'offline');
  assert.equal(await parallel.text(), 'cde');
  assert.equal(requests, 1);
  assert.equal(isUsingSnapshot(), true);

  stalled = false;
  assert.equal(await (await fetch(url + '/open/1', {headers})).text(), 'abcdefgh');
  const recovered = await fetch(url + '/open/2', {headers});
  assert.equal(recovered.headers.get('x-fanservice-source'), 'live');
  assert.equal(await recovered.text(), '01234567');
  assert.equal(hasRecentlyReconnected(), true);
});

test('closes a stalled Server body without mixing bytes and lets the next open recover', {timeout: 3000}, async t => {
  let stalled = true;
  let attempts = 0;
  const serverClosed = Promise.withResolvers();
  const origin = await upstream(t, (req, res) => {
    attempts++;
    if (stalled && attempts > 1) return res.writeHead(503).end();
    res.writeHead(206, {[VIDEO_LIBRARY_HEADER]: libraryId,
      'content-range': 'bytes 0-7/8', 'content-length': '8'});
    if (stalled) {
      res.once('close', serverClosed.resolve);
      res.write('0123');
    } else res.end('01234567');
  });
  const snapshot = await snapshotFixture(t, 'abcdefgh');
  const {url} = await setup(t, {bodyIdleTimeoutMs: 100}, origin, async () => {}, snapshot);
  const [response] = await once(get(url + '/open/1', {headers: {range: 'bytes=0-'}}), 'response');
  const chunks = [];
  response.on('data', chunk => chunks.push(chunk));
  await Promise.all([new Promise(resolve => response.once('close', resolve)), serverClosed.promise]);
  assert.equal(response.statusCode, 206);
  assert.equal(response.headers['x-fanservice-source'], 'live');
  assert.equal(response.complete, false);
  assert.equal(Buffer.concat(chunks).toString(), '0123');
  assert.equal((await fetch(url + '/open/1', {headers: {range: 'bytes=4-'}})).status, 410);
  assert.equal(attempts, 1);

  const saved = await fetch(url + '/open/2', {headers: {range: 'bytes=0-'}});
  assert.equal(saved.headers.get('x-fanservice-source'), 'offline');
  assert.equal(await saved.text(), 'abcdefgh');

  stalled = false;
  const recovered = await fetch(url + '/open/3', {headers: {range: 'bytes=0-'}});
  assert.equal(recovered.headers.get('x-fanservice-source'), 'live');
  assert.equal(await recovered.text(), '01234567');
});

for (const ending of ['revoke', 'stale', 'close']) {
  test('cancels an active local stream on ' + ending, {timeout: 3000}, async t => {
    let signal;
    let current = true;
    let activeGuards = 0;
    let maxGuards = 0;
    let cancelled;
    const upstreamCancelled = new Promise(resolve => { cancelled = resolve; });
    const {url, revoke, relay} = await setup(t, {
      checkIntervalMs: 5,
      headerTimeoutMs: 100,
      fetch: async (_, options) => {
        signal = options.signal;
        const body = new ReadableStream({
          start(controller) { controller.enqueue(Buffer.from('0123')); },
          cancel() { cancelled(); },
        });
        return new Response(body, {
          status: 206, headers: {'content-range': 'bytes 0-7/8', [VIDEO_LIBRARY_HEADER]: libraryId},
        });
      },
    }, 'https://example.invalid', async () => {
      activeGuards++;
      maxGuards = Math.max(maxGuards, activeGuards);
      await delay(15);
      activeGuards--;
      if (!current) throw new Error('stale identity');
    });
    const [response] = await once(get(url, {headers: {range: 'bytes=0-'}}), 'response');
    const [chunk] = await once(response, 'data');
    assert.equal(chunk.toString(), '0123');
    await delay(110);
    assert.equal(signal.aborted, false);
    const closed = new Promise(resolve => response.once('close', resolve));
    if (ending === 'revoke') revoke();
    if (ending === 'stale') current = false;
    if (ending === 'close') await relay.close();
    await Promise.all([closed, upstreamCancelled]);
    assert.equal(response.complete, false);
    assert.equal(signal.aborted, true);
    assert.equal(maxGuards, 1);
    if (ending === 'close') await assert.rejects(fetch(url));
    else assert.equal((await fetch(url)).status, 404);
  });
}
