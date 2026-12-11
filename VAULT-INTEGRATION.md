# Vault inside NIR8

Vault is part of the NIR8 Pages site and is served from the same origin:

- Vault: `/vault.html`
- Vault administrator console: `/vault-admin.html`
- Android wrapper project: `/vault-android/`

The NIR8 website links to Vault and its administrator console from the floating tools menu. Vault pages use dedicated security headers and are excluded from the service-worker cache.

The Android project is isolated under `vault-android/` so its Gradle configuration does not conflict with NIR8's website or root configuration. Its WebView loads `https://nir8.pages.dev/vault.html`.

Vault continues to use the existing OneKey Firebase project and its shared Firestore/Auth backend. Do not deploy a Vault-only Firebase rules file or a Vault-only Firebase Hosting configuration over the NIR8 project. Cloudflare Pages connected to this repository deploys the complete NIR8 website, including Vault.
