function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": "*"
    }
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const supportedApp = parts[0] === "medtime" || parts[0] === "call-pilot";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400"
        }
      });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        service: "NIR8 GitHub Releases compatibility shim",
        distribution: "GitHub Releases only"
      });
    }

    if (request.method === "PUT" && parts.length === 3 && parts[0] === "upload") {
      return json({ error: "APK uploads are retired; publish through GitHub Releases." }, 410);
    }

    if (request.method === "GET" && supportedApp && parts.length === 2 && parts[1] === "latest.json") {
      return json({
        error: "The release feed has moved to GitHub Releases.",
        updateSource: "https://github.com/NIR-8"
      }, 404);
    }

    if (request.method === "GET" && supportedApp && parts.length === 2 && parts[1].endsWith(".apk")) {
      return json({
        error: "APK downloads are available from GitHub Releases only.",
        updateSource: "https://github.com/NIR-8"
      }, 404);
    }

    return json({ error: "Not found" }, 404);
  }
};
