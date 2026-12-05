import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {pipeline} from 'node:stream/promises';
import {MEDIA_LIBRARY_HEADER as VIDEO_LIBRARY_HEADER, openSnapshotFile} from './companion-store.mjs';

const mediaHeaders = [
  'accept-ranges', 'content-length', 'content-range', 'content-type',
  'etag', 'last-modified',
];
const maxLeaseRequests = 16;
const maxOpenSelections = 256;
const outageCodes = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'EHOSTUNREACH', 'ENETUNREACH',
  'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET',
]);
export {VIDEO_LIBRARY_HEADER};

export function isVideoNetworkOutage(error) {
  return outageCodes.has(error?.cause?.code ?? error?.code);
}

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

async function readFirstLiveChunk(reader, signal, timeoutMs, setWaiting) {
  let timedOut = false;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  const timer = setTimeout(() => { timedOut = true; cancel(); }, timeoutMs);
  signal.addEventListener('abort', cancel, {once: true});
  setWaiting(true);
  try {
    const chunk = await reader.read();
    return timedOut ? null : chunk;
  } catch (error) {
    if (timedOut || isVideoNetworkOutage(error)) return null;
    throw error;
  } finally {
    clearTimeout(timer);
    setWaiting(false);
    signal.removeEventListener('abort', cancel);
  }
}

async function* readLiveBody(reader, chunk, controller, timeoutMs, setWaiting, onFirstChunk, onUpstreamFailure) {
  const {signal} = controller;
  const cancel = () => { void reader.cancel(signal.reason).catch(() => {}); };
  signal.addEventListener('abort', cancel, {once: true});
  try {
    while (!signal.aborted) {
      if (chunk === undefined) {
        // A slow consumer can pause the pipeline between reads. Only time a
        // read that is actually waiting for data from the Server.
        const timer = setTimeout(() => {
          onUpstreamFailure?.();
          controller.abort(504);
        }, timeoutMs);
        setWaiting(true);
        try { chunk = await reader.read(); }
        catch (error) {
          if (!signal.aborted) onUpstreamFailure?.();
          throw error;
        }
        finally { clearTimeout(timer); setWaiting(false); }
      }
      if (chunk.done || signal.aborted) return;
      onFirstChunk?.();
      onFirstChunk = undefined;
      yield chunk.value;
      chunk = undefined;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
  }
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
  #bodyIdleTimeoutMs;
  #waitNoticeMs;
  #onLeaseRevoked;

  constructor({fetch = globalThis.fetch, checkIntervalMs = 250, headerTimeoutMs = 15000,
    bodyIdleTimeoutMs = 15000, waitNoticeMs = 750, onLeaseRevoked} = {}) {
    this.#fetch = fetch;
    this.#checkIntervalMs = checkIntervalMs;
    this.#headerTimeoutMs = headerTimeoutMs;
    this.#bodyIdleTimeoutMs = bodyIdleTimeoutMs;
    this.#waitNoticeMs = waitNoticeMs;
    this.#onLeaseRevoked = onLeaseRevoked;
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

  add({origin, libraryId, ids, assertCurrent, snapshot = new Map()}) {
    if (!this.#origin || this.#closing) throw new Error('Native video relay is not listening.');
    origin = streamOrigin(origin);
    const allowed = new Set(ids);
    if (!allowed.size || [...allowed].some(id => !Number.isSafeInteger(id) || id <= 0) ||
        typeof libraryId !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(libraryId) ||
        typeof assertCurrent !== 'function' || !(snapshot instanceof Map) ||
        [...snapshot].some(([id, item]) => !allowed.has(id) || !item ||
          typeof item.path !== 'string' || !Number.isSafeInteger(item.bytes) || item.bytes <= 0 ||
          item.identity?.size !== BigInt(item.bytes) ||
          typeof item.contentType !== 'string' || !item.contentType || /[\r\n]/.test(item.contentType))) {
      throw new Error('Invalid native video relay lease.');
    }
    const token = randomBytes(24).toString('hex');
    const lease = {
      allowed, origin, libraryId, assertCurrent, pendingGuard: undefined, operations: new Set(),
      revoked: false, monitor: undefined, snapshot, openSelections: new Map(), openHighWater: 0,
      upstreamWaits: new Map(),
      revoke: (reason = 'owner-revoked') => {
        if (lease.revoked) return;
        lease.revoked = true;
        this.#leases.delete(token);
        clearInterval(lease.monitor);
        for (const operation of lease.operations) operation.abort(410);
        try { this.#onLeaseRevoked?.(reason); } catch { /* Diagnostics never change authorization. */ }
      },
    };
    this.#leases.set(token, lease);
    const urls = new Map([...allowed].map(id => [id, this.#origin + '/' + token + '/' + id]));
    return {urls, revoke: lease.revoke, get revoked() { return lease.revoked; },
      isWaitingForServer: () => {
        const now = performance.now();
        const current = lease.lastServedSequence ?? 0;
        return !lease.revoked && [...lease.upstreamWaits.values()].some(({started, sequence}) =>
          sequence >= current && now - started >= this.#waitNoticeMs);
      },
      isUsingSnapshot: () => !lease.revoked && lease.lastServedSource === 'offline',
      hasRecentlyReconnected: () => !lease.revoked && performance.now() < lease.reconnectedUntil,
    };
  }

  #noteSource(lease, sequence, source) {
    if (lease.revoked || sequence <= (lease.lastServedSequence ?? 0)) return;
    if (source === 'live' && lease.lastServedSource === 'offline') {
      lease.reconnectedUntil = performance.now() + 3000;
    } else if (source === 'offline') {
      lease.reconnectedUntil = 0;
    }
    lease.lastServedSequence = sequence;
    lease.lastServedSource = source;
  }

  #check(lease) {
    if (lease.revoked) return Promise.resolve(false);
    lease.pendingGuard ??= (async () => {
      try {
        const current = await lease.assertCurrent();
        if (current === null) {
          // Keep the lease briefly, but require a fresh heartbeat for media.
          for (const operation of lease.operations) operation.abort(503);
          return false;
        }
        if (current === false) lease.revoke('request-authorization-rejected');
      } catch {
        lease.revoke('request-authorization-error');
      }
      return !lease.revoked;
    })().finally(() => {
      lease.pendingGuard = undefined;
    });
    return lease.pendingGuard;
  }

  async #handle(request, response) {
    if (request.headers.host !== this.#origin?.slice('http://'.length)) return fail(response, 400);
    const route = /^\/([a-f0-9]{48})\/([1-9]\d{0,15})(?:\/open\/([1-9]\d{0,15}))?$/.exec(request.url);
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
    const openSequence = route[3] === undefined ? undefined : Number(route[3]);
    if (openSequence !== undefined && !Number.isSafeInteger(openSequence)) return fail(response, 404);
    if (openSequence !== undefined) {
      const known = lease.openSelections.get(openSequence);
      if (known && known.id !== id) return fail(response, 404);
      // A failed or expired decoder open cannot serve bytes. Reject repeats
      // without allocating another operation or rereading the game heartbeat.
      if (known?.source === 'failed' || (!known && openSequence <= lease.openHighWater - maxOpenSelections)) {
        return fail(response, 410);
      }
    }
    if (lease.operations.size >= maxLeaseRequests) return fail(response, 503);

    const controller = new AbortController();
    const {signal} = controller;
    let timer;
    const setWaiting = waiting => {
      if (waiting && request.method === 'GET' && !signal.aborted) {
        lease.upstreamWaits.set(controller, {started: performance.now(), sequence: openSequence ?? 0});
      } else {
        lease.upstreamWaits.delete(controller);
      }
    };
    const release = () => {
      clearTimeout(timer);
      setWaiting(false);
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
    let liveReader;
    let selection;
    let selectionOwner = false;
    let cancelFetch;
    const noteSource = source => {
      if (openSequence !== undefined && request.method === 'GET') this.#noteSource(lease, openSequence, source);
    };
    const serveSnapshot = async () => {
      try {
        await this.#serveSnapshot(request, response, lease.snapshot.get(id), range, signal, noteSource);
      } catch (error) {
        if (!signal.aborted) selection.source = 'failed';
        throw error;
      }
    };
    try {
      if (!await this.#check(lease) || signal.aborted) return;
      const url = new URL('/api/media/' + id + '/stream', lease.origin);
      const headers = {'accept-encoding': 'identity', [VIDEO_LIBRARY_HEADER]: lease.libraryId};
      if (range !== undefined) headers.range = range;
      let source = 'live';
      if (openSequence !== undefined) {
        selection = lease.openSelections.get(openSequence);
        if (selection && selection.id !== id) return fail(response, 404);
        if (!selection) {
          // Decoder workers can send their first ranges out of order.
          if (openSequence <= lease.openHighWater - maxOpenSelections) return fail(response, 410);
          lease.openHighWater = Math.max(lease.openHighWater, openSequence);
          let decide;
          selection = {id, source: undefined, decided: new Promise(resolve => { decide = resolve; }), decide};
          selectionOwner = true;
          lease.openSelections.set(openSequence, selection);
          for (const previous of lease.openSelections.keys()) {
            if (previous <= lease.openHighWater - maxOpenSelections) lease.openSelections.delete(previous);
          }
        }
        if (!selectionOwner && selection.source === undefined) await selection.decided;
        source = selection.source;
      }
      if (signal.aborted) return;
      if (source === 'offline') return await serveSnapshot();
      if (source === 'failed') return fail(response, 410);

      let outage = false;
      const fetchController = selection ? new AbortController() : controller;
      cancelFetch = () => fetchController.abort(signal.reason);
      if (selection) signal.addEventListener('abort', cancelFetch, {once: true});
      try {
        timer = setTimeout(() => fetchController.abort(504), this.#headerTimeoutMs);
        setWaiting(true);
        upstream = await this.#fetch(url, {method: request.method, headers, redirect: 'error', signal: fetchController.signal});
        outage = upstream.status === 404 || upstream.status >= 500 && upstream.status <= 599;
      } catch (error) {
        outage = fetchController.signal.reason === 504 || isVideoNetworkOutage(error);
        if (!outage) throw error;
      } finally {
        clearTimeout(timer);
        setWaiting(false);
      }
      const upstreamLibrary = upstream?.headers.get(VIDEO_LIBRARY_HEADER);
      if (upstream?.status === 412 || upstreamLibrary != null && upstreamLibrary !== lease.libraryId) {
        lease.revoke('server-library-mismatch');
        return;
      }
      if (outage && selection?.source === 'live') {
        // A decoder that already consumed live bytes needs a fresh open.
        selection.source = 'failed';
        return fail(response, 502);
      }
      if (outage && selection && selection.source === undefined && lease.snapshot.has(id)) {
        if (!await this.#check(lease) || signal.aborted) return;
        selection.source = 'offline';
        selection.decide();
        return await serveSnapshot();
      }
      if (!upstream) {
        if (!signal.aborted) return fail(response, 502);
        return;
      }
      if (lease.pendingGuard) await lease.pendingGuard;
      if (!await this.#check(lease) || signal.aborted) return;
      if (selection?.source === 'failed') return fail(response, 410);
      if (upstream.redirected || (upstream.url && upstream.url !== url.href) ||
          ![200, 206, 416].includes(upstream.status) ||
          ![null, 'identity'].includes(upstream.headers.get('content-encoding'))) {
        return fail(response, 502);
      }
      if (upstreamLibrary !== lease.libraryId) {
        lease.revoke('server-library-unproved');
        return;
      }
      if (request.method === 'GET' && upstream.body) liveReader = upstream.body.getReader();
      let firstChunk;
      if (liveReader && selectionOwner && selection.source === undefined &&
          upstream.status !== 416 && lease.snapshot.has(id)) {
        // Headers alone cannot pin a fresh decoder open to a stalled body.
        // Hold the first read until the source is known and never mix bytes.
        firstChunk = await readFirstLiveChunk(liveReader, signal, this.#bodyIdleTimeoutMs, setWaiting);
        if (!await this.#check(lease) || signal.aborted) return;
        if (firstChunk === null) {
          selection.source = 'offline';
          selection.decide();
          return await serveSnapshot();
        }
      }
      if (selection && selection.source === undefined) {
        selection.source = 'live';
        selection.decide();
      }
      response.setHeader('x-fanservice-source', 'live');
      for (const name of mediaHeaders) {
        const value = upstream.headers.get(name);
        if (value !== null) response.setHeader(name, value);
      }
      response.writeHead(upstream.status, {'cache-control': 'no-store'});
      if (!liveReader) response.end();
      else await pipeline(readLiveBody(liveReader, firstChunk, controller, this.#bodyIdleTimeoutMs, setWaiting,
        upstream.status === 416 ? undefined : () => noteSource('live'),
        selection ? () => { selection.source = 'failed'; } : undefined), response, {signal});
    } catch {
      if (!signal.aborted) fail(response, 502);
    } finally {
      if (selectionOwner && selection.source === undefined) {
        selection.source = 'failed';
        selection.decide();
      }
      release();
      response.removeListener('close', disconnect);
      signal.removeEventListener('abort', abort);
      if (cancelFetch) signal.removeEventListener('abort', cancelFetch);
      liveReader?.releaseLock();
      if (upstream?.body && !upstream.body.locked) void upstream.body.cancel().catch(() => {});
    }
  }

  async #serveSnapshot(request, response, snapshot, range, signal, noteSource) {
    if (!snapshot || signal.aborted) return fail(response, 502);
    const {handle} = await openSnapshotFile(snapshot.path, snapshot.bytes, snapshot.identity);
    try {
      if (!signal.aborted) await this.#sendSnapshot(request, response, snapshot, range, signal, noteSource, handle);
    } finally {
      await handle.close();
    }
  }

  async #sendSnapshot(request, response, snapshot, range, signal, noteSource, handle) {
    let start = 0;
    let end = snapshot.bytes - 1;
    let status = 200;
    if (range !== undefined) {
      const [, first, last] = /^bytes=(\d*)-(\d*)$/i.exec(range);
      if (first) {
        start = Number(BigInt(first));
        end = last ? Number(BigInt(last)) : end;
      } else {
        const suffix = Number(BigInt(last));
        start = Math.max(0, snapshot.bytes - suffix);
      }
      if (start >= snapshot.bytes || !Number.isSafeInteger(start)) {
        response.writeHead(416, {'cache-control': 'no-store', 'content-range': `bytes */${snapshot.bytes}`});
        return response.end();
      }
      end = Math.min(end, snapshot.bytes - 1);
      status = 206;
    }
    const length = Math.max(0, end - start + 1);
    response.writeHead(status, {
      'accept-ranges': 'bytes', 'cache-control': 'no-store', 'content-length': String(length),
      'content-type': snapshot.contentType, 'x-fanservice-source': 'offline',
      ...(status === 206 ? {'content-range': `bytes ${start}-${end}/${snapshot.bytes}`} : {}),
    });
    if (request.method === 'HEAD' || !length) return response.end();
    await pipeline(handle.createReadStream({start, end, autoClose: false}), async function* (body) {
      for await (const chunk of body) {
        noteSource('offline');
        yield chunk;
      }
    }, response, {signal});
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
