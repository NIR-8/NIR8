export async function onRequest({ request }) {
  return Response.redirect(new URL("/vault/admin.html", request.url), 308);
}
