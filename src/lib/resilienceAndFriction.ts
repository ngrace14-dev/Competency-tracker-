import type {
  AssessmentStructure,
  DiscretionaryEffort,
  FrictionTelemetry,
  QuestionEvaluationResult,
  QuestionResponsePayload,
  ResetEvent,
  ResilienceAndInitiative,
} from "@/types/assessment";
import { tokenizeWords } from "./deterministicMetrics.ts";

function roundTo(val: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

const SECOND_ORDER_ACTION_REGEX =
  /\b(?:prevent(?:ative|ive)?|root cause|post[- ]?mortem|document(?:ed|ing)?|checklist|automate|monitor(?:ing)?|audit trail|follow[- ]?up|backstop|safeguard|alerting|template|sop)\b/gi;

const EXPLICIT_DEPRIORITIZATION_REGEX =
  /\b(?:delay(?:ing|ed)?|defer(?:ring|red)?|deprioritiz|push(?:ing)? back|move to|pause|skip|drop|not prioritize|reschedul(?:e|ing)|postpone)\b/gi;

const THREAT_FRAMING_REGEX =
  /\b(?:blame|punish|penalty|fault|impossible|overwhelm|panic|disaster|terrible|hopeless|can't handle|unfair|fired|scared|worried)\b/gi;

const CHALLENGE_FRAMING_REGEX =
  /\b(?:prioritize|sequence|triage|mitigate|verify|clarify|resolve|plan|allocate|isolate|stabilize|communicate|coordinate|step)\b/gi;

const POSITIVE_POLARITY_WORDS = new Set([
  "clear", "resolved", "stabilize", "support", "appreciate", "thank", "calm",
  "transparent", "constructively", "ensure", "protect", "align", "proactive",
  "reliable", "focus", "steady", "help", "verified", "confident",
]);

const NEGATIVE_POLARITY_WORDS = new Set([
  "frustrated", "angry", "unfair", "impossible", "broken", "failed", "fault",
  "useless", "terrible", "chaos", "confused", "overwhelmed", "annoyed",
  "refuse", "blame", "wrong", "penalty", "error", "mistake",
]);

export function computeSentimentPolarity(text: string): number {
  const words = tokenizeWords(text);
  if (words.length === 0) return 0;
  let pos = 0;
  let neg = 0;
  for (const w of words) {
    const lw = w.toLowerCase();
    if (POSITIVE_POLARITY_WORDS.has(lw)) pos += 1;
    if (NEGATIVE_POLARITY_WORDS.has(lw)) neg += 1;
  }
  return roundTo((pos - neg) / Math.max(1, pos + neg), 2);
}

export function computeDiscretionaryEffort(params: {
  mandatoryCount: number;
  optionalPoolCount: number;
  responses: QuestionResponsePayload[];
  evaluations: QuestionEvaluationResult[];
  q20GateDecisionLatencySec?: number;
  abandonmentReasonSelected?: string;
}): {
  assessment_structure: AssessmentStructure;
  discretionary_effort: DiscretionaryEffort;
} {
  const {
    mandatoryCount,
    optionalPoolCount,
    responses,
    evaluations,
    q20GateDecisionLatencySec = 0,
    abandonmentReasonSelected = "none",
  } = params;

  const mandatoryResponses = responses.slice(0, mandatoryCount);
  const optionalResponses = responses.slice(mandatoryCount);

  const mandatoryEvals = evaluations.slice(0, mandatoryCount);
  const optionalEvals = evaluations.slice(mandatoryCount);

  const calcConstraintAccuracy = (evals: QuestionEvaluationResult[]): number => {
    const checks = evals.flatMap((e) => e.constraintChecks || []);
    if (checks.length > 0) {
      const passed = checks.filter((c) => c.passed).length;
      return roundTo(passed / checks.length, 2);
    }
    if (evals.length === 0) return 1;
    return roundTo(
      evals.reduce((s, e) => s + e.competencyScore / 100, 0) / evals.length,
      2
    );
  };

  const meanWords = (list: QuestionResponsePayload[]): number =>
    list.length > 0
      ? list.reduce((s, r) => s + (r.wordCount || 0), 0) / list.length
      : 0;

  const meanBsRatio = (list: QuestionResponsePayload[]): number => {
    if (list.length === 0) return 0;
    const bs = list.reduce((s, r) => s + (r.biometrics?.backspaceCount ?? 0), 0);
    const ch = list.reduce((s, r) => s + Math.max(1, r.charCount || 0), 0);
    return bs / ch;
  };

  const mandWords = meanWords(mandatoryResponses);
  const optWords = meanWords(optionalResponses);
  const wordCountChangePct =
    optionalResponses.length > 0 && mandWords > 0
      ? roundTo((optWords - mandWords) / mandWords, 2)
      : 0;

  const backspaceRatioDelta =
    optionalResponses.length > 0
      ? roundTo(meanBsRatio(optionalResponses) - meanBsRatio(mandatoryResponses), 2)
      : 0;

  const optionalCompleted = optionalResponses.length;
  const exitQuestionId =
    responses.length > 0 ? responses[responses.length - 1].questionId : "Q0";

  return {
    assessment_structure: {
      mandatory_count: mandatoryCount,
      optional_pool_count: optionalPoolCount,
      total_answered: responses.length,
    },
    discretionary_effort: {
      optional_questions_completed: optionalCompleted,
      optional_completion_rate:
        optionalPoolCount > 0 ? roundTo(optionalCompleted / optionalPoolCount, 3) : 0,
      exit_question_id: exitQuestionId,
      q20_gate_decision_latency_sec: roundTo(q20GateDecisionLatencySec, 1),
      quality_retention_delta: {
        word_count_change_pct: wordCountChangePct,
        constraint_accuracy_mandatory: calcConstraintAccuracy(mandatoryEvals),
        constraint_accuracy_optional:
          optionalEvals.length > 0 ? calcConstraintAccuracy(optionalEvals) : 0,
        backspace_ratio_delta: backspaceRatioDelta,
      },
      post_q20_abandonment_reason_selected:
        optionalCompleted > 0 ? "none" : abandonmentReasonSelected || "none",
    },
  };
}

export function computeResilienceAndInitiative(params: {
  responses: QuestionResponsePayload[];
  optionalCompletedCount?: number;
}): ResilienceAndInitiative {
  const { responses, optionalCompletedCount = 0 } = params;
  if (responses.length === 0) {
    return {
      cadence_stability_index: 1,
      ttfk_planning_ratio: 0,
      second_order_actions_detected: 0,
      explicit_deprioritization_count: 0,
      threat_vs_challenge_ratio: 0,
      burnout_risk_flag: "low",
      initiative_archetype: "minimal_compliance",
    };
  }

  const wpms = responses
    .map((r) => r.biometrics?.effectiveWpm ?? 0)
    .filter((w) => w > 0);
  let cadenceStabilityIndex = 1;
  if (wpms.length >= 2) {
    const mean = wpms.reduce((a, b) => a + b, 0) / wpms.length;
    const variance =
      wpms.reduce((a, w) => a + Math.pow(w - mean, 2), 0) / (wpms.length - 1);
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    cadenceStabilityIndex = roundTo(Math.max(0, Math.min(1, 1 - cv)), 2);
  }

  const planningRatios = responses.map((r) => {
    const ttfk = r.biometrics?.timeToFirstKeystrokeMs ?? 0;
    const total = Math.max(1, r.biometrics?.totalElapsedMs ?? ttfk);
    return Math.min(1, ttfk / total);
  });
  const ttfkPlanningRatio = roundTo(
    planningRatios.reduce((a, b) => a + b, 0) / planningRatios.length,
    2
  );

  const combinedText = responses.map((r) => r.responseText || "").join("\n");
  const secondOrderActionsDetected = (combinedText.match(SECOND_ORDER_ACTION_REGEX) || []).length;
  const explicitDeprioritizationCount = (
    combinedText.match(EXPLICIT_DEPRIORITIZATION_REGEX) || []
  ).length;
  const threatHits = (combinedText.match(THREAT_FRAMING_REGEX) || []).length;
  const challengeHits = (combinedText.match(CHALLENGE_FRAMING_REGEX) || []).length;
  const threatVsChallengeRatio =
    threatHits === 0 && challengeHits === 0
      ? 0
      : roundTo(threatHits / Math.max(1, challengeHits), 2);

  let burnoutRiskFlag: ResilienceAndInitiative["burnout_risk_flag"] = "low";
  if (
    cadenceStabilityIndex < 0.65 ||
    threatVsChallengeRatio > 0.6 ||
    (optionalCompletedCount >= 15 &&
      explicitDeprioritizationCount === 0 &&
      cadenceStabilityIndex < 0.8)
  ) {
    burnoutRiskFlag = "high";
  } else if (cadenceStabilityIndex < 0.82 || threatVsChallengeRatio > 0.3) {
    burnoutRiskFlag = "moderate";
  }

  let initiativeArchetype = "sustainable_self_starter";
  if (burnoutRiskFlag === "high" && secondOrderActionsDetected >= 3) {
    initiativeArchetype = "overextended_perfectionist";
  } else if (ttfkPlanningRatio < 0.08 && cadenceStabilityIndex < 0.78) {
    initiativeArchetype = "reactive_sprinter";
  } else if (optionalCompletedCount === 0 && secondOrderActionsDetected <= 1) {
    initiativeArchetype = "minimal_compliance";
  }

  return {
    cadence_stability_index: cadenceStabilityIndex,
    ttfk_planning_ratio: ttfkPlanningRatio,
    second_order_actions_detected: secondOrderActionsDetected,
    explicit_deprioritization_count: explicitDeprioritizationCount,
    threat_vs_challenge_ratio: threatVsChallengeRatio,
    burnout_risk_flag: burnoutRiskFlag,
    initiative_archetype: initiativeArchetype,
  };
}

export function computeFrictionTelemetry(params: {
  resetEvents: ResetEvent[];
  preResetResponses?: QuestionResponsePayload[];
  postResetResponses: QuestionResponsePayload[];
  preResetEvaluations?: QuestionEvaluationResult[];
  postResetEvaluations?: QuestionEvaluationResult[];
}): FrictionTelemetry {
  const {
    resetEvents,
    preResetResponses = [],
    postResetResponses,
    preResetEvaluations = [],
    postResetEvaluations = [],
  } = params;

  const totalFocusResets = resetEvents.length;
  if (totalFocusResets === 0) {
    return {
      total_focus_resets: 0,
      reset_events: [],
      post_reset_deltas: {
        sentiment_polarity_shift: 0,
        word_count_retention_ratio: 1,
        constraint_accuracy_shift: 0,
        typing_speed_spike_pct: 0,
      },
      friction_archetype: "clean_uninterrupted",
    };
  }

  const preText = preResetResponses.map((r) => r.responseText || "").join("\n");
  const postText = postResetResponses.map((r) => r.responseText || "").join("\n");
  const sentimentShift =
    preResetResponses.length > 0
      ? roundTo(computeSentimentPolarity(postText) - computeSentimentPolarity(preText), 2)
      : 0;

  const meanWords = (list: QuestionResponsePayload[]) =>
    list.length > 0 ? list.reduce((s, r) => s + (r.wordCount || 0), 0) / list.length : 0;
  const preWords = meanWords(preResetResponses);
  const postWords = meanWords(postResetResponses);
  const wordRetentionRatio =
    preWords > 0 ? roundTo(postWords / preWords, 2) : 1;

  const acc = (evals: QuestionEvaluationResult[]) => {
    const checks = evals.flatMap((e) => e.constraintChecks || []);
    if (checks.length === 0) return 1;
    return checks.filter((c) => c.passed).length / checks.length;
  };
  const constraintAccuracyShift =
    preResetEvaluations.length > 0 && postResetEvaluations.length > 0
      ? roundTo(acc(postResetEvaluations) - acc(preResetEvaluations), 2)
      : 0;

  const meanWpm = (list: QuestionResponsePayload[]) => {
    const vals = list.map((r) => r.biometrics?.effectiveWpm ?? 0).filter((w) => w > 0);
    return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  };
  const preWpm = meanWpm(preResetResponses);
  const postWpm = meanWpm(postResetResponses);
  const typingSpeedSpikePct =
    preWpm > 0 ? roundTo((postWpm - preWpm) / preWpm, 2) : 0;

  let frictionArchetype = "composed_adapter";
  if (sentimentShift <= -0.2 || wordRetentionRatio < 0.7 || typingSpeedSpikePct > 0.25) {
    frictionArchetype = "frustrated_rusher";
  }

  return {
    total_focus_resets: totalFocusResets,
    reset_events: resetEvents,
    post_reset_deltas: {
      sentiment_polarity_shift: sentimentShift,
      word_count_retention_ratio: wordRetentionRatio,
      constraint_accuracy_shift: constraintAccuracyShift,
      typing_speed_spike_pct: typingSpeedSpikePct,
    },
    friction_archetype: frictionArchetype,
  };
}


