/**
 * Root route for the Vault application hosted by NIR-8/Vault.
 */
export async function onRequest({ request }) {
  const incoming = new URL(request.url);
  if (!incoming.pathname.endsWith("/")) {
    return Response.redirect(new URL("/vault/", request.url), 308);
  }

  const upstream = new URL("https://vault-nir8.pages.dev/index.html");
  upstream.search = incoming.search;
  const response = await fetch(new Request(upstream.toString(), request));
  const headers = new Headers(response.headers);
  headers.set("X-Vault-Source", "NIR-8/Vault");
  headers.set("Cache-Control", "no-store");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
