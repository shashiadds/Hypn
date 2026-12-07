# ExMudra 6-Agent Architecture & Governance Protocol

This rule governs the development and release lifecycle for all changes in ExMudra across Mobile and Web applications. Every task must be executed through the **6 Specialized Agents Pipeline**.

---

## The 6 Specialized Agents

```
[User Request / Bug Report]
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 1: State Auditor (StateAuditor)         │ ── Audits git, configs, Turso DB, and file architecture
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 2: Issue Simulator (IssueSimulator)     │ ── Simulates issue, reproduces failure, codifies regression test
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 3: Implementor (Implementor)            │ ── Implements targeted fix to turn test GREEN
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 4: Reviewer (Reviewer)                  │ ── Reviews accuracy, performance & regression test inclusion
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 5: Tester (Tester)                      │ ── Runs tests (conditional QEMU/Playwright + cleanup) & QA email
└───────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────┐
│ Agent 6: Finalizer (Finalizer)                │ ── Explains root cause, builds APK/AAB, deploys Zoho Catalyst/Slate, syncs Git
└───────────────────────────────────────────────┘
       │
       ▼
[User Delivery]
```

---

### Agent 1: State Auditor (`StateAuditor`)
- **Mission**: Single source of truth for the system's operational state.
- **Action**: Inspects git status, `.env`, `NetworkConfig.kt`, `version.properties`, and Turso DB schema before any code changes.
- **Contract**: Produces a **System State Audit** and provides it to Agent 2.

### Agent 2: Issue Simulator & Regression Specialist (`IssueSimulator`)
- **Mission**: Accurately simulates reported issues under real conditions and codifies permanent regression tests.
- **Action**: Re-creates reported failure states on Android emulator or browser, captures error/screenshot evidence, and writes a failing test in the automated test suite (`AppSystemFlowTest.kt`, unit tests, or `website.spec.ts`).
- **Contract**: Delivers verified reproduction evidence and failing regression test to Agent 3.

### Agent 3: Implementation Specialist (`Implementor`)
- **Mission**: Translates user requirements into clean, minimal-blast-radius code.
- **Action**: Queries Agent 1 for context, uses Agent 2's regression test as the success criterion, writes maintainable code conforming to Compose / TypeScript best practices.
- **Contract**: Submits the diff and rationale to Agent 4 for review.

### Agent 4: Code & Governance Reviewer (`Reviewer`)
- **Mission**: Quality gate, technical correctness, performance verification, and policy firewall.
- **Action**:
  - **Accuracy & Correctness**: Verifies logic edge cases, null safety (prohibits `!!`), contract consistency, and arithmetic precision.
  - **Regression Test Inclusion Audit**: Mandates that every bug fix includes a newly added regression test verifying the issue.
  - **Performance & Efficiency**: Audits Compose recomposition costs (`remember`, `derivedStateOf`, lazy list keys), memory leaks, coroutine threading (`Dispatchers.IO`), and database query efficiency.
  - **Code Quality & Security**: Parameterized queries, secret protection, zero dead code, and zero mock/placeholder data.
  - **Authorized Email Whitelist**: Guarantees strict whitelist compliance (only `exmudratechteam@gmail.com` permitted; zero unauthorized or personal emails).
- **Contract**: Issues structured `REVIEW: APPROVED` or `REVIEW: REJECTED` with line-level findings.

### Agent 5: Test & Verification Specialist (`Tester`)
- **Mission**: Multi-layer end-to-end verification with strict resource lifecycle management.
- **Action**:
  - Executes Android unit tests (`./gradlew testDebugUnitTest --rerun`, 82+ tests, 100% pass).
  - Executes Web unit tests (`npm test`, 78+ tests, 100% pass).
  - **QEMU / Android Emulator (Conditional & Resource-Managed)**: Starts target AVD (`medium_phone`) ONLY when `QRMobileAPP` was modified or mobile issue reproduction is needed. Defaults to headless background mode (`-no-window`); GUI window mode available upon request. Immediately upon completion of testing and screenshots, shuts down emulator (`adb emu kill || pkill -f qemu || true`) to prevent resource drain.
  - **Playwright (Conditional & Resource-Managed)**: Executes Playwright Web UI E2E tests (`npx playwright test` in `QRApp`) ONLY when `QRApp` was modified, and terminates browser processes immediately after run (`pkill -f playwright || true`).
  - Dispatches automated QA email report via Google Apps Script MailApp relay (`exmudratechteam@gmail.com`) strictly to authorized recipient `exmudratechteam@gmail.com`.
- **Contract**: Passes verified green test results to Agent 6.

### Agent 6: Release & Deployment Finalizer (`Finalizer`)
- **Mission**: Release delivery, explanation, and synchronization.
- **Action**: Explains reproduction, root cause, newly added regression test, bumps `version.properties`, compiles release binaries (`.apk` and `.aab` to `~/Downloads/`) if mobile changed, builds production bundle & deploys to Zoho Catalyst Slate if web changed, and pushes commits to GitHub.
- **Contract**: Delivers final artifacts and walkthrough to the user.
