const SOURCE = 'https://raw.githubusercontent.com/SeemaBansal1/3d-human-body-anatomy/main/web/public/models/nerves.glb';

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
  const upstream = await fetch(SOURCE, { headers: { Accept: 'model/gltf-binary, application/octet-stream, */*' } });
  if (!upstream.ok) return new Response('Nerve model source returned ' + upstream.status, { status: 502, headers: { 'X-NIR8-Upstream-Status': String(upstream.status) } });
  const headers = new Headers(upstream.headers);
  headers.set('Content-Type', 'model/gltf-binary');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-NIR8-Model-Cache', 'MISS');
  const response = new Response(upstream.body, { status: 200, headers });
  waitUntil(caches.default.put(key, response.clone()));
  return new Response(request.method === 'HEAD' ? null : response.body, { status: 200, headers: response.headers });
}
