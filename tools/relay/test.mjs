import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const origin = 'https://nikhil1102.github.io';
const env = { GAME_ORIGIN: origin, METERED_DOMAIN: 'sandbox.metered.live',
  METERED_TURN_KEY: 'test-only', ISSUANCE: { limit: async () => ({ success: true }) } };
function call(opts = {}, settings = {}) {
  const req = new Request('https://example.org/ice', { headers: { Origin: origin }, ...opts });
  return worker.fetch(req, { ...env, ...settings });
}
test('rejects other origins, writes, invalid domains and excessive requests before fetching', async t => {
  const f = t.mock.method(globalThis, 'fetch', () => { throw Error(); });
  assert.equal((await call({headers:{}})).status, 403);
  assert.equal((await call({headers:{Origin:origin+'.invalid'}})).status, 403);
  assert.equal((await call({method:'POST'})).status, 405);
  assert.equal((await call({}, {METERED_DOMAIN:'invalid'})).status, 503);
  assert.equal((await call({}, {ISSUANCE:{limit:async () => ({success:false})}})).status, 429);
  assert.equal(f.mock.callCount(), 0);
});
test('forwards only TURN fields and keeps the credential API key private', async t => {
  const urls = ['turn:standard.relay.metered.ca:80','turns:standard.relay.metered.ca:443?transport=tcp'];
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.href, 'https://sandbox.metered.live/api/v1/turn/credentials?apiKey=test-only');
    return Response.json([{urls:'stun:example.org'}, {username:'u', credential:'p', apiKey:'test-only',
      urls:[...urls,'turn:example.org:80']}]);
  });
  const r = await call();
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await r.json(), {iceServers:[{urls,username:'u',credential:'p'}],refreshSeconds:600});
});
test('outage and malformed responses fail without exposing upstream errors', async t => {
  for (const result of [new Response('private error',{status:403}), Response.json([]), Response.json({})]) {
    const f = t.mock.method(globalThis, 'fetch', async () => result);
    const r = await call();
    assert.equal(r.status,502);
    assert.equal(await r.text(),'');
    f.mock.restore();
  }
});
