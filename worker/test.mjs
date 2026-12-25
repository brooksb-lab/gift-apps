// Offline test of the relay: a fake Anthropic API and a fake KV. No key, no network.
// Run: npm test (from worker/).
import assert from 'node:assert/strict';
import worker from './src/index.js';

const kv = () => { const m = new Map(); return { get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, m }; };
let lastBody = null, reply = null;
globalThis.fetch = async (url, init) => {
  lastBody = JSON.parse(init.body);
  return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json', 'request-id': 'req_test' } });
};
const msg = (content, stop) => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content, stop_reason: stop, usage: { input_tokens: 3000, output_tokens: 200, cache_read_input_tokens: 2000 } });
const ctx = { waits: [], waitUntil(p){ this.waits.push(p); } };
const call = async (body, env, origin = 'https://brooksb-lab.github.io') => {
  const r = await worker.fetch(new Request('https://relay.test/chat', { method: 'POST', headers: { Origin: origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), env, ctx);
  await Promise.all(ctx.waits); ctx.waits = [];
  return { status: r.status, j: await r.json(), cors: r.headers.get('Access-Control-Allow-Origin') };
};
const env = { ANTHROPIC_API_KEY: 'test', USAGE: kv(), CAP_USD: '10' };
const ask = text => ({ app: 'marsh-light', device: 'd1', context: 'Now: today', messages: [{ role: 'user', text }] });

// A proposal comes back as an action; tools and context are sent.
reply = msg([{ type: 'text', text: 'Here you go.' }, { type: 'tool_use', id: 't1', name: 'log_sighting', input: { species: 'Roseate Spoonbill', kind: 'bird', count: 3 } }], 'tool_use');
let r = await call(ask('saw 3 spoonbills'), env);
assert.equal(r.status, 200); assert.equal(r.cors, 'https://brooksb-lab.github.io');
assert.equal(r.j.actions.length, 1); assert.equal(r.j.actions[0].name, 'log_sighting');
assert.ok(lastBody.tools.some(t => t.name === 'log_sighting')); assert.equal(lastBody.fallbacks, 'default');
assert.match(lastBody.messages.at(-1).content[0].text, /<app_context>/);
assert.ok(+env.USAGE.m.get('spend:' + new Date().toISOString().slice(0, 7)) > 0, 'spend is counted');

// A tool that isn't on the app's list is dropped.
reply = msg([{ type: 'tool_use', id: 't2', name: 'add_disc', input: { name: 'Destroyer' } }], 'tool_use');
r = await call(ask('add a disc'), env); assert.equal(r.j.actions.length, 0);

// A cut-off reply never carries proposals.
reply = msg([{ type: 'tool_use', id: 't3', name: 'log_sighting', input: { species: 'Ros' } }], 'max_tokens');
r = await call(ask('x'), env); assert.equal(r.j.actions.length, 0); assert.ok(r.j.text);

// Refusal.
reply = msg([], 'refusal'); r = await call(ask('x'), env); assert.equal(r.j.actions.length, 0);

// Other sites, unknown apps and an empty key are refused.
r = await call(ask('x'), env, 'https://evil.example'); assert.equal(r.status, 403);
r = await call({ ...ask('x'), app: 'nope' }, env); assert.equal(r.status, 400);
r = await call(ask('x'), { USAGE: kv() }); assert.equal(r.status, 503);

// The month's cap stops it.
const capped = { ANTHROPIC_API_KEY: 'test', USAGE: kv(), CAP_USD: '1' };
capped.USAGE.m.set('spend:' + new Date().toISOString().slice(0, 7), '1.2');
r = await call(ask('x'), capped); assert.equal(r.status, 429);

// The per-phone daily limit stops it.
const busy = { ANTHROPIC_API_KEY: 'test', USAGE: kv(), PER_PHONE_DAY: '2' };
reply = msg([{ type: 'text', text: 'ok' }], 'end_turn');
assert.equal((await call(ask('a'), busy)).status, 200); assert.equal((await call(ask('b'), busy)).status, 200); assert.equal((await call(ask('c'), busy)).status, 429);

// Turns that repeat a role are merged, and a reply-first history is trimmed.
reply = msg([{ type: 'text', text: 'ok' }], 'end_turn');
await call({ app: 'disc-golf', context: '', messages: [{ role: 'assistant', text: 'hi' }, { role: 'user', text: 'a' }, { role: 'user', text: 'b' }] }, env);
assert.equal(lastBody.messages.length, 1); assert.equal(lastBody.messages[0].role, 'user');
assert.ok(lastBody.tools.some(t => t.name === 'add_disc'));

// A photo goes to the model as an image block; a bad one is refused; a link turns on web fetch.
reply = msg([{ type: 'tool_use', id: 't9', name: 'add_gear', input: { name: 'Sony 200-600mm lens', detail: null, notes: null } }], 'tool_use');
r = await call({ ...ask('add this'), image: { media_type: 'image/jpeg', data: 'A'.repeat(200000) } }, env);
assert.equal(r.status, 200); assert.equal(r.j.actions[0].name, 'add_gear');
assert.equal(lastBody.messages.at(-1).content[1].type, 'image'); assert.ok(!lastBody.tools.some(t => t.name === 'web_fetch'));
r = await call({ ...ask('add this'), image: { media_type: 'text/html', data: 'AAAA' } }, env); assert.equal(r.status, 400);
r = await call(ask('x'.repeat(10)).messages && { ...ask('hi'), context: 'y'.repeat(70000) }, env); assert.equal(r.status, 413, 'a big body with no photo is still refused');
reply = msg([{ type: 'text', text: 'ok' }], 'end_turn');
await call({ app: 'disc-golf', context: '', messages: [{ role: 'user', text: 'add https://www.infinitediscs.com/Innova-Star-Destroyer' }] }, env);
assert.ok(lastBody.tools.some(t => t.type === 'web_fetch_20260318'));

console.log('relay tests passed');
