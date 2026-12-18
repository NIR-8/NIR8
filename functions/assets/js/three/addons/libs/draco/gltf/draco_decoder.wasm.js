const SOURCE = 'https://raw.githubusercontent.com/mrdoob/three.js/r160/examples/jsm/libs/draco/gltf/draco_decoder.wasm';
export async function onRequest(context) {
  const { request, waitUntil } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const key = new Request(new URL(request.url).toString(), { method: 'GET' });
  const cached = await caches.default.match(key);
  if (cached) return new Response(request.method === 'HEAD' ? null : cached.body, { status: cached.status, headers: cached.headers });
  const upstream = await fetch(SOURCE);
  if (!upstream.ok) return new Response('Draco decoder source returned ' + upstream.status, { status: 502 });
  const headers = new Headers(upstream.headers);
  headers.set('Content-Type', 'application/wasm');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  const response = new Response(upstream.body, { status: 200, headers });
  waitUntil(caches.default.put(key, response.clone()));
  return new Response(request.method === 'HEAD' ? null : response.body, { status: 200, headers: response.headers });
}
