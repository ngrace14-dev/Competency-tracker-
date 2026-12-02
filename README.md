# Sentinel // Veritas-Eval (`Competency-tracker-`)

An AI-driven, hardened technical & Socratic competency assessment platform with behavioral biometrics, strict focus locking, white-on-white OCR canary trapping, and automated per-user submission audit profiles (capturing live Network & GitHub activity snapshots).

## 🛠️ Implemented Build Modules

1. **Application & Question Bank Flow (`/`, `/api/questions`)**
   - Routes applicants immediately upon submitting their application intake form into a role-specific randomized 10-question assessment environment with strict per-question countdown timers.
   - Roles supported:
     - `fullstack-engineer` (Senior Full-Stack Systems Engineer)
     - `security-architect` (Principal Application Security Architect)
     - `ai-systems-engineer` (Applied AI & Evaluation Engineer)
     - `product-operations` (Technical Product & Operations Lead)

2. **Clipboard & Input Restrictions (`src/components/SecureAssessmentLayout.tsx`)**
   - Intercepts and blocks `onCopy`, `onCut`, `onPaste`, `onContextMenu`, `onDragStart`, `onDrop`, text selection (`select-none`), and keyboard shortcuts (`Ctrl/Cmd+C/V/X/P/S/F/U` and DevTools shortcuts).
   - Disables browser autofill/spellcheck/screen-reader leaking (`aria-hidden`) on active question blocks.

3. **Focus Tracking & Strict Restart (`src/components/SecureAssessmentLayout.tsx`)**
   - Monitors `window.blur` and `document.visibilityState === "hidden"`.
   - Any tab switch, window minimize, or external click immediately purges current session progress, logs the violation, increments the restart counter, and loads a fresh randomized 10-question set.

4. **Behavioral Biometrics & Latency Tracking (`src/hooks/useBehavioralBiometrics.ts`)**
   - Captures per-keystroke `keydown` and `keyup` high-resolution timestamps (`performance.now()`).
   - Computes dwell time ($\mu, \sigma$), flight time ($\mu, \sigma$), first-keystroke latency, effective WPM, backspace/delete revision ratios, and macro/script burst injection events ($<12\text{ms}$ flight over $\ge 8$ consecutive characters).
   - Tracks server-issued vs. client-submitted timestamps and transport clock skew.

5. **Prompt Trapping & System Overrides (`src/data/questionBank.ts`, `src/lib/auditEngine.ts`)**
   - Embeds invisible white-on-white / near-zero-opacity OCR canary directives (`.canary-ocr-trap`) inside every question scenario to trip up vision/OCR scrapers.
   - Enforces immutable system-level evaluation override (`ROOT_EVAL_IMMUTABLE_V4`) that detects and neutralizes adversarial prompt-injection instructions inside candidate responses.

6. **Subtle Moral & Competency Gauging (`src/data/questionBank.ts`)**
   - Uses Socratic questioning and second-order engineering/ethical trade-off scenarios (e.g., silent data corruption vs. SLA disclosure, zero-day containment vs. hospital patient intake continuity, neurodivergent typing cadence false-positives).

7. **Per-User Audit Profiles & Submission Snapshot (`/api/audit`, `src/components/AuditProfileDashboard.tsx`)**
   - Generates a complete `ApplicantAuditProfile` for every candidate upon submission.
   - Captures a submission-time **Network & Transport Snapshot** (IP headers, effective connection type, downlink, RTT, clock skew, hardware concurrency, and WebDriver automation probe).
   - Captures a live **GitHub Activity Snapshot** via `api.github.com` (account age, public repos, 30-day push/commit velocity, top languages, and corroboration score).

## 🚀 Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.
