# Vault Android wrapper

The Vault Android WebView app is kept in this folder so it can be built from the NIR8 monorepo without conflicting with NIR8's root website configuration.

- Web app: https://nir8.pages.dev/vault.html
- Android package: `com.nir8.vault`
- Build: `gradle --project-dir vault-android --no-daemon :app:assembleDebug`

The wrapper keeps the NIR8 Pages host inside the WebView. Other web links are opened externally. The Vault web app and administrator console are served from the NIR8 site root as `vault.html` and `vault-admin.html`.
