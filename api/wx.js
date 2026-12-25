// Weather for both apps, from Open-Meteo, through the apps' own site. Vercel's edge keeps each answer for 10 minutes,
// so a phone (or a car browser) that can't reach Open-Meteo itself still gets a forecast, and everyone shares one call.
// base/core.js sends Open-Meteo requests here first and goes direct if this fails.
const HOSTS = { api: 'https://api.open-meteo.com', 'archive-api': 'https://archive-api.open-meteo.com' };
export async function GET(req){
  const u = new URL(req.url), base = HOSTS[u.searchParams.get('h') || 'api'], q = u.searchParams.get('q') || '';
  if (!base || !/^\/v1\/(forecast|archive)\?[\w.,&=:%+-]*$/.test(q)) return Response.json({ error: 'bad request' }, { status: 400 });
  try {
    const r = await fetch(base + q, { headers: { 'user-agent': 'brooks-gifts weather' }, signal: AbortSignal.timeout(8000) });
    const body = await r.text();
    return new Response(body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': r.ok ? 'public, s-maxage=600, stale-while-revalidate=1800, max-age=0' : 'no-store' } });
  } catch(e){
    return Response.json({ error: 'upstream' }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}
