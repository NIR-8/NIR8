const MODEL_SOURCES = [
  'https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/models/anatomy-male.glb',
  'https://raw.githubusercontent.com/MervinR07/open-anatomy-3d/main/packages/open-anatomy-3d/models/anatomy-male.glb'
];

export async function onRequest(context) {
  const { request, waitUntil } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }

  const cacheKey = new Request(new URL(request.url).toString(), { method: 'GET' });
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) {
    const headers = new Headers(cached.headers);
    headers.set('X-NIR8-Model-Cache', 'HIT');
    return new Response(request.method === 'HEAD' ? null : cached.body, { status: cached.status, headers });
  }

  let upstreamResponse;
  let source = '';
  for (const url of MODEL_SOURCES) {
    try {
      const response = await fetch(url, { headers: { Accept: 'model/gltf-binary, application/octet-stream;q=0.9, */*;q=0.8' } });
      if (response.ok) {
        upstreamResponse = response;
        source = url.includes('jsdelivr') ? 'jsdelivr' : 'github';
        break;
      }
    } catch (error) {
      console.warn('NIR8 anatomy model source failed:', url, error);
    }
  }

  if (!upstreamResponse) {
    return new Response('Anatomy model temporarily unavailable', {
      status: 502,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }

  const headers = new Headers(upstreamResponse.headers);
  headers.set('Content-Type', 'model/gltf-binary');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-NIR8-Model-Source', source);
  headers.set('X-NIR8-Model-Cache', 'MISS');
  const response = new Response(upstreamResponse.body, { status: 200, headers });
  waitUntil(cache.put(cacheKey, response.clone()));
  return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers: response.headers });
}
