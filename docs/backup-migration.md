# MoodMix 1.0.5 — portable backup and signing migration (stable direct-download release)

Do not uninstall or clear the original app. Version 1.0.0–1.0.4 do not support portable export; losing the original signing key prevents installing an exporter update on that package. A new signing key cannot access old private app data. A separate package can coexist with the old app but cannot import its private records without an existing export.

## Portable backups (1.0.5 onwards)
You → Privacy & security → Encrypted backup → Create. Set a strong unique password (minimum 12 characters), confirm it and choose the Android file destination. The password is not stored or recoverable. The app saves an authenticated AES-256-GCM envelope, with a random 128-bit salt, 96-bit nonce and PBKDF2-HMAC-SHA256 600,000 iterations. Encryption runs in Web Crypto on the bundled secure local origin. Only the encrypted file enters the Android Storage Access Framework. No new permissions, no app-driven upload. A chosen cloud provider can sync the encrypted file independently.

Includes completed activities, memories, photos, favorites, custom activities and preferences. Does not export device lock settings, active timers or unfinished drafts. This initial implementation caps the serialized content at 12 MiB; it refuses oversized or incomplete backups rather than silently losing data.

Restore: choose the file, enter the backup password, inspect the record count and explicitly confirm replacement. Wrong passwords, corrupt files, unknown formats and validation failures don't change current records. Restored photos are staged with new local IDs and re-encrypted using Android Keystore, then state metadata is committed. Old photos are cleaned after commit; an interruption can leave inaccessible encrypted orphan photos, but the prior state is not overwritten before the new state is durable.

## Migration and signing
The owner has selected the separate production package com.sanjay.moodmix.app. Keep the original com.sanjay.moodmix installed. Test builds use an isolated package and cannot access either production installation. A permanent release keystore has been created and delivered privately, with its public certificate SHA-256 pinned for the new package. Download and maintain two independent private backups. The release guard refuses to sign without that pin and matching credentials. Never commit the private key or password. Configure Play App Signing for that chosen identity, use a separate upload key if applicable, and verify the signed bundle/upgrade path before production.

## Manual Android regression checklist
1. Test the isolated APK with fictional records, including one saved photo and a note.
2. Create an encrypted file, inspect it is not readable as plain records, cancel a second picker, test lock on return.
3. Add a new record, then try restore with incorrect password, altered/truncated file, cancel confirmation. Confirm the new record stays.
4. Restore correct password and confirm replacement. Verify reflection and photo, custom activities, favorites, settings and device lock state.
5. Try a too-large file and a device without biometric enrollment. Use PIN/pattern/password.
6. Keep old app and data untouched. The owner confirmed side-by-side installation and working behavior of the signed 1.0.5 APK. Repeat these checks for future releases; verify the privacy policy and exact package before any Play submission.
