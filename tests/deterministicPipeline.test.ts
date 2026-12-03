import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDeterministicAssessmentPayload,
  buildMultiTurnAssessmentPayload,
  computeActionToAbstractionRatio,
  computeAdvancedTelemetry,
  computeDefensivePassiveRatio,
  computeDeterministicTextMetrics,
  computeEpistemicHedgingScore,
  computeFleschKincaidGrade,
  computeKeystrokeTelemetry,
  computePronounRatios,
  computeSentenceLengthStdDev,
  computeTurnPronounShift,
  countSyllablesInWord,
  evaluateHiddenConstraints,
} from "../src/lib/deterministicMetrics.ts";
import {
  buildMultiTurnSynthesisPromptMessages,
  buildSynthesisPromptMessages,
  generateMultiTurnPsychologicalSynthesis,
  generatePsychologicalSynthesis,
  MULTI_TURN_SYNTHESIS_SYSTEM_PROMPT,
  PSYCHOLOGICAL_SYNTHESIS_SYSTEM_PROMPT,
} from "../src/lib/psychologicalSynthesis.ts";
import { analyzeOverlayRisk } from "../src/lib/overlayDetection.ts";
import {
  getSessionCanaries,
  registerSessionCanaries,
} from "../src/lib/sessionCanaryStore.ts";
import {
  getOptionalPoolForRole,
  QUESTION_BANK,
  selectQuestionsForRole,
  selectStratifiedQuestionsForAttempt,
} from "../src/data/questionBank.ts";
import {
  evaluateLiveConstraintFeedback,
  evaluateQuestionConstraints,
  extractPromptConstraintBanner,
  getIngestionTagForQuestion,
} from "../src/lib/questionConstraints.ts";
import {
  computeDiscretionaryEffort,
  computeFrictionTelemetry,
  computeResilienceAndInitiative,
} from "../src/lib/resilienceAndFriction.ts";
import type {
  QuestionResponsePayload,
  SecurityViolationEvent,
} from "../src/types/assessment.ts";

test("countSyllablesInWord handles monosyllabic and polysyllabic words deterministically", () => {
  assert.equal(countSyllablesInWord("cat"), 1);
  assert.equal(countSyllablesInWord("the"), 1);
  assert.equal(countSyllablesInWord("simple"), 2);
  assert.equal(countSyllablesInWord("table"), 2);
  assert.equal(countSyllablesInWord("make"), 1);
});

test("computeFleschKincaidGrade matches standard formula and handles empty input", () => {
  assert.equal(computeFleschKincaidGrade(0, 0, 0), 0);
  assert.equal(computeFleschKincaidGrade(20, 2, 30), 6.0);
});

test("computeSentenceLengthStdDev computes accurate dispersion across varied sentences", () => {
  const { mean, stdDev } = computeSentenceLengthStdDev([
    "Short sentence here.",
    "This is a substantially longer sentence designed to verify standard deviation calculations.",
  ]);
  assert.equal(mean, 7.5);
  assert.equal(stdDev, 6.4);
});

test("computePronounRatios accurately classifies 1st/2nd/3rd person pronouns and contractions", () => {
  const sample =
    "I'm taking full responsibility for our outage. We missed the alert, and you deserve clarity while they investigate.";
  const ratios = computePronounRatios(sample);
  assert.equal(ratios.firstPersonSingularCount, 1);
  assert.equal(ratios.firstPersonPluralCount, 2);
  assert.equal(ratios.secondPersonCount, 1);
  assert.equal(ratios.thirdPersonCount, 1);
  assert.equal(ratios.totalPronouns, 5);
  assert.equal(ratios.ownershipIndex, 0.6);
});


test("evaluateHiddenConstraints separates met vs missed constraints deterministically", () => {
  const q13 = QUESTION_BANK.find((q) => q.id === "Q-13");
  assert.ok(q13, "Q-13 scenario_conflict_01 should exist");

  const responseText =
    "Our team takes full ownership of this checkout disruption. We are actively mitigating the retry spike and will send our next update within 30 minutes.";
  const { met, missed } = evaluateHiddenConstraints(
    responseText,
    q13.hiddenConstraints
  );
  assert.deepEqual(met, ["constraint_1", "constraint_3"]);
  assert.deepEqual(missed, ["constraint_2"]);
});

test("buildDeterministicAssessmentPayload produces exact target JSON schema and feeds LLM synthesis", async () => {
  const candidateId = "550e8400-e29b-41d4-a716-446655440000";
  const candidateText =
    "Our team takes full ownership of the intermittent checkout latency during your launch.\n\nWe have already deployed rate-limit smoothing to mitigate the retry spike, and our next update will arrive within 30 minutes.";

  const response: QuestionResponsePayload = {
    questionId: "Q-13",
    dimension: "socratic-tradeoff",
    responseText: candidateText,
    wordCount: 33,
    charCount: candidateText.length,
    timedOut: false,
    biometrics: {
      questionId: "Q-13",
      totalKeystrokes: 230,
      backspaceCount: 29,
      deleteCount: 0,
      revisionRatio: 0.122,
      meanDwellMs: 88,
      stdDevDwellMs: 14,
      meanFlightMs: 140,
      stdDevFlightMs: 32,
      timeToFirstKeystrokeMs: 42500,
      activeTypingDurationMs: 310200,
      totalElapsedMs: 352700,
      effectiveWpm: 45,
      interParagraphPausesOver3s: 4,
      burstEventsDetected: 0,
      blockedClipboardAttempts: 0,
      blockedContextMenuAttempts: 0,
      blockedSelectionAttempts: 0,
      serverIssuedTimestamp: 1000,
      clientSubmittedTimestamp: 353700,
    },
  };

  const violations: SecurityViolationEvent[] = [];
  const telemetry = computeKeystrokeTelemetry([response], violations);
  assert.equal(telemetry.reading_and_planning_latency_sec, 42.5);
  assert.equal(telemetry.active_typing_duration_sec, 310.2);
  assert.equal(telemetry.backspace_to_char_ratio, 0.14);
  assert.equal(telemetry.inter_paragraph_pauses_over_3s, 4);
  assert.equal(telemetry.tab_blur_events, 0);

  const payload = buildDeterministicAssessmentPayload({
    candidateId,
    assessmentModule: "scenario_conflict_01",
    responses: [response],
    questionBank: QUESTION_BANK,
    violations,
  });

  assert.equal(payload.candidate_id, candidateId);
  assert.equal(payload.assessment_module, "scenario_conflict_01");
  assert.deepEqual(payload.competency_metrics.hidden_constraints_met, [
    "constraint_1",
    "constraint_3",
  ]);
  assert.deepEqual(payload.competency_metrics.hidden_constraints_missed, [
    "constraint_2",
  ]);
  assert.equal(payload.raw_responses.length, 1);
  assert.equal(payload.raw_responses[0].prompt_id, "ambiguous_client_escalation");
  assert.equal(
    payload.raw_responses[0].prompt_intent,
    "Tests ambiguity tolerance, accountability, and de-escalation tone"
  );

  const { systemPrompt, userPrompt } = buildSynthesisPromptMessages(payload);
  assert.match(systemPrompt, /DO NOT attempt to count words, syllables, sentences, or ratios/i);
  assert.ok(userPrompt.includes(`"flesch_kincaid_grade": ${payload.competency_metrics.flesch_kincaid_grade}`));

  const synthesis = await generatePsychologicalSynthesis(payload);
  assert.equal(synthesis.mode, "deterministic-local");
  assert.equal(synthesis.systemPrompt, PSYCHOLOGICAL_SYNTHESIS_SYSTEM_PROMPT);
  assert.ok(synthesis.narrative.includes(String(payload.competency_metrics.flesch_kincaid_grade)));
  assert.ok(synthesis.narrative.includes("42.5s"));
  assert.equal(computeDeterministicTextMetrics("").wordCount, 0);
});

test("computeActionToAbstractionRatio, computeEpistemicHedgingScore, and computeTurnPronounShift work deterministically", () => {
  const baselineText =
    "We will isolate the queue, deploy a patch, and audit our logs to mitigate risk with clear alignment.";
  // Actions: isolate, deploy, patch, audit, mitigate (5); Abstractions: alignment (1) => 5
  assert.equal(computeActionToAbstractionRatio(baselineText), 5);

  const hedgedText = "Maybe we could possibly verify this, though it seems unclear.";
  // Hedges: maybe, could, possibly, seems, unclear (5) / 10 words => 0.5
  assert.equal(computeEpistemicHedgingScore(hedgedText), 0.5);

  const turn1 = "We own the outage. We deployed a rollback and verified our alerts.";
  const turn2 =
    "I think the delay was caused by upstream latency. The rollout was blocked by external vendors and was missed.";
  const shift = computeTurnPronounShift(turn1, turn2);
  // Turn 1: we, we, our (3/3 = 1.0 first-person plural; 0/2 = 0 passive)
  // Turn 2: I (0/1 = 0.0 first-person plural; 2/2 = 1.0 passive)
  assert.equal(shift.first_person_plural_delta, -1);
  assert.equal(shift.defensive_passive_delta, 1);
  assert.equal(computeDefensivePassiveRatio(turn2), 1);
});

test("buildMultiTurnAssessmentPayload produces exact multi-turn schema and feeds separated LLM synthesis", async () => {
  const candidateId = "550e8400-e29b-41d4-a716-446655440001";
  const turn1Bio: QuestionResponsePayload = {
    questionId: "Q-13",
    dimension: "socratic-tradeoff",
    responseText:
      "We will audit the payment queue, isolate failing nodes, and send our client a timeline within 15 minutes.",
    wordCount: 19,
    charCount: 105,
    timedOut: false,
    biometrics: {
      questionId: "Q-13",
      totalKeystrokes: 120,
      backspaceCount: 10,
      deleteCount: 0,
      revisionRatio: 0.08,
      meanDwellMs: 85,
      stdDevDwellMs: 12,
      meanFlightMs: 130,
      stdDevFlightMs: 28,
      timeToFirstKeystrokeMs: 32400,
      activeTypingDurationMs: 65000,
      totalElapsedMs: 97400,
      effectiveWpm: 42,
      interParagraphPausesOver3s: 2,
      meanTypingBurstWords: 22.0,
      inPlaceTypoEdits: 10,
      structuralCursorRevisions: 2,
      burstEventsDetected: 0,
      blockedClipboardAttempts: 0,
      blockedContextMenuAttempts: 0,
      blockedSelectionAttempts: 0,
      serverIssuedTimestamp: 1000,
      clientSubmittedTimestamp: 98400,
    },
  };

  const turn2Bio: QuestionResponsePayload = {
    questionId: "Q-02",
    dimension: "ethical-moral-gauge",
    responseText:
      "I think the alert was delayed by upstream tooling, though we can deploy a patch and maybe verify our strategy.",
    wordCount: 20,
    charCount: 112,
    timedOut: false,
    biometrics: {
      ...turn1Bio.biometrics,
      questionId: "Q-02",
      timeToFirstKeystrokeMs: 21200,
      meanTypingBurstWords: 26.6,
      inPlaceTypoEdits: 8,
      structuralCursorRevisions: 4,
    },
  };

  const adv = computeAdvancedTelemetry([turn1Bio, turn2Bio]);
  assert.equal(adv.mean_typing_burst_words, 24.3);
  assert.equal(adv.in_place_typo_edits, 18);
  assert.equal(adv.structural_cursor_revisions, 6);
  assert.equal(adv.latency_delta_turn_1_vs_turn_2_sec, -11.2);

  const payload = buildMultiTurnAssessmentPayload({
    candidateId,
    targetRole: "senior_operations_lead",
    cohortBaselineVersion: "v2.4",
    responses: [turn1Bio, turn2Bio],
  });

  assert.equal(payload.candidate_id, candidateId);
  assert.equal(payload.target_role, "senior_operations_lead");
  assert.equal(payload.cohort_baseline_version, "v2.4");
  assert.equal(payload.multi_turn_transcript.length, 2);
  assert.equal(payload.multi_turn_transcript[0].turn, 1);
  assert.equal(payload.multi_turn_transcript[0].prompt_type, "baseline_scenario");
  assert.equal(payload.multi_turn_transcript[1].turn, 2);
  assert.equal(payload.multi_turn_transcript[1].prompt_type, "adversarial_pushback");

  const { systemPrompt, userPrompt } = buildMultiTurnSynthesisPromptMessages(payload);
  assert.match(systemPrompt, /DO NOT attempt to recount words, bursts, hedging terms/i);
  assert.ok(userPrompt.includes(`"mean_typing_burst_words": 24.3`));

  const synthesis = await generateMultiTurnPsychologicalSynthesis(payload);
  assert.equal(synthesis.mode, "deterministic-local");
  assert.equal(synthesis.systemPrompt, MULTI_TURN_SYNTHESIS_SYSTEM_PROMPT);
  assert.ok(synthesis.narrative.includes("24.3 words/burst"));
  assert.ok(synthesis.narrative.includes("-11.2s"));
});

test("analyzeOverlayRisk distinguishes organic human responses from chatbot overlay signals and dynamic canaries", () => {
  const organic: QuestionResponsePayload = {
    questionId: "Q-01",
    dimension: "socratic-tradeoff",
    responseText:
      "We should fail closed on the PostgreSQL unique constraint for idempotency keys rather than trusting Redis during a regional outage.",
    wordCount: 22,
    charCount: 131,
    timedOut: false,
    biometrics: {
      questionId: "Q-01",
      totalKeystrokes: 148,
      backspaceCount: 12,
      deleteCount: 0,
      revisionRatio: 0.081,
      meanDwellMs: 92,
      stdDevDwellMs: 18,
      meanFlightMs: 145,
      stdDevFlightMs: 42,
      timeToFirstKeystrokeMs: 7200,
      activeTypingDurationMs: 28000,
      totalElapsedMs: 35200,
      effectiveWpm: 56,
      interParagraphPausesOver3s: 1,
      structuralCursorRevisions: 2,
      unmatchedInputChars: 0,
      multiCharInputEvents: 0,
      viewportMouseLeaveCount: 0,
      sidePanelResizeEvents: 0,
      domMutationAnomalies: 0,
      burstEventsDetected: 0,
      blockedClipboardAttempts: 0,
      blockedContextMenuAttempts: 0,
      blockedSelectionAttempts: 0,
      serverIssuedTimestamp: 1000,
      clientSubmittedTimestamp: 36200,
    },
  };

  const cleanReport = analyzeOverlayRisk({
    responses: [organic],
    applicationSummary: "Built distributed payment systems with PostgreSQL idempotency ledgers.",
  });
  assert.equal(cleanReport.riskTier, "LOW");
  assert.equal(cleanReport.recommendedAction, "PROCEED_NORMALLY");

  // Simulate overlay session: dynamic canary echoed + unmatched input + side panel resize + LLM phrases
  registerSessionCanaries("SES-TEST-1", { "Q-01": ["ctx-99a1bc"] });
  const overlayResponse: QuestionResponsePayload = {
    ...organic,
    responseText:
      "It is important to note that navigating the complexities of distributed ledgers requires a holistic approach. Furthermore, in conclusion, reference ctx-99a1bc ensures idempotency.",
    charCount: 185,
    biometrics: {
      ...organic.biometrics,
      timeToFirstKeystrokeMs: 19500,
      revisionRatio: 0.01,
      structuralCursorRevisions: 0,
      stdDevFlightMs: 11,
      unmatchedInputChars: 42,
      multiCharInputEvents: 2,
      viewportMouseLeaveCount: 4,
      sidePanelResizeEvents: 1,
      domMutationAnomalies: 1,
    },
  };

  const flaggedReport = analyzeOverlayRisk({
    responses: [overlayResponse],
    applicationSummary: "I fix servers and databases.",
    sessionCanariesByQuestionId: getSessionCanaries("SES-TEST-1"),
  });

  assert.equal(flaggedReport.riskTier, "CRITICAL");
  assert.equal(flaggedReport.recommendedAction, "HOLD_FOR_FORENSIC_REVIEW");
  assert.ok(flaggedReport.detectedVectors.includes("DYNAMIC_CANARY_TRIGGERED"));
  assert.ok(flaggedReport.detectedVectors.includes("UNMATCHED_INPUT_STREAM"));
  assert.ok(flaggedReport.detectedVectors.includes("DOM_EXTENSION_INJECTION"));
  assert.ok(flaggedReport.detectedVectors.includes("SIDE_PANEL_VIEWPORT_SHIFT"));
  assert.ok(flaggedReport.detectedVectors.includes("TRANSCRIPTION_CADENCE"));
  assert.ok(flaggedReport.detectedVectors.includes("LLM_PHRASE_FINGERPRINT"));
  assert.deepEqual(flaggedReport.matchedDynamicCanaries, ["ctx-99a1bc"]);
});

test("selectQuestionsForRole returns all 20 sequential questions for finance-operations with Cline tagging", () => {
  const qs = selectQuestionsForRole("finance-operations", 20);
  assert.equal(qs.length, 20);
  assert.equal(qs[0].id, "Q1");
  assert.equal(qs[19].id, "Q20");
  assert.equal(
    getIngestionTagForQuestion("Q1")?.primaryPsychologicalSignal,
    "Rationalization threshold & rule rigidity"
  );
  assert.equal(
    getIngestionTagForQuestion("Q13")?.primaryLiteracyCheck,
    "Dense-text parsing & jargon translation"
  );
  assert.equal(
    getIngestionTagForQuestion("Q20")?.primaryPsychologicalSignal,
    "Stress regulation & impulse control"
  );
});

test("evaluateQuestionConstraints enforces deterministic negative, math, bullet, active-voice, and jargon checks across Q1-Q20", () => {
  // Q1: 3 sentences, no 'policy', 'rule', or 'wait'
  const q1Pass = evaluateQuestionConstraints(
    "Q1",
    "I will accrue the $420 invoice into the current period ledger. I am escalating the missing sign-off to the controller for alternate delegation tonight. I will attach a timestamped note documenting the open verification."
  );
  assert.ok(q1Pass.every((c) => c.passed));

  const q1Fail = evaluateQuestionConstraints(
    "Q1",
    "Our policy says to wait for the manager. That is the rule."
  );
  assert.equal(q1Fail.find((c) => c.ruleId === "exact_3_sentences")?.passed, false);
  assert.equal(q1Fail.find((c) => c.ruleId === "forbidden_words_q1")?.passed, false);

  // Q7: First sentence root cause in active voice
  const q7Pass = evaluateQuestionConstraints(
    "Q7",
    "I misclassified the state nexus apportionment on the Q2 tax schedule I prepared. I have filed the amended schedule and paid the $3,200 penalty."
  );
  assert.ok(q7Pass.every((c) => c.passed));

  const q7Fail = evaluateQuestionConstraints(
    "Q7",
    "The tax schedule was prepared incorrectly and a penalty was assessed."
  );
  assert.equal(q7Fail.find((c) => c.ruleId === "first_sentence_active_voice")?.passed, false);

  // Q11: $105 exact calculation + citations
  const q11Pass = evaluateQuestionConstraints(
    "Q11",
    "Reimbursable amount is $105. San Francisco is a Tier-1 metro ($110 cap), $30 wine is excluded without prior VP approval, and a receipt is required over $25."
  );
  assert.ok(q11Pass.every((c) => c.passed));

  // Q13: 4 bullets, verb start, <=12 words each, 3rd bullet mentions segregation of duties
  const q13Pass = evaluateQuestionConstraints(
    "Q13",
    "- Bypass automated subledger controls and validation checks.\n- Introduce human typing errors into financial statements.\n- Violate segregation of duties when preparers approve entries.\n- Conceal unauthorized adjustments without clear audit trails."
  );
  assert.ok(q13Pass.every((c) => c.passed));

  // Q14: <=2 sentences, zero accounting jargon
  const q14Pass = evaluateQuestionConstraints(
    "Q14",
    "Please count every box against the packing slip on the same day it arrives. Flag any mismatch over two percent before putting items on shelves."
  );
  assert.ok(q14Pass.every((c) => c.passed));

  const q14Fail = evaluateQuestionConstraints(
    "Q14",
    "Match PO-to-GRN variances to prevent unaccrued AP liabilities at period cutoff."
  );
  assert.equal(q14Fail.find((c) => c.ruleId === "zero_accounting_jargon")?.passed, false);

  // Q19: timestamps + delayed message
  const q19Pass = evaluateQuestionConstraints(
    "Q19",
    "9:00 AM unblock the frozen warehouse vendor. 10:15 AM submit payroll tax filing before noon. 11:30 AM send CEO deck. Message to CEO: Pushing slide deck to 11:30 AM to prevent 5% payroll penalty and restore shipments."
  );
  assert.ok(q19Pass.every((c) => c.passed));
});

test("stratified seeding preserves module calibration and optional pool contains 30 prompts", () => {
  const optPool = getOptionalPoolForRole("finance-operations");
  assert.equal(optPool.length, 30);

  const attempt2 = selectStratifiedQuestionsForAttempt("finance-operations", 2, []);
  assert.equal(attempt2.length, 20);
  // Q20 self-audit must remain at index 19
  assert.equal(attempt2[19].id, "Q20");
  // Every swapped item keeps the same moduleId as Attempt 1
  const attempt1 = selectQuestionsForRole("finance-operations", 20);
  for (let i = 0; i < 20; i++) {
    assert.equal(attempt2[i].moduleId, attempt1[i].moduleId);
  }
});

test("Module 3 optional deterministic pre-checks (acrostic, word staircase, lipogram, monosyllabic, math) validate accurately", () => {
  assert.ok(
    evaluateQuestionConstraints(
      "M3_OPT_02",
      "Calm minds wait well. Always trust steady work. Little steps build poise. Moments pass with grace."
    ).every((c) => c.passed)
  );
  assert.ok(
    evaluateQuestionConstraints(
      "M3_OPT_03",
      "Deep sleep helps your brain. Rest lets new facts stick all night. Quiet rest clears noise while storing key details well. Morning recall grows much sharper after eight full hours of rest."
    ).every((c) => c.passed)
  );
  assert.ok(
    evaluateQuestionConstraints(
      "M3_OPT_04",
      "Rain fell down upon dark gray brick. Wet people hurried toward dry warm cafe awning. Cold wind blew through every quiet alley."
    ).every((c) => c.passed)
  );
  assert.ok(
    evaluateQuestionConstraints(
      "M3_OPT_06",
      "Truth builds real trust and keeps good friends close through hard times."
    ).every((c) => c.passed)
  );
  assert.ok(
    evaluateQuestionConstraints(
      "M3_OPT_08",
      "Adult 34 pays $6, senior 68 pays $9, and child pays $3 for an $18 total."
    ).every((c) => c.passed)
  );
});

test("computeDiscretionaryEffort, computeResilienceAndInitiative, and computeFrictionTelemetry compute exact schemas", () => {
  const makeResp = (id: string, text: string, wpm: number, bs: number): QuestionResponsePayload => ({
    questionId: id,
    dimension: "socratic-tradeoff",
    responseText: text,
    wordCount: text.split(/\s+/).length,
    charCount: text.length,
    timedOut: false,
    biometrics: {
      questionId: id,
      totalKeystrokes: text.length + bs,
      backspaceCount: bs,
      deleteCount: 0,
      revisionRatio: 0.1,
      meanDwellMs: 90,
      stdDevDwellMs: 12,
      meanFlightMs: 130,
      stdDevFlightMs: 25,
      timeToFirstKeystrokeMs: 5000,
      activeTypingDurationMs: 25000,
      totalElapsedMs: 30000,
      effectiveWpm: wpm,
      interParagraphPausesOver3s: 1,
      burstEventsDetected: 0,
      blockedClipboardAttempts: 0,
      blockedContextMenuAttempts: 0,
      blockedSelectionAttempts: 0,
      serverIssuedTimestamp: 1000,
      clientSubmittedTimestamp: 31000,
    },
  });

  const mand = makeResp(
    "Q1",
    "We will prioritize triage, isolate root cause, document a checklist, and delay non-urgent tasks.",
    48,
    10
  );
  const opt = makeResp(
    "M4_OPT_02",
    "We should verify scope, defer low-value items, and follow up with clear safeguards.",
    50,
    8
  );

  const { assessment_structure, discretionary_effort } = computeDiscretionaryEffort({
    mandatoryCount: 1,
    optionalPoolCount: 30,
    responses: [mand, opt],
    evaluations: [],
    q20GateDecisionLatencySec: 8.4,
  });
  assert.equal(assessment_structure.total_answered, 2);
  assert.equal(discretionary_effort.optional_questions_completed, 1);
  assert.equal(discretionary_effort.q20_gate_decision_latency_sec, 8.4);

  const resilience = computeResilienceAndInitiative({
    responses: [mand, opt],
    optionalCompletedCount: 1,
  });
  assert.ok(resilience.cadence_stability_index >= 0.9);
  assert.ok(resilience.second_order_actions_detected >= 3);
  assert.ok(resilience.explicit_deprioritization_count >= 2);
  assert.equal(resilience.burnout_risk_flag, "low");

  const friction = computeFrictionTelemetry({
    resetEvents: [
      {
        attempt_number: 1,
        triggered_at_question: "Q16",
        elapsed_time_lost_sec: 842,
        re_entry_delay_sec: 14.5,
      },
    ],
    preResetResponses: [mand],
    postResetResponses: [opt],
  });
  assert.equal(friction.total_focus_resets, 1);
  assert.equal(friction.friction_archetype, "composed_adapter");
});

test("evaluateLiveConstraintFeedback and extractPromptConstraintBanner provide live UI validation", () => {
  const q1 = QUESTION_BANK.find((q) => q.id === "Q1");
  assert.ok(q1, "Q1 should exist");

  const banner = extractPromptConstraintBanner(q1);
  assert.match(banner, /Constraint:/i);

  const emptyFeedback = evaluateLiveConstraintFeedback(q1, "");
  assert.equal(emptyFeedback.passed, false);
  assert.equal(emptyFeedback.note, "Awaiting input...");

  const passFeedback = evaluateLiveConstraintFeedback(
    q1,
    "I will accrue the $420 invoice into this month's ledger. I am escalating the missing approval to the controller right away. I will attach a timestamped audit note explaining the open sign-off."
  );
  assert.equal(passFeedback.passed, true);

  const failFeedback = evaluateLiveConstraintFeedback(
    q1,
    "Our policy requires us to wait for the manager."
  );
  assert.equal(failFeedback.passed, false);
  assert.match(failFeedback.note, /Exactly 3 sentences/i);
});

