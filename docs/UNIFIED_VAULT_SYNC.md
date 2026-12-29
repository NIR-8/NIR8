# Unified Vault integration for Pickup, MedTime and Roadwave

## Account contract

- Vault is the only user-facing account. Each app accepts the same Vault username and master password.
- Apps must not create their own usernames, passwords, or independent registration flows.
- Android clients derive the Firebase Email/Password credential exactly as Vault does:
  - Normalize username to lowercase.
  - Firebase email: `<username>@vault.nir8.invalid`.
  - PBKDF2-HMAC-SHA256, 600,000 iterations, salt UTF-8 `nir8-vault-auth2:<username>`, 256-bit output, standard Base64.
- The legacy Vault login fallback for the reserved administrator account remains until an explicit migration has been tested. Do not delete or rename existing Firebase Auth users.

## App data layout

All app data is stored outside `vaults/{username}`, so the Vault password-manager UI does not display app data:

- `users/{uid}/apps/pickup/data/state`
- `users/{uid}/apps/medtime/data/state`
- `users/{uid}/apps/roadwave/data/state`

The UID is the Firebase Auth UID for the Vault account. Clients must read/write only their own app namespace. The Firestore rules require an app-scoped custom token claim (`appId`) as well as the matching UID.

### Important security dependency

A regular Firebase Email/Password ID token is shared across all three clients and cannot prove which app is calling Firestore. Therefore, do not ship app sync until a trusted token broker is implemented. The broker must validate the Vault ID token plus Firebase App Check attestation for the calling app, then mint a short-lived Firebase custom token for the same UID with `appId=pickup`, `appId=medtime`, or `appId=roadwave`. The Vault website's normal token intentionally has no `appId` claim and cannot read app data. Never put a service-account key in an Android app or web asset.

## Synced payloads

- **Pickup:** app preferences/settings and the latest six days of activity/handled-call logs. Pinned log IDs remain regardless of age. Keep the existing encrypted phone-call service log, commands, heartbeat, and administrator workflow separate; do not repurpose its service account as the user's Vault login.
- **MedTime:** complete medicine records, morning/afternoon/evening schedules, taken/missed events with timestamps, pinned dose history, reminder and app preferences, and medicine photos. Photos are uploaded to the MedTime-only Storage namespace; store the resulting object path in the medicine record, not a device URI.
- **Roadwave:** settings, saved scans, signal history and other user logs. Keep six days of records; pinned records/scans remain until explicitly unpinned or deleted. Friends/location sharing must use the same Vault identity and the Roadwave namespace; invite codes are not accounts.

Do not sync Android runtime permissions, notification grants, exact-alarm permission, call-screening role, device identifiers, or locally encrypted keys/secrets. Re-check permissions on every device.

## Retention contract

- Retention window: six rolling 24-hour days (144 hours), based on the event timestamp in UTC.
- Delete an unpinned log only when its event timestamp is older than the cutoff.
- A pinned log is exempt from automatic expiry, but remains user-deletable.
- Apply cleanup on local startup, before rendering history, and during every successful cloud sync.
- Cloud cleanup must be server-authoritative (scheduled backend/TTL). A client must never delete another user's records. Firestore TTL requires an indexed timestamp field and a configured TTL policy; adding a field alone does not activate TTL.

## Rollout and migration

1. Keep current Vault registration/login and legacy accounts intact.
2. Add the trusted app-token broker and App Check enforcement before enabling app namespace access.
3. Add Firebase Auth/Firestore/Storage SDKs and one Vault sign-in screen per app; remove only user-facing duplicate auth. Preserve device permissions and service credentials.
4. Migrate local data to the correct app namespace, upload MedTime photos, and verify restore on a second device.
5. Verify app token claims and cross-app denial tests before rollout.
6. Enable server cleanup and verify pinned records survive. Never run broad deletes during migration.

No production Firebase rules or services should be deployed until the token broker, App Check, Storage rules, migration and restore tests are complete.


## Token broker implementation status

The repository now contains a Firebase Functions v2 callable named `mintAppScopedToken` in `functions/src/index.ts`.
It requires both a signed-in Firebase user and enforced Firebase App Check, maps the verified Firebase App ID to one of the three allowed app namespaces, and mints a custom token for the same Vault UID with only that `appId` claim. The Android app must exchange its existing Vault-authenticated session for this scoped token before accessing app data.

Before deployment, configure these Firebase Functions parameters with the exact Firebase App IDs registered for each Android package:
- `PICKUP_FIREBASE_APP_ID`
- `MEDTIME_FIREBASE_APP_ID`
- `ROADWAVE_FIREBASE_APP_ID`

These are Firebase App IDs, not Android package names. Register/configure Play Integrity App Check for each Android app, add the corresponding Firebase SDK configuration to each Android project, and enable App Check enforcement for the callable. Do not deploy until all three IDs have been verified against Firebase Console and the Android app signing fingerprints are configured.

The Vault web page remains an ordinary Firebase Email/Password client and does not receive an app-scoped claim. App data remains inaccessible to that web session. No service-account key is stored in source control or client applications.
