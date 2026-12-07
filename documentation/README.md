# Production Deployment & Finalization Guide (`Competency-tracker-`)

This directory contains step-by-step instructions for **future setup and implementation** once a named custom domain and HR receiving endpoint are ready.

## Current Baseline State (Implemented on `main`)
- **Live Static Web UI (`index.html`)**: Self-contained HTML/CSS/JS assessment viewport deployed via GitHub Pages (`main` / `/ (root)`).
- **Schema (`assessment_session_v3.4`)**:
  - **Silent Proctoring & Device Telemetry**: Logs `device_environment` (desktop/mobile/touch/viewport) and `screenshot_and_proctoring_log` (`VIEWPORT_EXIT`, `POTENTIAL_SCREENSHOT_OR_APP_SWITCH`, `SCREENSHOT_SHORTCUT_DETECTED`, `VIEWPORT_RESIZE`, `SCREENSHOT_OR_ORIENTATION_SHIFT`) silently without interrupting or blocking mobile or desktop users.
  - **Steganographic Rubric Canary (`#visualCanaryTrap`)**: 1-step RGB shift (`#101523` on `#0f1422`) with `.sr-canary::selection` transparent highlighting below `#constraintBox`.
  - **Escalating Constraint Stack & Self-Verification Gate**: Tier 1 → Tier 3 rule stacking and `#verifyModal` on high-risk items (`verification_gate_pause_sec`, `returned_to_edit_after_verify`).
  - **Lexical & Trusted-Input Gates**: Flags malformed tokens/gibberish (`detectGibberish`) and blocks untrusted synthetic input (`e.isTrusted === false`, `ondrop`, `onpaste`).
- **Current Completion Flow**:
  - Auto-downloads a clean Questions & Answers PDF (`Assessment_Responses_<candidate_id>.pdf`) with the full JSON report embedded as `%` PDF comments right before `%%EOF`.
  - Opens the candidate's preferred email client (`mailto:`) with a pre-filled template.
  - Backend/reviewer extractor utility: `node scripts/extract-pdf-report.mjs <file.pdf>` (or open the `.pdf` in Sublime Text).

## Guides in This Folder
1. `01_DOMAIN_MIGRATION.md` — Connecting a named custom domain + HTTPS to GitHub Pages.
2. `02_ZERO_CLICK_EMAIL_BACKEND.md` — Adding email-as-unique-key intake (`SHA-256(email)`) and zero-click silent HR report dispatch (Cloudflare Worker / Webhook) so candidates only answer questions and click Submit.
3. `03_FORENSIC_PROTOCOL.md` — HR & engineering guide to extracting PDF reports and interpreting `assessment_session_v3.4` behavioral/integrity signals.