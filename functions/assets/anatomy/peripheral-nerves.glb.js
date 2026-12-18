const SOURCE = 'https://www.innerscene.com/api/library/full-body-peripheral-nervous-system-figure-47f2ad6b/download';

export async function onRequest(context) {
  const { request, waitUntil } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const key = new Request(new URL(request.url).toString(), { method: 'GET' });
  const cached = await caches.default.match(key);
  if (cached) {
    const headers = new Headers(cached.headers);
    headers.set('X-NIR8-Model-Cache', 'HIT');
    return new Response(request.method === 'HEAD' ? null : cached.body, { status: cached.status, headers });
  }
  let upstream;
  try { upstream = await fetch(SOURCE, { redirect: 'follow', headers: { Accept: 'model/gltf-binary, application/octet-stream, */*', Referer: 'https://www.innerscene.com/tools/library/3d-parts/full-body-peripheral-nervous-system-figure-47f2ad6b', Origin: 'https://www.innerscene.com', 'User-Agent': 'Mozilla/5.0' } }); }
  catch (error) { return new Response('Nerve model temporarily unavailable', { status: 502 }); }
  if (!upstream.ok) return new Response('Nerve model source returned ' + upstream.status, { status: 502, headers: { 'X-NIR8-Upstream-Status': String(upstream.status) } });
  const headers = new Headers(upstream.headers);
  headers.set('Content-Type', 'model/gltf-binary');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-NIR8-Model-Cache', 'MISS');
  const response = new Response(upstream.body, { status: 200, headers });
  waitUntil(caches.default.put(key, response.clone()));
  return new Response(request.method === 'HEAD' ? null : response.body, { status: 200, headers: response.headers });
}
