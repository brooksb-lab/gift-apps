// Ask in both apps: the phone calls this address on the apps' own site, and it passes the request on to the Cloudflare
// worker that holds the Anthropic key (worker/). Same site, so no cross-site rules in the browser. It only forwards for
// pages on this site, the same check the worker makes.
const UP = (process.env.RELAY_UPSTREAM || 'https://gift-apps-ai.brooks-gifts.workers.dev').replace(/\/+$/, '');
const PASS = 'https://brooksb-lab.github.io'; // an origin the worker already allows, until it is redeployed with this site

const mine = req => { const o = req.headers.get('origin'), host = req.headers.get('host'); return !o || o === 'https://' + host; };
const path = req => { const p = new URL(req.url).searchParams.get('p') || ''; return p === 'chat' || p === 'health' ? p : ''; };

async function forward(req, method){
  const p = path(req);
  if (!p) return Response.json({ message: 'Not here.' }, { status: 404 });
  if (!mine(req)) return Response.json({ message: 'Not allowed.' }, { status: 403 });
  const h = { origin: PASS, 'content-type': 'application/json' };
  const ip = req.headers.get('x-forwarded-for'); if (ip) h['x-forwarded-for'] = ip;
  const r = await fetch(UP + '/' + p, { method, headers: h, body: method === 'POST' ? await req.text() : undefined });
  return new Response(await r.text(), { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' } });
}
export function POST(req){ return forward(req, 'POST'); }
export function GET(req){ return forward(req, 'GET'); }
