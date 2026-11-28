import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer, get, request} from 'node:http';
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

async function setup(t, options, origin, assertCurrent = async () => {}) {
  const relay = new NativeVideoRelay(options);
  await relay.listen();
  t.after(() => relay.close());
  const lease = relay.add({origin, libraryId, ids: [42], assertCurrent});
  return {...lease, relay, url: lease.urls.get(42)};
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
  const {url} = await setup(t, {fetch: async () => {
    current = false;
    return new Response('private payload');
  }}, 'https://example.invalid', async () => current);
  const response = await fetch(url);
  assert.equal(response.status, 410);
  assert.equal(await response.text(), '');
  assert.equal((await fetch(url)).status, 404);
});

test('revokes a session when the same Server address returns an unproved library', async t => {
  const origin = await upstream(t, (req, res) => {
    assert.equal(req.headers[VIDEO_LIBRARY_HEADER], libraryId);
    res.writeHead(206, {[VIDEO_LIBRARY_HEADER]: 'replacement-library', 'content-range': 'bytes 0-2/3'});
    res.end('new');
  });
  const {url} = await setup(t, {}, origin);
  const response = await fetch(url, {headers: {range: 'bytes=0-'}});
  assert.equal(response.status, 410);
  assert.equal(await response.text(), '');
  assert.equal((await fetch(url)).status, 404);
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
