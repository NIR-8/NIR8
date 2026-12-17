# Android signing recovery audit

Date: 2026-12-17

This document records verified signing blockers discovered while preparing the five NIR8 repositories for a public artifact feed and eventual private source repositories. It is a safety record, not authorization to rotate keys, uninstall apps, change package IDs, or distribute replacement APKs.

## MedTime — signing continuity verified for adjacent builds

The actual APK artifacts from MedTime builds 299 and 300 were inspected. Both have the same SHA-256 signing-certificate fingerprint:

- Subject: `CN=MedTime Debug, OU=Personal, O=NIR-8, L=Hyderabad, ST=Telangana, C=IN`
- SHA-256: `f1e7c3d5a8defc0c68696bec303465ec9ffe3a2226d867bae965921fed5a47d0`

The certificate subject contains the word "Debug" because the workflow builds the debug variant, but the APK is signed with the configured persistent private keystore. The identical fingerprints across builds 299 and 300 establish signing continuity for those artifacts. Continue to keep the private keystore out of source control and verify any future signing-key changes before distribution.

## CallPilot — signing continuity verified for inspected builds

The actual APK artifacts from CallPilot builds 129 and 137 were inspected. Both have the same SHA-256 signing-certificate fingerprint:

- Subject: `CN=Pickup, OU=Mobile Apps, O=NIR8, C=IN`
- SHA-256: `da56c4532215570d61ae3fd825f9e29b544fd01b81d28263b4e44d9614ffef0e`

This establishes signing continuity across those inspected artifacts. Keep the private keystore out of source control and require this certificate fingerprint in the main-branch release workflow so an accidental signing-key change cannot silently publish an incompatible APK.

## OneVault — inconsistent debug signing

The OneVault Android workflow currently builds `assembleDebug`. Its stable signing path is enabled only when all four GitHub Actions secrets are present:

- `ONEVAULT_KEYSTORE_BASE64`
- `ONEVAULT_KEYSTORE_PASSWORD`
- `ONEVAULT_KEY_ALIAS`
- `ONEVAULT_KEY_PASSWORD`

The latest inspected workflow does not have a stable signing key configured; its latest published release is explicitly marked debug-signed.

I downloaded the actual APK artifacts from GitHub Actions and extracted the APK v2 signing certificates:

| Build | Certificate subject | SHA-256 certificate fingerprint |
|---|---|---|
| OneVault 75 | `CN=Android, O=Android, C=US` | `3b17f6cfadd9ca41606157fd3b95cced81dfe700d5edad3fffe89909401040d5` |
| OneVault 78 | `CN=Android, O=Android, C=US` | `72908be42a639584f304e2f216f079478cb781a46fd83b1fcfb2772dcc61fcc9` |

These fingerprints differ. Android will not accept an ordinary in-place update signed by the other certificate. Do not assume users on build 75 can update to build 78, and do not publish a new stable-signed APK as a drop-in update without a tested migration plan.

The old per-run debug private keys are not retained in the repository or as a stable CI secret. A signing lineage cannot be reconstructed from a public certificate alone. Since OneVault stores locally protected authenticator material, do not instruct users to uninstall or clear app data as a workaround.

## RoadWave — exposed signing key

RoadWave's Gradle configuration explicitly signs the Android debug variant using `app/debug.keystore` with the default alias and password written in the public build configuration. The keystore itself is tracked in the public repository.

The inspected RoadWave 83 APK has this signing certificate:

- Subject: `CN=Pickup Debug, O=Pickup, C=IN`
- SHA-256 certificate fingerprint: `abe10361dc0e61877fbb7cceef63f507042a9b80411b3317eb834f0ff78d9510`

Treat the signing private key as compromised. Do not publish new RoadWave builds to the public update feed using this key. Removing the keystore or replacing it with a different key without a verified Android signing-certificate rotation would break ordinary updates for existing installations.

A package-preserving migration may be possible with a valid Android signing-certificate lineage, but it must be built and tested against the actual installed/released APKs and supported Android versions before release. Do not assume that merely generating a new keystore is sufficient.

## Required recovery sequence

1. Keep all source repositories public until a compatible public artifact feed and update path is verified for every installed app.
2. Preserve existing application IDs, package names, local databases, encrypted vault material, and app permissions.
3. Establish the signing certificate fingerprints of the APKs users actually have installed, not just the newest GitHub release.
4. OneVault: determine whether a single legacy signer can be recovered for a supported installed population. The inspected builds already have different signers, so a universal in-place update path is not established. Protect local authenticator data before considering any replacement-install path.
5. RoadWave: prepare a controlled signing-lineage rotation from the exposed key to a newly protected key; validate upgrade, rollback, and fresh-install behavior on physical devices before publishing.
6. Store new signing material only in a protected secret store. Never commit keystores, passwords, private keys, or service-account credentials.
7. Verify APK signatures, package IDs, versionCode monotonicity, SHA-256 artifact hashes, update manifests, and installation behavior before enabling either app in the public feed.
8. Only after all apps have a working signed update path should source-repository visibility be changed.

## Current distribution policy

The NIR8 public release Worker currently enables only MedTime and CallPilot. OneVault and RoadWave are deliberately excluded until their signing issues are resolved. The existing GitHub release assets are not proof that an APK can safely update every installed copy.

Android sideloaded APK installation still requires user approval. The feed provides update discovery and downloads, not silent installation.
