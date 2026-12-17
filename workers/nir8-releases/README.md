# NIR8 public Android release feed

This Worker provides a public, artifact-only update channel so Android apps can continue checking for signed APKs if their source repositories become private.

## Public endpoints

- `GET /{app}/latest.json` — current release manifest.
- `GET /{app}/{version}.apk` — immutable APK download.
- `GET /health` — service health response.

Currently enabled app identifiers: `medtime` and `call-pilot`.

## Upload trust

Main-branch GitHub Actions release jobs obtain a short-lived GitHub OIDC token with audience `nir8-release-upload`. The Worker verifies the token signature using GitHub's published JWKS and checks the issuer, audience, repository, `refs/heads/main`, push event, and exact workflow path for the requested app. No long-lived upload credential is stored in a GitHub repository.

Only public APK bytes and non-sensitive release metadata are stored. The upload includes version, Android versionCode, UTC release date, and SHA-256 digest. Uploads are limited to 20 MiB.

## Storage and consistency

APK files use immutable versioned keys in the `NIR8_RELEASE_DISTRIBUTION` Workers KV namespace. The latest manifest is a separate pointer. KV is eventually consistent, so a newly published manifest may take time to appear at every edge; clients retry on their normal update-check interval. GitHub Releases remain a fallback during migration.

## Security and release policy

- Never upload user data, logs, database exports, keystore files, or secrets.
- Only stable-signed APKs with verified signing continuity should be published.
- MedTime's release workflow pins certificate SHA-256 `f1e7c3d5a8defc0c68696bec303465ec9ffe3a2226d867bae965921fed5a47d0`.
- CallPilot's release workflow pins certificate SHA-256 `da56c4532215570d61ae3fd825f9e29b544fd01b81d28263b4e44d9614ffef0e`.
- Both fingerprints were extracted from actual APK artifacts and verified again in main-branch CI before feed upload. The manifest SHA-256 is also checked against the exact uploaded APK artifact.
- RoadWave and OneVault are intentionally not enabled in the Worker until their signing continuity is verified.
- OneVault's latest published APK is explicitly debug-signed. The latest main build showed the stable-keystore secrets empty and skipped the stable release job; do not publish it to this feed until a stable key is configured and compatibility with installed copies is confirmed.
- RoadWave's Gradle config signs with `app/debug.keystore` using the default Android debug credentials, and that keystore is tracked in the public repository. Treat that signing key as compromised; do not publish RoadWave to this feed or make the repository private until a safe migration plan is approved.
- Public download URLs are intentionally unauthenticated; the upload endpoint is OIDC-protected.
- The feed supports update checks and downloads; Android still requires user approval to install sideloaded APKs. It does not provide silent installation.
- Keep source repositories public until every app updater and signed distribution path has been verified.

## Deploy

Use Wrangler with this directory's `wrangler.jsonc`. The production Worker is `nir8-releases` on the account's workers.dev subdomain. Do not create a second KV namespace; keep the existing namespace binding ID in the config.
