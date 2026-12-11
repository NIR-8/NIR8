/**
 * Serve the Vault application from its own Cloudflare Pages project.
 * The application source and production build remain in NIR-8/Vault.
 */
export async function onRequest({ request, params }) {
  const segments = Array.isArray(params.path)
    ? params.path
    : (params.path ? [params.path] : []);

  if (segments.some((part) => part === "." || part === ".." || part.includes("\\"))) {
    return new Response("Invalid path", { status: 400 });
  }

  if (segments.length === 0 && !new URL(request.url).pathname.endsWith("/")) {
    return Response.redirect(new URL("/vault/", request.url), 308);
  }

  const assetPath = segments.length ? segments.map(encodeURIComponent).join("/") : "index.html";
  const incoming = new URL(request.url);
  const upstream = new URL("https://vault-nir8.pages.dev/" + assetPath);
  upstream.search = incoming.search;

  const upstreamRequest = new Request(upstream.toString(), request);
  const response = await fetch(upstreamRequest);
  const headers = new Headers(response.headers);
  headers.set("X-Vault-Source", "NIR-8/Vault");
  headers.set("Cache-Control", "no-store");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
