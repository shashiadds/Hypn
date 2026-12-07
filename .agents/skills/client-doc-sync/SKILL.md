---
name: client-doc-sync
description: Monitors, reads, and processes client bugs and feature requests from the shared Google Doc (https://docs.google.com/document/d/1zlxGZzq8iHiF0ESAXkr85EHQPYZoBRAWmsX35OqHVO0/edit?usp=sharing), executes fixes through the 6-Agent pipeline, and updates resolution notes.
---

# Client Google Doc Synchronization & Autonomous Resolution Skill (`client-doc-sync`)

## 1. Overview & Objective
This skill automates continuous synchronization between the client-facing Google Doc bug tracker and the ExMudra engineering pipeline.
Whenever the user asks:
- *"Check for new bugs in the sheet / doc"*
- *"Read the client feedback document"*
- *"Check if client has added any requests and fix them"*
- *"Update the client doc with recent fixes"*

This skill automatically fetches the latest live version of the shared Google Doc, parses all actionable bug reports and feature requests, passes them through the **6-Agent Architecture**, turns them into passing code with regression tests, and logs the resolutions.

* **Target Shared Google Doc**: [ExMudra Client Bug Tracker](https://docs.google.com/document/d/1zlxGZzq8iHiF0ESAXkr85EHQPYZoBRAWmsX35OqHVO0/edit?usp=sharing)
* **Document ID**: `1zlxGZzq8iHiF0ESAXkr85EHQPYZoBRAWmsX35OqHVO0`
* **Sync Script**: `node scripts/sync-client-doc.cjs`
* **Local Mirrored Tracker**: `CLIENT_FEEDBACK_TRACKER.md`

---

## 2. Operational Workflow

```mermaid
flowchart TD
    Prompt["User Prompt: 'Check client doc and fix bugs'"] --> Step1
    
    subgraph Step1 ["Step 1: Document Inspection"]
        Fetch["Run: node scripts/sync-client-doc.cjs"]
        Parse["Parse Actionable Items (BUG-XXX / FEAT-XXX)"]
    end
    
    Step1 --> Decision{"Any Actionable Items?"}
    
    Decision -->|No Open Items| Done["Report clean state: 'No pending client items'"]
    Decision -->|New Bugs / Features Found| Pipeline["6-Agent Execution Pipeline"]
    
    subgraph Pipeline ["Step 2: 6-Agent Resolution Engine"]
        A1["Agent 1 (StateAuditor): Inspect Git, Turso & Configs"]
        A2["Agent 2 (IssueSimulator): Codify Failing Regression Test"]
        A3["Agent 3 (Implementor): Surgical Fix + Update All Modular Docs"]
        A4["Agent 4 (Reviewer): 18-Point QA Checklist Audit"]
        A5["Agent 5 (Tester): Android & Web Test Suites + Live Smoke"]
        A6["Agent 6 (Finalizer): Bump Version, Build APK/AAB / Deploy Slate"]
        
        A1 --> A2 --> A3 --> A4 --> A5 --> A6
    end
    
    Pipeline --> Step3
    
    subgraph Step3 ["Step 3: Document Update & Client Reporting"]
        UpdateLocal["Update CLIENT_FEEDBACK_TRACKER.md (Status: Resolved)"]
        UpdateDoc["Sync Status & Target Version in Google Doc"]
        ClientReport["Deliver release notes & binaries to Client"]
    end
```

---

## 3. Step-by-Step Execution Guide

### **Step 1: Fetch Live Client Feedback**
Run the automated sync tool:
```bash
node scripts/sync-client-doc.cjs
```
This utility:
1. Connects to the live Google Doc via HTTPS.
2. Filters out empty template placeholders.
3. Identifies all items where `Status != 'Resolved'` and `Status != 'Released'`.
4. Saves a structured snapshot to `CLIENT_FEEDBACK_TRACKER.md`.

### **Step 2: Execute Fixes via the 6-Agent Protocol**
For each open item found:
1. **Simulate & Author Test**: Agent 2 must author a dedicated failing regression test (`AppSystemFlowTest.kt` for mobile, `*.test.ts` for web/API).
2. **Implement**: Agent 3 implements the minimal clean fix to make tests pass.
3. **Keep Docs Synchronized**: Agent 3 concurrently updates `SYSTEM_FEATURES_AND_SPECIFICATION.md`, `specifications.md`, `techstack.md`, `features.md`, `reference.md`, `architecture.md`, `security.md`, and `testing.md`.
4. **Review Firewall**: Agent 4 enforces the 18-Point Governance checklist.
5. **Verify**: Agent 5 runs `./gradlew testDebugUnitTest --rerun` (Android) and `npm test` + `npm run verify:live` (Web/Backend).
6. **Finalize**: Agent 6 increments `version.properties`, builds release APK/AAB, deploys to Catalyst/Slate, and commits to Git.

### **Step 3: Record Resolution & Update the Client**
1. Mark the item in `CLIENT_FEEDBACK_TRACKER.md` as **Resolved** with the released version number (e.g. `v1.0.137`).
2. Provide the updated row for the client's summary table:
   ```markdown
   | BUG-002 | 13/11/2026 | [Title] | Mobile App | High | Resolved in v1.0.137 |
   ```
3. Deliver signed release binaries from `~/Downloads/` to the client.

