# MoodMix — Play Console preparation (draft)
Version 1.0.5 • version code 10 • 1 January 2027

This is a working checklist, not a representation that Google Play has approved MoodMix. Verify the final answers against the exact signed bundle, actual distribution practices, and the live Play Console forms before submitting.

## Release facts

| Item | Value |
|---|---|
| Production application ID | `com.sanjay.moodmix.app` |
| Version | 1.0.5 (10) |
| Minimum / target Android API | 23 / 36 |
| Distribution artifact | Verified AAB signed with new app certificate; confirm Play upload certificate before upload |
| Ads / subscriptions / purchases | None in this build |
| Accounts | None; optional device authentication is local |
| Network | No INTERNET permission; local assets only. The privacy-policy link launches the system browser at the user's request. |
| Data storage | Private WebView storage plus Android Keystore authenticated encryption; optional app lock and confirmed local reset |
| Photo access | User-selected photos or camera captures through Android intents; no broad photo/storage access |
| Store category | Lifestyle (proposed; review the available categories) |
| Public privacy URL | https://portfolio-psi-six-95.vercel.app/moodmix/privacy.html — update and verify the published text before submission |

## 1. Protect upgrade compatibility and signing

- [x] Use the approved new production identity, com.sanjay.moodmix.app. Keep the original installation com.sanjay.moodmix intact. It cannot be upgraded or export its local data without the old key.
- [x] Create the new permanent app signing key and pin its public certificate in docs/release-certificate.sha256. The owner still needs to download and maintain two independent backups. To preserve upgrades between the new sideloaded and Play distributions, enroll this new app signing key in Play App Signing; confirm Play upload certificate requirements.
- [ ] Register or select an authorized Play upload key and store it safely. Do not commit keystores, credentials or passphrases.
- [ ] Sign using the authorized Play upload certificate. The 1.0.5 candidate is already signed with the new permanent app signing certificate and validated; check whether Play accepts this certificate or requires a separate upload key. Do not upload a debug/test-signed AAB.
- [ ] Verify new production package/version, signing certificate compatibility, backup/restore and the Play-generated APK. Never uninstall the original installation to resolve a signing mismatch.

## 2. Store listing draft

**App name:** MoodMix

**Short description:** Discover activities, reflect on your mood and save private memories offline.

**Full description:**

Find something meaningful to do with MoodMix. Explore activity ideas matched to your mood, available time and energy, then build a personal collection of the moments that matter.

- Discover activity suggestions and a mix of categories.
- Record completed activities, notes, selected photos and mood reflections.
- Filter, save and personalize your activity choices.
- View memory recaps and use home screen widgets for built-in activities.
- Keep records on your device, with local encryption and optional Android device-authentication lock. Export or restore encrypted password-protected backups from version 1.0.5.

No account, ads or in-app purchases are required. Core features work offline. MoodMix provides general lifestyle and wellness ideas, not medical advice, diagnosis, treatment or crisis assistance.

**Prepared store assets:** 512×512 icon, 1024×500 feature graphic and seven phone previews from the bundled UI. Verify actual phone screenshots for submission; the updated backup controls are not yet shown in the prior store pack.

## 3. Data safety and App content guidance

The app uses mood reflections, user notes, optional photos and activity preferences locally. Google Play's data safety definition of collection concerns transmission off device, not merely local processing. The inspected release source has no network permission, outside analytics libraries, server sync, or ad SDK. Proposed answers, to review against the signed bundle:

| Form area | Proposed response or developer action |
|---|---|
| Collection | No user data transmitted off device by MoodMix, based on current source; confirm all SDKs and release channels. |
| Sharing | No app-driven sharing with a third party; user-selected camera/gallery and document-provider intents, optional encrypted backup files, and separately opened browser site remain subject to the system providers' own practices. |
| Account | No MoodMix accounts, so no account-deletion link is applicable; local deletion is available in settings. |
| Optional local data | User-created notes, photos, mood reflections and completion history; describe these in privacy policy even if not collected in the Play form. |
| Encryption | Local AES-256-GCM using Android Keystore. Do not misrepresent this as network encryption or claim protection against a compromised device. |
| Ads | No ads. |
| App access | Reviewers can access all core features without an account; app lock is optional and disabled by default. |
| Health apps | Complete the required health-apps declaration. Review whether the mood-reflection and general-wellness features fit mental/behavioral health or another applicable category in the live form. Do not assert that no health features exist without checking. |
| Content rating and target audience | Complete the IARC rating and age-group questionnaires honestly; do not choose age groups or Families eligibility without confirming the intended audience and content. |

Publish the matching revised privacy policy at the verified HTTPS URL and check its public availability. Do not submit the draft form as final until the public policy and signed app match.

## 4. Testing and launch gate

- [ ] Install the isolated APK; exercise unlock via credential and (when enrolled) biometric, cancel and background/foreground behavior; validate photo and note migration, deletion, widgets and offline use on a device. Use synthetic test records.
- [ ] Confirm an Android 23–29 credential-only path and Android 30+ credential and biometric paths on representative devices. Browser regressions alone do not test the native prompt.
- [ ] Validate the signed bundle and Play-generated install using internal testing before broader distribution.
- [ ] If using a personal Play developer account created after 13 November 2023, complete closed testing with at least 12 continuously opted-in testers for 14 days before applying for production access. Confirm the applicable account criteria in Play Console.
- [ ] Complete pre-launch report, all required declarations, screenshots, policy review and developer verification. Review any warnings before requesting production access.
- [x] Direct-download stable APK: owner approved side-by-side installation and signed release. Google Play publication remains pending the separate Play-generated APK and signing compatibility verification.

## Official references

- Target API: https://support.google.com/googleplay/android-developer/answer/11926878
- Bundle tooling: https://developer.android.com/tools/bundletool
- Command-line bundling: https://developer.android.com/build/building-cmdline
- App signing: https://developer.android.com/studio/publish/app-signing
- Data safety: https://support.google.com/googleplay/android-developer/answer/10787469
- Health declaration: https://support.google.com/googleplay/android-developer/answer/14738291
- New personal account testing: https://support.google.com/googleplay/android-developer/answer/14151465
