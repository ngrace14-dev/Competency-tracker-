# 03 — HR & Reviewer Forensic Interpretation Guide

## 1. Extracting the Hidden JSON Report From a Candidate PDF
When a candidate emails back `Assessment_Responses_<candidate_id>.pdf`:
- **Option A — CLI Extractor (Recommended):**
  ```powershell
  node scripts/extract-pdf-report.mjs path\to\Assessment_Responses_CAND-XXXXXX.pdf
  ```
- **Option B — Sublime Text / Code Editor:**
  Open the `.pdf` in Sublime Text and scroll to the bottom right above `%%EOF`. Look for:
  ```text
  % ---BEGIN_EMBEDDED_REPORT_JSON---
  % { ... }
  % ---END_EMBEDDED_REPORT_JSON---
  ```
  *(Note: Standard PDF viewers hide these `%` comments automatically. Do not re-save/print-to-PDF before extracting, as re-printing strips trailing file comments.)*

## 2. Key Fields in `assessment_session_v3.4`

### `device_environment`
- `is_mobile_or_touch`, `viewport_width` x `viewport_height`, `screen_width` x `screen_height`, `user_agent`.
- Confirms whether the candidate used a desktop browser or a mobile phone/tablet.

### `screenshot_and_proctoring_log`
- `total_blur_events` & `cumulative_away_sec`: Number of times and total seconds spent outside the assessment window.
- `screenshot_events`: Timestamped log of `VIEWPORT_EXIT`, `POTENTIAL_SCREENSHOT_OR_APP_SWITCH`, `SCREENSHOT_SHORTCUT_DETECTED` (`PrintScreen` / `Cmd+Shift+3/4/5` / `Win+Shift+S`), `VIEWPORT_RESIZE`, and `SCREENSHOT_OR_ORIENTATION_SHIFT`.
- `paste_attempts_blocked` & `untrusted_input_events_blocked`: Blocked clipboard/drag-drop/synthetic keystroke events (`e.isTrusted === false`).

### `anti_ai_honeypot` (Per Question)
- `canary_triggered_in_response`: `true` if the hidden `#101523` rubric note word (`meticulously`, `diligently`, `proactively`, etc.) appeared in the answer — strong evidence of screenshot/OCR/scraper AI transposition.
- `word_count_overflow`: `true` if the answer exceeded `max_words` (the hidden rubric trap asks vision models to overshoot by +3 words).
- `sub_threshold_blur_spike`: `blurCount >= 2` within a single prompt.
- `suspected_transcription_cadence`: Multi-blur paired with very low `backspaceRatio` (`< 0.05`) or chunked pauses (`pausesOver3s >= 1 && intervalStdDevMs > 1500`).
- `suspected_passive_read`: Zero-blur external-screen pattern (`readingLatencyMs >= 15000 && backspaceRatio < 0.025 && selectionOverwrites === 0 && pausesOver3s >= 2`).
- `transposition_confidence`: `"HIGH (Canary Hit)"`, `"HIGH (Untrusted Input)"`, `"MEDIUM (Behavioral + Rule Fail)"`, or `"LOW"`.

### `high_risk_screening_profile`
- **Precision Under Fatigue**: Compare `mandatory_pass_rate` vs. `optional_pass_rate` (`constraint_failure_trend`), `lexical_failures`, and `verification_gate_edits` (`returned_to_edit_after_verify` + `verification_gate_pause_sec`).
- **Discretionary Stamina**: `opted_into_optional_pool`, `q20_gate_decision_latency_sec`, and `optional_questions_completed`.

## 3. Hiring Guardrail
Treat automated flags (`suspected_ai_overlay_assist`, `screenshot_signal_count`, or `verification_gate_pause_sec`) as **structured interview follow-up triggers** rather than blind auto-rejections, since legitimate accessibility tools or external interruptions can occasionally elevate blur or pause counts.