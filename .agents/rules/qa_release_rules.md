# Mandatory QA, Verification, and Release Protocol for ExMudra

This rule is MANDATORY for all future code modifications, UI updates, and production deployments across ExMudra (Mobile App & Web Backend).

---

## 1. Automated Test Execution Gate
Before any release or production deployment, all 3 test tiers MUST achieve 100% PASS rate (0 failures, 0 errors):
1. **Unit & Contract Tests**:
   - **Android (`QRMobileAPP`)**: `./gradlew testDebugUnitTest --rerun` (82+ unit tests).
   - **Web & API (`QRApp`)**: `npm test` (78+ unit tests).
2. **Android Emulator E2E & Mobile UI Testing**:
   - Run Compose UI instrumented tests on emulator `medium_phone`: `./gradlew connectedDebugAndroidTest`.
   - Verify live app launch via ADB and capture verification screenshot proof.
3. **Playwright Web UI E2E Testing**:
   - Run full browser test suite in `QRApp`: `npx playwright test`.
   - Covers customer reward flow, shop view authentication, and admin security.

---

## 2. QA Release Checklist Compliance
Every build must strictly comply with the 11 verification points documented in `EXMUDRA_TEST_SCENARIOS_AND_EDGE_CASES.xlsx`:
1. **Mudra History Ordering**: Newest transactions must always appear first.
2. **Negative Points Exclusion**: Zero negative values shown; debit or negative transactions filtered out.
3. **Zero Bill Rejection**: Reject purchase amounts <= 0 with explicit error message.
4. **Redemption Lockdown**: Point redemptions and P2P transfers remain disabled (HTTP 400).
5. **Points Nomenclature**: Always use "Points" or "Mudra Points", never currency symbols.
6. **Minimum Purchase Confidentiality**: Thresholds are secret and NEVER displayed to customers.
7. **Version Code & Name Bump**: `versionCode` and `versionName` in `version.properties` MUST strictly increment before building release bundles.
8. **Authentication Dual-Mode**: Both Password and Mobile OTP flows must remain operational with password sign-in as primary.
9. **Image & Map Normalization**: Base64 Data URIs, remote URLs, and Google Drive links must render crisply without placeholders.
10. **Decommissioned SmartMudra Guard**: Reject legacy URLs with clear redirection to official ExMudra QR codes.
11. **Top Bar Cleanliness**: Keep top navigation headers uncluttered without cropped user labels.

## 3. Mandatory Regression Test Addition for Reported Issues
Whenever a user reports a bug, defect, or unexpected behavior:
1. **Simulation First**: Agent 2 (`IssueSimulator`) must simulate and reproduce the failure scenario.
2. **Permanent Codification**: A new regression test MUST be added to the automated test suite (`AppSystemFlowTest.kt`, unit tests, or `website.spec.ts`) before code fixes begin.
3. **Review Gating**: Agent 4 (`Reviewer`) must reject any bug-fix PR that lacks an accompanying regression test.

---

## 4. Resource Lifecycle Management (QEMU & Playwright)
- **Conditional Invocation**:
  - Launch QEMU Android Emulator ONLY when `QRMobileAPP` is modified or mobile issues are simulated.
  - Launch Playwright ONLY when `QRApp` is modified.
- **Mandatory Process Termination**:
  - Immediately upon completion of tests, terminate QEMU (`adb emu kill || pkill -f qemu || true`).
  - Immediately upon completion of Playwright, terminate all browser instances (`pkill -f playwright || true`).

---

## 5. Mandatory Automated Test Results Email
After tests are verified, the agent must automatically dispatch an email report:
- **Relay Method**: Google Apps Script `MailApp` API relay.
- **Strict Recipient Whitelist**: ONLY `exmudratechteam@gmail.com`. All other, personal, or third-party addresses are strictly prohibited.

---

## 6. Release Artifacts Delivery
- Generate signed APK and AAB: `./gradlew assembleRelease bundleRelease -x lintVitalRelease`.
- Copy both signed `.apk` and `.aab` to `~/Downloads/`.
- Synchronize all commits to the remote GitHub repository.
