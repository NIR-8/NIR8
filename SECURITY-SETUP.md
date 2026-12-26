# One-time setup (needed after this update)

## Admin (unchanged)
1. Firebase console -> Authentication -> Sign-in method -> enable **Email/Password**.
2. Authentication -> Users -> Add user (your admin email + a long unique password; 16+ chars, kept in a password manager).
3. Delete the old `config/admin` document (old password hash) if it still exists.

## Vault sign-in (NEW)
The vault now signs in to Firebase Auth. Firebase never receives your master password: the sign-in
secret is a separate PBKDF2 derivation, different from the encryption key.

Migrating existing vaults (automatic, per vault):
1. Deploy the new files and publish the new `firestore.rules` **once**.
2. Each existing vault user logs in once as usual. The app creates their sign-in account and marks their vault
   `authBound: true`. From that moment the rules make that vault readable/writable only by its owner.
3. To see who has migrated: Firebase console -> Firestore -> `vaults` -> each document either has `authBound: true`
   (done) or not (that user has not completed the migration). Legacy vault documents are not publicly readable: the current Firestore rules require the matching authenticated Vault owner for reads.
   Ask those users to log in, or delete vault documents of people who no longer use it.
4. Optional: Authentication -> Settings -> turn on **Email enumeration protection**.
5. Existing users are upgraded to the 600,000-iteration key derivation when they next sign in; no password change is required solely for this upgrade. New passwords must be 12+ characters.

## MedTime cloud sync (added)
MedTime stores its medicines, six-day dose history, schedule settings and compressed medicine photos in the authenticated user's own Firestore path:
`users/{Firebase Auth UID}/apps/medtime/{medicines|history|settings|photos}/{documentId}`.

The matching owner-only rules are in `firestore.rules`. **Publish the updated Firestore rules to Firebase project `onekey-5067d`** before expecting MedTime OneVault sync to work. The rules require the signed-in Firebase UID to match the path UID, allow only the four MedTime collections, and limit each JSON payload to 700,000 characters. They do not grant public access.

## CallPilot encrypted sync (added)
CallPilot's phone writes encrypted contact snapshots, incoming SMS and device status to the same `onekey-5067d` Firestore project. The canonical `firestore.rules` now permits:
- Encrypted contacts: up to 700,000 characters (the Android client also caps the snapshot at 1,500 contacts).
- Encrypted SMS: up to 12,000 characters.
- Encrypted phone status: up to 12,000 characters.

These are size-limit changes only. Existing owner/service checks remain in place; no public read or broad wildcard write permission was added. **The merged rules still need to be published to ONEKEY** before CallPilot's HTTP 403 sync errors can be considered resolved.

## Then
- Deploy the whole folder (the updated `_headers` adds CSPs for vault/admin).
- In Google Cloud Console -> APIs & Services -> Credentials, restrict the browser API key to your site's HTTP referrer(s)
  and to Identity Toolkit + Firestore APIs.
- Strongly recommended: move vault.html to its own Firebase project so a mistake in one rule set cannot expose the other.

## Editing the page source from admin (HTML editor) - signed edits
Because phones/MFA are not available, source edits are protected by a separate signing passphrase:
1. Admin -> Account -> **Signing key for page-source edits** -> choose a 14+ character passphrase (different from your sign-in password) -> Create.
2. Copy the line it shows (`const SRC_PUBKEY = '...';`) into `index.html`, replacing the empty `SRC_PUBKEY` line. Bump `BUILD`, then deploy.
3. From now on, publishing a source edit asks for the passphrase and signs the edit. `index.html` only applies edits whose signature verifies, so someone who steals the admin login cannot change the site code or the calculations.
4. Adding/changing products, formulas, layout and options needs no signing; it works exactly as before.
5. After you redeploy `index.html` with a new BUILD, older source edits no longer apply (re-make them in the editor).

## Update notes (this release)
- Vault sign-in secret now uses 600k PBKDF2 iterations. Existing users are upgraded automatically at their next login (no action needed).
- Copied vault passwords are cleared from the clipboard after 30 seconds and when the vault locks.
- Missing files added: icons, Inter fonts, favicon.ico, /.well-known/security.txt. The stale /calls rules were removed (call log lives in admin).
- Bump `VERSION` in sw.js together with `BUILD` in index.html on every release.
- The current `firestore.rules` already requires `authBound: true` on Vault create/update and restricts Vault reads to the authenticated owner (or the explicitly configured admin access for vault `232615`). There is no legacy public-read clause to remove.
