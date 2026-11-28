import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const mediaHeaders = [
  'accept-ranges', 'content-length', 'content-range', 'content-type',
  'etag', 'last-modified',
];
const maxLeaseRequests = 16;
export const VIDEO_LIBRARY_HEADER = 'x-avtohmver-library-id';

function streamOrigin(value) {
  const url = new URL(value);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.href !== url.origin + '/' || url.username || url.password ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && loopback))) {
    throw new Error('Invalid native video relay origin.');
  }
  return url.origin;
}

function validRange(range) {
  const match = /^bytes=(\d{0,20})-(\d{0,20})$/i.exec(range);
  if (!match) return false;
  const [, first, last] = match;
  return first ? !last || BigInt(first) <= BigInt(last) : !!last && BigInt(last) > 0n;
}

function fail(response, status) {
  if (response.destroyed || response.writableEnded) return;
  if (response.headersSent) response.destroy();
  else response.writeHead(status, {'cache-control': 'no-store'}).end();
}

export class NativeVideoRelay {
  #server;
  #starting;
  #closing;
  #origin;
  #leases = new Map();
  #fetch;
  #checkIntervalMs;
  #headerTimeoutMs;

  constructor({fetch = globalThis.fetch, checkIntervalMs = 250, headerTimeoutMs = 15000} = {}) {
    this.#fetch = fetch;
    this.#checkIntervalMs = checkIntervalMs;
    this.#headerTimeoutMs = headerTimeoutMs;
  }

  async listen() {
    if (this.#closing) await this.#closing;
    if (this.#starting) return this.#starting;
    if (this.#origin) return this.#origin;
    const server = createServer((request, response) => {
      void this.#handle(request, response).catch(() => fail(response, 502));
    });
    this.#starting = new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        server.removeListener('error', reject);
        this.#server = server;
        this.#origin = 'http://127.0.0.1:' + server.address().port;
        resolve(this.#origin);
      });
    });
    try {
      return await this.#starting;
    } finally {
      this.#starting = undefined;
    }
  }

  add({origin, libraryId, ids, assertCurrent}) {
    if (!this.#origin || this.#closing) throw new Error('Native video relay is not listening.');
    origin = streamOrigin(origin);
    const allowed = new Set(ids);
    if (!allowed.size || [...allowed].some(id => !Number.isSafeInteger(id) || id <= 0) ||
        typeof libraryId !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(libraryId) ||
        typeof assertCurrent !== 'function') {
      throw new Error('Invalid native video relay lease.');
    }
    const token = randomBytes(24).toString('hex');
    const lease = {
      allowed, origin, libraryId, assertCurrent, pendingGuard: undefined, operations: new Set(),
      revoked: false, monitor: undefined,
      revoke: () => {
        lease.revoked = true;
        this.#leases.delete(token);
        clearInterval(lease.monitor);
        for (const operation of lease.operations) operation.abort(410);
      },
    };
    this.#leases.set(token, lease);
    const urls = new Map([...allowed].map(id => [id, this.#origin + '/' + token + '/' + id]));
    return {urls, revoke: lease.revoke};
  }

  #check(lease) {
    if (lease.revoked) return Promise.resolve(false);
    lease.pendingGuard ??= (async () => {
      try {
        if (await lease.assertCurrent() === false) lease.revoke();
      } catch {
        lease.revoke();
      }
      return !lease.revoked;
    })().finally(() => {
      lease.pendingGuard = undefined;
    });
    return lease.pendingGuard;
  }

  async #handle(request, response) {
    if (request.headers.host !== this.#origin?.slice('http://'.length)) return fail(response, 400);
    const route = /^\/([a-f0-9]{48})\/([1-9]\d{0,15})$/.exec(request.url);
    const lease = route && this.#leases.get(route[1]);
    const id = route && Number(route[2]);
    if (!lease?.allowed.has(id)) return fail(response, 404);
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.setHeader('allow', 'GET, HEAD');
      return fail(response, 405);
    }
    const range = request.headers.range;
    if (range !== undefined && (request.headersDistinct.range.length !== 1 || !validRange(range))) {
      return fail(response, 400);
    }
    if (lease.operations.size >= maxLeaseRequests) return fail(response, 503);

    const controller = new AbortController();
    const {signal} = controller;
    let timer;
    const release = () => {
      clearTimeout(timer);
      lease.operations.delete(controller);
      if (!lease.operations.size) {
        clearInterval(lease.monitor);
        lease.monitor = undefined;
      }
    };
    const disconnect = () => controller.abort();
    const abort = () => {
      release();
      if (typeof signal.reason === 'number') fail(response, signal.reason);
    };
    signal.addEventListener('abort', abort, {once: true});
    response.once('close', disconnect);
    lease.operations.add(controller);
    lease.monitor ??= setInterval(() => void this.#check(lease), this.#checkIntervalMs);

    let upstream;
    try {
      if (!await this.#check(lease) || signal.aborted) return;
      const url = new URL('/api/media/' + id + '/stream', lease.origin);
      const headers = {'accept-encoding': 'identity', [VIDEO_LIBRARY_HEADER]: lease.libraryId};
      if (range !== undefined) headers.range = range;
      timer = setTimeout(() => controller.abort(504), this.#headerTimeoutMs);
      upstream = await this.#fetch(url, {method: request.method, headers, redirect: 'error', signal});
      clearTimeout(timer);
      if (lease.pendingGuard) await lease.pendingGuard;
      if (!await this.#check(lease) || signal.aborted) return;
      if (upstream.status === 412) {
        lease.revoke();
        return;
      }
      if (upstream.redirected || (upstream.url && upstream.url !== url.href) ||
          ![200, 206, 416].includes(upstream.status) ||
          ![null, 'identity'].includes(upstream.headers.get('content-encoding'))) {
        return fail(response, 502);
      }
      if (upstream.headers.get(VIDEO_LIBRARY_HEADER) !== lease.libraryId) {
        lease.revoke();
        return;
      }
      for (const name of mediaHeaders) {
        const value = upstream.headers.get(name);
        if (value !== null) response.setHeader(name, value);
      }
      response.writeHead(upstream.status, {'cache-control': 'no-store'});
      if (request.method === 'HEAD' || !upstream.body) response.end();
      else await pipeline(Readable.fromWeb(upstream.body), response, {signal});
    } catch {
      if (!signal.aborted) fail(response, 502);
    } finally {
      release();
      response.removeListener('close', disconnect);
      signal.removeEventListener('abort', abort);
      if (upstream?.body && !upstream.body.locked) void upstream.body.cancel().catch(() => {});
    }
  }

  async close() {
    if (this.#closing) return this.#closing;
    this.#closing = (async () => {
      if (this.#starting) await this.#starting.catch(() => {});
      for (const lease of this.#leases.values()) lease.revoke();
      const server = this.#server;
      this.#origin = undefined;
      this.#server = undefined;
      if (!server) return;
      const closed = new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
      server.closeAllConnections();
      await closed;
    })();
    try {
      await this.#closing;
    } finally {
      this.#closing = undefined;
    }
  }
}
