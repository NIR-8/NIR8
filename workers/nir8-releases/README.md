# NIR8 release compatibility Worker

This Worker is **not an APK distribution service**. GitHub Releases is the only supported release and download source for NIR8 Android apps.

Legacy MedTime and CallPilot versions first request `/medtime/latest.json` or `/call-pilot/latest.json`. These endpoints intentionally return HTTP 404 so those versions use their built-in GitHub Releases fallback. Legacy APK download and upload routes are disabled.

- `GET /health`: health check
- `GET /medtime/latest.json`, `GET /call-pilot/latest.json`: HTTP 404; legacy clients fall back to GitHub Releases
- `GET /{app}/{version}.apk`: HTTP 404
- `PUT /upload/{app}/{version}`: HTTP 410
- No KV/R2 binding is required; previously stored feed objects are not served or deleted.

Keep this small compatibility shim deployed until the installed app population has moved to GitHub-only update checks.
