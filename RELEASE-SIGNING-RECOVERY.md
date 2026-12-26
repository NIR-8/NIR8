# Android signing and release recovery audit

Last verified: 2026-12-26

This document records the signing and distribution constraints for NIR-8 Android apps. A successful debug build is not a production release; every release must preserve the installed app's signing lineage.

## Distribution policy

**GitHub Releases only.** MedTime and CallPilot publish APKs as GitHub Release assets after their main-branch workflows verify the expected stable signing certificate.

The old `nir8-releases` Cloudflare Worker is now a compatibility shim, not a distribution service:
- `/medtime/latest.json` and `/call-pilot/latest.json` return HTTP 404 so older clients use their built-in GitHub Releases fallback.
- Legacy APK download paths return 404.
- Legacy upload paths return HTTP 410.
- The Worker no longer has a KV/R2 binding and does not store or serve APKs.
- New app versions use GitHub Releases directly.

Do not restore Worker APK uploads or add another public APK mirror.

## MedTime

- Latest release: `v1.8.320`, published 2026-12-26.
- The main-branch build passed unit tests, produced the signed APK, and passed the stable signing-certificate verification step.
- The release workflow published `app-debug.apk` to GitHub Releases only.
- Session expiry, late-taken recovery, mandatory Vault login, and GitHub-only update lookup are included in this release.

## CallPilot

- Latest release: `call-pilot-192`, published 2026-12-26.
- The main-branch build passed and the stable signing-certificate verification step succeeded.
- The release workflow published the signed APK to GitHub Releases only.
- Encrypted contact, SMS and phone-status sync limits and diagnostics were updated.
- The updater's GitHub-only lookup change is merged to main; the next main release will include it. Older installed versions remain compatible through the Worker 404 fallback.

## OneVault

- The website source and GitHub Pages deployment are updated.
- The Android build succeeded, but the production release job was skipped because a stable OneVault signing key is not configured.
- Historical OneVault APKs have inconsistent signing certificates. Do not publish a replacement APK until the original signer is recovered or a deliberate migration plan is approved and tested.
- Do not reuse another app's signing key as a shortcut.

## Roadwave

- Release remains on hold.
- A signing keystore is present in the public repository and must be treated as compromised.
- Do not publish new APKs using that key.
- Any package-preserving rotation requires a verified signing-lineage plan and physical-device update tests.

## Android ChatGPT Launcher

- The Android launcher implementation is in an open pull request.
- CI is being enabled for unit tests, lint and a debug build.
- It has no established production signing key or release yet. Do not publish a debug-signed APK as a production release.

## Required release checklist

1. Keep each app's application ID and signing lineage stable.
2. Restore the correct private signing key from GitHub Actions secrets; never commit keystores or passwords.
3. Run unit tests, lint and the release build.
4. Verify the APK signing certificate against the app's recorded stable fingerprint.
5. Publish only to that app's GitHub Releases page.
6. Verify the published tag and APK asset.
7. Test installation and update behavior on a physical Android device before declaring the release complete.

If signing verification fails, the release must stop. Never replace a signing key, application ID or package name as a quick fix.
