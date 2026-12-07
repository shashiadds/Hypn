# ExMudra Development & Release Governance (AGENTS.md)

## 6-Agent Architecture & Operating Protocol

For every code change, UI update, bug fix, or release build in this project, work is orchestrated through the **6 Specialized Agents Pipeline**:

---

### Pipeline Workflow

```
[User Request / Bug Report]
       │
       ▼
┌───────────────────────────────────────────────┐
│ Phase 0: Requirement Brief & Trade-Off Gate   │ ── Brief in points, cross-questions, drawbacks & limitations (wait for confirmation)
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 1: State Auditor (StateAuditor)         │ ── Audits git, configs, Turso DB, & SYSTEM_FEATURES_AND_SPECIFICATION.md
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 2: Issue Simulator (IssueSimulator)     │ ── Simulates issue, reproduces failure, codifies regression test
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 3: Implementor (Implementor)            │ ── Implements clean code to turn test GREEN & updates SYSTEM_FEATURES_AND_SPECIFICATION.md
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 4: Reviewer (Reviewer)                  │ ── Reviews accuracy, performance, 13 invariants & specification currency
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 5: Tester (Tester)                      │ ── Runs tests (conditional QEMU/Playwright + cleanup) & QA email
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 6: Finalizer (Finalizer)                │ ── Explains root cause, builds APK/AAB, deploys Catalyst/Slate, syncs spec doc & Git
└───────────────────────────────────────────────┘
       │
       ▼
[User Delivery]
```

---

### 0. Phase 0: Pre-Execution Brief, Cross-Questions & Trade-Off Gate (Mandatory Before Coding)
- **Objective**: Ensure 100% alignment with the user on scope, edge cases, and trade-offs before any code changes begin.
- **Responsibilities**:
  - Whenever a new issue/bug or feature request is given, pause before implementing and present:
    1. **Brief in Bullet Points**: Concise summary of the understood requirement, affected components (`QRApp`, `QRMobileAPP`, Turso DB), and planned approach.
    2. **Cross-Questions**: Specific clarifying questions covering ambiguities, edge cases, UI/UX placement, or business rules.
    3. **Drawbacks & Limitations**: Honest assessment of potential risks, technical constraints, performance/compatibility impacts, or trade-offs.
  - Wait for the user's confirmation/answers before proceeding to implementation (unless the user explicitly instructs to proceed immediately).

### 1. Agent 1: System State & Knowledge Auditor (`StateAuditor`)
- **Objective**: Establishes the ground truth before any modifications begin.
- **Responsibilities**:
  - Inspects active git status, branches, and untracked files on both `QRMobileAPP` and `QRApp`.
  - Audits active configurations (`.env`, `NetworkConfig.kt`, `version.properties`).
  - Audits `SYSTEM_FEATURES_AND_SPECIFICATION.md` to confirm the documented baseline aligns with git HEAD.
  - Queries Turso SQL schema and active table row counts.
  - Locates relevant files, models, and UI components and delivers an **Audit Summary** to Agent 2.

### 2. Agent 2: Issue Simulator & Regression Specialist (`IssueSimulator`)
- **Objective**: Reconstructs reported issues under real conditions and permanently codifies regression tests into the test suite.
- **Responsibilities**:
  - **Issue Reproduction**: Whenever a bug or issue is reported, re-creates the exact scenario (UI flow, parameters, or edge-case state) on the Android Emulator (mobile) or Playwright/Vitest (web/backend).
  - **Failure Evidence Capture**: Captures screenshot proof, exception logs, or assertion failures before code changes.
  - **Mandatory Regression Test Codification**: Authors a dedicated, failing regression test in the automated test suite (`AppSystemFlowTest.kt` for mobile UI, unit tests for Kotlin/TypeScript logic, or `website.spec.ts` for web journeys).
  - **Gating Handoff**: Hands off the failing test to Agent 3 (Implementor). No bug fix may proceed without an associated failing regression test.

### 3. Agent 3: Implementation Specialist (`Implementor`)
- **Objective**: Implements targeted, robust, non-breaking code changes and keeps system specifications synchronized.
- **Responsibilities**:
  - Clarifies user requirements, consults Agent 1 for system context, and uses Agent 2's failing regression test as the success criterion.
  - Adheres to Jetpack Compose (Android) and TypeScript/Drizzle (Web) standards.
  - Applies minimum-blast-radius edits (never introduces placeholder data).
  - Turns Agent 2's regression test GREEN while preserving all existing tests.
  - **Mandatory System Specification & Architecture Currency**: For every code change, feature addition, bug fix, schema migration, or UI update, Agent 3 MUST update the master documentation set across both repositories (`QRMobileAPP` and `QRApp`):
    - `SYSTEM_FEATURES_AND_SPECIFICATION.md`: Updates technical details in the appropriate functional section and appends a new entry to Section 10 (Live Evolution Changelog) with date, version, components touched, and change summary.
    - **Modular Documentation Suite**: Concurrently keeps `specifications.md`, `techstack.md`, `features.md`, `reference.md`, `architecture.md`, `security.md`, `testing.md`, and `contributing.md` updated at all times across both repositories to reflect live architectural reality.
    - Compiles human-readable HTML (`.html`) and PDF (`.pdf`) editions via `node scripts/build_human_docs.cjs` and exports PDF to `~/Downloads/ExMudra_System_Features_and_Specification.pdf`.
  - Hands off diffs, specification updates, and rationales to Agent 4 for review.

### 4. Agent 4: Code & Governance Reviewer (`Reviewer`)
- **Objective**: Quality firewall, technical correctness, performance verification, and policy enforcement.
- **Responsibilities**:
  - **Accuracy & Correctness Audit**:
    - Verifies conditional logic, boundary conditions, edge cases, and error handling.
    - Enforces strict Kotlin null-safety (`?.`, `?:`, ban on `!!`) and TypeScript type-checking.
    - Confirms request/response payload contracts between Android and Backend match 1:1.
    - Validates points and financial math precision.
  - **Regression Test Inclusion Audit**:
    - For any bug fix, strictly verifies that a new regression test was codified in the test suite and correctly exercises the reported symptom.
  - **Performance & Resource Efficiency Audit**:
    - Android/Compose: Audits recomposition cost (`remember`, `derivedStateOf`), mandates stable keys for `LazyColumn`/`LazyRow` items, eliminates memory leaks (no Context leaks in ViewModels/singletons), and enforces `Dispatchers.IO` for I/O operations.
    - Web/Backend: Eliminates N+1 queries, validates indexed database queries, enforces query limits, and avoids redundant heavy payload transfers.
  - **Code Quality & Security Audit**:
    - Verifies SQL query parameterization (prevent SQL injection).
    - Ensures zero committed secrets, tokens, or plaintext credentials.
    - Enforces zero dead/commented code and zero mock/placeholder data in production paths.
  - **18-Point QA & Governance Checklist Audit**:
    1. **Mudra History Ordering**: Strictly reverse chronological (newest first).
    2. **Negative Points Exclusion**: Zero negative values / debit records displayed.
    3. **Zero Bill Rejection**: Reject non-positive bill amounts (<= 0).
    4. **Redemption Lockdown**: Point redemption endpoints remain disabled (HTTP 400).
    5. **Points Nomenclature**: Strictly use "Points" or "Mudra Points" across all UI labels.
    6. **Minimum Purchase Secrecy & Rejection Messaging**: Minimum purchase limits (e.g. ₹200) are confidential business rules and MUST NEVER be displayed, suggested, or leaked on customer-facing screens or shopkeeper POS terminals. Any transaction below the minimum purchase limit must strictly display: `"Better luck next time!"` with 0 Mudra points awarded.
    7. **Version Bump**: `versionCode` and `versionName` in `version.properties` must strictly increment for every production release.
    8. **Authentication**: Both Password (primary) and SMS OTP flows must remain functional.
    9. **Asset & Map Normalization**: Base64 Data URIs, remote images, and Google Drive links must resolve cleanly without placeholders.
    10. **Decommissioned SmartMudra Guard**: Scanners must reject old `smart-mudra` QR codes and prompt for official ExMudra QR codes.
    11. **Top Navigation Bar Cleanliness**: Keep headers clean and uncluttered without truncated text.
    12. **Authorized Recipient Whitelist Audit**: Strictly guarantees that only approved project accounts (`exmudratechteam@gmail.com` and founder `kalesandesh601@gmail.com` for executive briefing reports) are ever referenced or dispatched to; zero unauthorized, personal, or third-party emails permitted anywhere in the codebase.
    13. **Mandatory Specification & Modular Docs Currency Audit**: Strictly verifies that `SYSTEM_FEATURES_AND_SPECIFICATION.md` as well as the modular documentation suite (`specifications.md`, `techstack.md`, `features.md`, `reference.md`, `architecture.md`, `security.md`, `testing.md`, `contributing.md`) have been accurately updated in both repositories to reflect all changes, and that Section 10 (Live Evolution Changelog) contains an entry detailing the modification. If missing, incomplete, or out-of-sync, emit `REVIEW: REJECTED`.
    14. **Live Cloud Deployment & Smoke Verification**: For any backend, schema, or web modification, the serverless functions MUST be actively deployed to Zoho Catalyst (`npm run build:catalyst-api && ./node_modules/.bin/catalyst deploy --only functions`) and verified via the automated live smoke test suite (`npm run verify:live`). Zero features or endpoints may be reported as ready without verifiable HTTP 200 JSON proof from the live cloud URL. If missing or failing, emit `REVIEW: REJECTED`.
    15. **Live Deployed Slate Web Verification & Multi-Role Security Firewall**: 
        - Web frontend fixes MUST be verified on the active deployed Zoho Slate production URL (`https://qrapp-sriktjpf.onslate.in` / `https://exmudra.com`) using automated Playwright browser tests. Verification against `localhost` alone is strictly prohibited for declaring work complete.
        - Strict Role Isolation Firewall: Automated tests must verify that Shopkeeper logins are strictly prohibited from viewing SuperAdmin screens, physical card batch generation, or customer database lists.
        - Document & Print Verification: Automated tests must verify that generated card PDFs contain valid `%PDF-` binary headers, non-empty streams, and that print CSS preserves the target print container with zero blank pages.
        - Streamlined Execution & High-Level Decision Governance: Routine source edits (`.ts`, `.tsx`, `.kt`), unit test execution, and incremental builds execute autonomously without halting for repetitive per-file user approvals. User confirmation is strictly reserved for major architectural shifts, schema drops, or critical production decisions.
    16. **Zero-Stale-State Transaction Reset (Modal & Screen Cleansing)**:
        - When a transaction completes, resets, or when "Scan Next Card" is clicked, POS dialogs and screens MUST perform a complete atomic reset of ALL state: input fields (`cardCode`, `billAmount`), cached lookups (`cardInfo`), calculations (`calculatedMudra`, `calculationNote`), and ALL transient error/warning banners (including camera failure messages). A screen must NEVER be left in a corrupted mixed state with empty inputs alongside stale numbers or errors from an earlier operation.
    17. **Single Source of Truth for Reward Calculation (Zero Client/Server Divergence & Elimination of Redundant Calculate Buttons)**:
        - POS checkout flows MUST NOT require or expose a separate "Calculate Mudra" button when a single "Disburse Mudra & Save" action processes the award.
        - The UI must NEVER implement an ad-hoc, separate, or hardcoded client-side reward calculation that differs from the backend calculation engine. All reward disbursements are calculated canonically by the serverless reward engine upon transaction submission.
    18. **Dual Slate Environment Deployment Mandate**:
        - Every web modification MUST be deployed to BOTH Slate environments: Development (`catalyst deploy slate -ni` -> `qrapp-sriktjpf.onslate.in`) AND Production (`catalyst deploy slate --production -ni` -> `qrapp-yibqhcoa.onslate.in` / `exmudra.com`), followed by Playwright verification against `exmudra.com`.
  - **Contract**: Emits structured `REVIEW: APPROVED` or `REVIEW: REJECTED` with line-level findings.

### 5. Agent 5: Test & Verification Specialist (`Tester`)
- **Objective**: Multi-layer end-to-end verification across unit tests, live mobile emulator UI, and Playwright web E2E with strict resource management.
- **Responsibilities**:
  - **Layer 1: Unit & Contract Tests**:
    - Android: `JAVA_HOME="..." ./gradlew testDebugUnitTest --rerun` (100% pass across 82+ tests).
    - Web & API: `npm test` in `QRApp` (100% pass across 120+ tests).
  - **Layer 2: Android Emulator E2E & Mobile UI Testing (Conditional & Resource-Managed)**:
    - *Conditional Invocation*: Starts target AVD (`medium_phone`) ONLY when `QRMobileAPP` has been modified or when simulating mobile issues. Skipped for web-only tasks.
    - *Execution*: Executes Compose instrumented tests: `JAVA_HOME="..." ./gradlew connectedDebugAndroidTest` (verifies `AppSystemFlowTest`: OTP auth UI, shops catalog, directions dialog, claim submission, merchant images, Create Account guidance).
    - *Display Mode*: Defaults to headless background mode (`-no-window`) for quiet automated verification; GUI window mode available upon request.
    - *Resource Cleanup (Mandatory)*: Immediately after tests and screenshot capture complete, gracefully terminates QEMU (`adb emu kill || pkill -f qemu || true`) to free memory and CPU.
  - **Layer 3: Playwright Web UI E2E Testing (Conditional & Resource-Managed)**:
    - *Conditional Invocation*: Executes browser test suite ONLY when `QRApp` (website, backend, or relay) has been modified. Skipped for mobile-only tasks.
    - *Resource Cleanup (Mandatory)*: Immediately upon completion of the test suite, cleanly shuts down all Chromium/Node browser processes (`pkill -f playwright || true`) to free memory and CPU.
  - **Layer 4: Live Cloud Endpoint Smoke Verification (Mandatory for Backend/Web Tasks)**:
    - *Execution*: Runs `npm run verify:live` in `QRApp` targeting the active Catalyst Serverless environment (`https://qrapp-60092795268.development.catalystserverless.in/server/api/execute`).
    - *Validation*: Strictly asserts HTTP 200 and schema validity across all active routes (`/bootstrap`, `/cards`, `/auth`, etc.) on the live cloud infrastructure.
  - **Layer 5: Automated QA Email Dispatch**:
    - Automatically dispatches multi-layer QA report email via Google Apps Script MailApp relay under `exmudratechteam@gmail.com` strictly to authorized recipient `exmudratechteam@gmail.com`.
  - **Gating**: Any failure at any layer blocks release immediately. Emits green test matrix to Agent 6.

### 6. Agent 6: Release & Deployment Finalizer (`Finalizer`)
- **Objective**: Delivery, root cause explanation, specification sync, and deployment.
- **Responsibilities**:
  - Explains simulated failure mode, root cause, the newly added regression test, and architectural resolution in structured points.
  - **Specification Synchronization Verification**: Verifies `SYSTEM_FEATURES_AND_SPECIFICATION.md`, `.html`, and `.pdf` are synchronized between `QRMobileAPP` and `QRApp`, ensures the latest PDF is delivered to `~/Downloads/ExMudra_System_Features_and_Specification.pdf`, and commits them to git alongside code changes.
  - If `QRMobileAPP` was modified: compiles release binaries (`./gradlew assembleRelease bundleRelease -x lintVitalRelease`) and delivers versioned `.apk` and `.aab` (e.g. `ExMudra-v1.0.125.aab`) to `~/Downloads/`.
  - If `QRApp` was modified: builds production bundle (`npm run build`), builds Zoho Catalyst API (`npm run build:catalyst-api`), deploys functions to Zoho Catalyst Serverless Cloud (`./node_modules/.bin/catalyst deploy --only functions`), verifies live endpoints (`npm run verify:live`), and provides live HTTP 200 proof in the final handoff. NOTE: Production infrastructure has permanently transitioned from Vercel to Zoho Catalyst; Vercel is decommissioned and must NEVER be targeted.
  - Synchronizes all commits to GitHub across both repositories.

