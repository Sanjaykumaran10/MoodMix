# MoodMix 1.0.0

An offline-first, Android WebView-based activity discovery app. Version 1.0.0 is the first direct-download release, retaining the feature set and appearance of the 0.4.0 beta. The user interface is bundled locally; there are no online services, trackers, ads, sign-ins or Internet permission.

## Features

- 500 unique hand-curated activities in 10 categories, with time estimates, location and energy metadata.
- Personalize wheel categories; select a category directly; choose recommendations based on one of six moods.
- Animated category wheel with deterministic pointer-to-category mapping, haptics, reduced motion and skip-to-spin.
- Time, location and maximum-energy filters; no matching activities are reported rather than silently ignoring filters.
- Mystery box, 40 Life Remedies prompts, searchable library and user-created activities.
- Countdown timer, completed history, favorites, recent-repeat avoidance and light/dark appearance.
- Settings and activity state use local WebView storage. Uninstalling or clearing app data removes local information.
- The timer deadline persists after reopening. It is not a background alarm or notification service.

## Phase 2A: Capture the Moment
- After completing a task, optionally capture one photo using the system camera or gallery, write a reflection, and record the before/after mood. The completed task is saved immediately, so skipping the capture does not lose your activity.
- The Activity tab contains a Memories timeline with month filters, a monthly recap collage in the app, and past-year On This Day memories when available. Six Life Passport stamps recognize milestones.
- Photos are resized to a 1200-pixel longest edge, JPEG encoded (metadata stripped), and kept in a separate private IndexedDB store. Deleting a memory removes its photo, reflection, and mood entries while retaining the completed task.
- Existing Phase 1 history is migrated with stable completion identifiers; older tasks can receive a memory from the completed list.
- There is no automatic backup or synchronization. Clearing app data or uninstalling removes the memories. The collage is an in-app view, not yet an exported file, and year-in-moments video is not implemented.
- The camera is delegated to your device's camera app using a temporary, restricted content URI; the photo picker is Android's document picker. Temporary captures are removed after processing. Neither requires the app to request broad photo/storage or camera permission.

## Phase 2B: Android widgets and activity management
- Delete a completed activity from Activity → Completed. Confirmation explicitly describes whether its linked memory and photo will also be deleted. The built-in activity idea remains available.
- Hide built-in activities from a suggestion card or activity library. Hidden ideas are excluded from all recommendation modes and widgets and can be restored through You → Hidden activities. Custom activities retain their separate delete option.
- Two native Android home-screen widgets: **Daily Mix** (4×2 target cells, resizable) shows a random eligible activity and supplies Shuffle and Open buttons; **Life Remedy** (2×2 target cells, resizable) shows the app's daily remedy. The system periodically refreshes both; Android battery scheduling may delay a day change.
- Add widgets through You → Android widgets → Set up, or long-press your Android home screen, choose Widgets, and select MoodMix. The in-app add button requests launcher confirmation where supported.
- The Mix widget follows your selected categories, time, location and energy filters and hidden ideas. It shows activity titles, including custom ones when eligible, but no memory notes, photos, or mood history. An empty pool opens the app to adjust filters rather than suggesting an ineligible activity.
- Native widget provider XML, compiled resources, and package/signing are verified. The UI, filter snapshot, hide/restore, completion deletion and navigation/pin bridge hooks are tested in Chromium. Actual launcher widget rendering, pinning and periodic updates require testing on a physical Android device.

## Phase 2C: Personalized activity expansion
- Added 200 new curated ideas to the original 300; all prior IDs and original titles are unchanged, retaining saved history, favorites, user-created ideas and hidden activities.
- The activity library includes a **For you** filter for the 200 new ideas. The pack focuses on developer skills, Java DSA, SQL, backend and system design, semiconductor supply chain education, English and regional language practice, personal projects, commutes, relationships, movement, rest, creativity and leisure.
- Added 24 Life Remedies to the original 16. Search the Remedies page by feeling or reminder. The home screen and native Life Remedy widget read the same catalog so the daily reminder stays consistent.
- Edit `app/src/main/assets/activities.txt` or `remedies.json` and run `python3 tools/generate_content.py` before rebuilding if changing content. Append new activities rather than reordering prior rows to keep existing activity IDs stable.

## Install

Install the signed [MoodMix 1.0.0 APK](https://portfolio-psi-six-95.vercel.app/downloads/MoodMix-1.0.0.apk) on Android 6/API 23 or newer with an up-to-date Android System WebView. The package targets Android 15 (API 35). Enable installation from the app you use to open the APK when Android requests it. This direct-download release is not a Google Play Store release.

Version 1.0.0 (version code 5) retains the package `com.sanjay.moodmix` and the original signing certificate used across beta versions 0.1.0–0.4.0, allowing in-place upgrades. Do not uninstall the previous app; doing so removes local memories and settings. Device-specific camera, gallery and launcher-widget behavior still requires physical-device verification. Future upgrades must use the same package and signing certificate. Keep the original private signing key securely backed up. Independently built APKs using a different key cannot update the official APK in place.

## 1.0.1 compliance preparation

The Phase 1 source update targets Android 16/API 36 (minimum API 23 is unchanged), uses version code 6, and preserves the official package and WebView/IndexedDB storage origin. The full privacy policy is available under You → About MoodMix → Privacy Policy, with an optional user-initiated browser link to [the public policy](https://portfolio-psi-six-95.vercel.app/moodmix/privacy.html). The app stays offline and keeps the existing data model. Life Remedies includes a visible general-wellness disclaimer. App-level encryption and AAB packaging are planned separately; this is not a claim of Play Store approval.

## Build

The Android project contains its manifest, Java Android wrapper, original icon, and bundled web source. It requires no AndroidX or Gradle dependencies. Linux or WSL build:

1. Install JDK 17 or newer, Python 3, the Android SDK platform 36 and build-tools 36.0.0 (Android Studio SDK Manager or sdkmanager).
2. Set ANDROID_HOME to the SDK directory.
3. For an unsigned compilation check, run `./build.sh --unsigned`.
4. For an isolated installable test, run `./build.sh --test`. This produces a separate `com.sanjay.moodmix.test` application named MoodMix Test, using a test-only key. It can coexist with your official MoodMix installation and cannot access its existing memories. Do not uninstall the official app to test.
5. For an official in-place upgrade, set MOODMIX_KEYSTORE, MOODMIX_KEY_ALIAS and MOODMIX_KEY_PASS securely in your local environment (optional MOODMIX_STORE_PASS if different), then run `./build.sh --release` (the default). The build refuses to create a replacement release key and refuses to deliver an APK if its SHA-256 signing certificate does not match the existing 1.0.0 APK.

The release APK is produced at build/MoodMix-1.0.4.apk only on successful verification. Keep the original private key and passwords outside version control; the repository contains only the public expected certificate fingerprint. Test builds use a separate test key at ~/.android/moodmix-isolated-test.jks, never the production key.

The script also accepts ANDROID_BUILD_TOOLS and ANDROID_PLATFORM_JAR to override SDK paths, and ECJ_JAR to use the Eclipse Java compiler where javac is unavailable. The existing 1.0.0 APK remains the last distributed stable release until 1.0.1 has been device-tested and signed with the original certificate.

The canonical privacy policy is docs/privacy-policy.json. Run `python3 tools/generate_privacy.py` after editing it; the generated offline privacy.js and public docs/privacy.html must match (`python3 tools/generate_privacy.py --check`). Do not change the public route without also updating the fixed Android browser URI.

## Browser development and smoke test

Serve app/src/main/assets/ using any local HTTP server to preview the same UI. Install Node.js and Playwright and a Chromium/Chrome executable to run:
`CHROMIUM=/path/to/chromium node tests/smoke.cjs`

Set FULL_ANIMATION=1 to exercise the full 3.4-second rotation; otherwise the test uses the accessible reduced-motion route. SCREENSHOT_DIR optionally captures viewport screenshots. A web preview tests the UI and state handling, including the photo persistence and simulated native callback; a physical Android installation is needed to verify the camera and gallery intent behavior and haptics.

## Data safety

No INTERNET permission; the native WebView only serves a fixed allowlist of packaged assets under a private virtual HTTPS origin. Its JavaScript bridge implements theme, haptic feedback, and user-initiated camera/gallery selection. Network calls and arbitrary navigation are blocked. No app account credentials are needed; the optional Android device lock requires a secure device screen lock. Do not operate the app while driving.

Version 1.0.0 does not include cloud synchronization, background reminders, advanced analytics, friend challenges, app-store distribution or monetization.

## 1.0.2 privacy and security test

- Android Keystore AES-256-GCM encryption with random IVs and purpose-bound authenticated data protects current storage records. Legacy state and IndexedDB photo blobs are converted without changing their storage keys; a failed conversion leaves the record intact and stops startup. Removed or overwritten legacy bytes might remain in underlying storage files; this is not forensic erasure.
- Optional native device authentication (strong biometrics or device credential on Android 11+, device credential on API 23–29). Lock covers the UI on backgrounding; Android screenshot blocking is enabled while locked. Device authentication is an app UI gate, not a separate biometric-bound encryption key.
- Reset uses Android's app-data clearing API after explicit native confirmation. Custom activity titles are no longer shared with launcher widgets.
- Phase 2 signing is isolated from both the stable installation and earlier test installation. The matching Phase 1 migration base and Phase 2 test APK share a CI-generated test key within the same run. Never uninstall stable MoodMix to test these APKs. Native Keystore, lock, photo migration, and erase behavior require Android device testing; browser tests exercise the JavaScript protocol using a mock bridge.

## 1.0.3 lock-screen polish

The native lock cover uses a responsive, scrollable MoodMix-branded layout with its own system-bar colors and a prominent unlock action. Authentication, screenshot protection, encryption, and deletion semantics are unchanged. The lock test builds use a new isolated package (`com.sanjay.moodmix.locktest`) so the CI test signer cannot conflict with an existing test installation.

## 1.0.4 — credential choice and Play preparation

The lock cover always provides a phone PIN, pattern or password option; Android 11+ devices with a currently usable strong biometric also show a separate biometrics option. Lock enable/disable requires device credentials. No app-specific PIN or biometric data is stored. This revision uses a new isolated test package, `com.sanjay.moodmix.credentialtest`.

Use `./build.sh --bundle` with BUNDLETOOL_JAR and BUNDLE_AAPT2 set to official tools (see CI for pinned versions). This emits a validated **unsigned** App Bundle using the existing production package. No release or upload signing key is generated. See docs/play-console-preparation.md before signing, enrolling in Play App Signing, or uploading.


## 1.0.5 — separate production identity and portable backup

The original signing key is unavailable. The new permanent production application ID is **com.sanjay.moodmix.app**; the original app remains installed as com.sanjay.moodmix and retains its data. There is no automatic migration from old versions without an export. The separate backup test package com.sanjay.moodmix.backuptest can create password-protected portable backups for import into this new production app. See docs/backup-migration.md. The CI unsigned APK/AAB contain the new production identity. Do not install or publish until the new permanent signing key, certificate fingerprint, and real-device side-by-side restore have been verified. The release guard requires the public-only SHA-256 pin in docs/release-certificate.sha256, never a private key in the repository.

### Permanent signing identity for the new package

The owner-authorized new production certificate is recorded in `docs/release-certificate.sha256`. The release key is a password-protected RSA 3072-bit PKCS12 keystore stored privately outside source control. The first signed APK and AAB for com.sanjay.moodmix.app were verified with this exact certificate and unchanged app payloads. They are not yet published and the owner must install and verify the signed APK on a device before final release. The legacy app and its download remain unchanged.
