import type {
  AdvancedTelemetry,
  AssessmentQuestion,
  DeterministicAssessmentPayload,
  DeterministicTelemetry,
  DeterministicTextMetrics,
  HiddenConstraint,
  LinguisticRatios,
  MultiTurnAssessmentPayload,
  MultiTurnTranscriptItem,
  PronounRatios,
  QuestionResponsePayload,
  SecurityViolationEvent,
  TurnPronounShift,
} from "@/types/assessment";

const FIRST_PERSON_SINGULAR = new Set(["i", "me", "my", "mine", "myself"]);
const FIRST_PERSON_PLURAL = new Set(["we", "us", "our", "ours", "ourselves"]);
const SECOND_PERSON = new Set(["you", "your", "yours", "yourself", "yourselves"]);
const THIRD_PERSON = new Set([
  "he",
  "him",
  "his",
  "himself",
  "she",
  "her",
  "hers",
  "herself",
  "they",
  "them",
  "their",
  "theirs",
  "themselves",
  "it",
  "its",
  "itself",
]);

const CONTRACTION_BASE_MAP: Record<string, string> = {
  "i'm": "i",
  "i've": "i",
  "i'll": "i",
  "i'd": "i",
  "we're": "we",
  "we've": "we",
  "we'll": "we",
  "we'd": "we",
  "you're": "you",
  "you've": "you",
  "you'll": "you",
  "you'd": "you",
  "he's": "he",
  "he'll": "he",
  "he'd": "he",
  "she's": "she",
  "she'll": "she",
  "she'd": "she",
  "they're": "they",
  "they've": "they",
  "they'll": "they",
  "they'd": "they",
  "it's": "it",
  "it'll": "it",
  "it'd": "it",
};

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function tokenizeWords(text: string): string[] {
  if (!text || !text.trim()) return [];
  return text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? [];
}

export function splitSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const masked = trimmed
    .replace(/\b(\d+)\.(\d+)\b/g, "$1__DOT__$2")
    .replace(/\b(e\.g|i\.e|vs|etc|dr|mr|mrs|ms)\./gi, "$1__ABBR__");

  const rawSegments = masked
    .split(/(?:[.!?]+(?:\s+|$)|\n{2,})/)
    .map((seg) => seg.replace(/__DOT__/g, ".").replace(/__ABBR__/g, ".").trim())
    .filter((seg) => tokenizeWords(seg).length > 0);

  return rawSegments.length > 0 ? rawSegments : [trimmed];
}

export function countSyllablesInWord(rawWord: string): number {
  const cleaned = rawWord.toLowerCase().replace(/[^a-z]/g, "");
  if (!cleaned) return 0;
  if (cleaned.length <= 3) return 1;

  const normalized = cleaned
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "")
    .replace(/^y/, "");

  const vowelGroups = normalized.match(/[aeiouy]{1,2}/g);
  return Math.max(1, vowelGroups ? vowelGroups.length : 1);
}

export function countSyllablesInText(words: string[]): number {
  return words.reduce((total, word) => total + countSyllablesInWord(word), 0);
}

export function computeFleschKincaidGrade(
  wordCount: number,
  sentenceCount: number,
  syllableCount: number
): number {
  if (wordCount <= 0 || sentenceCount <= 0) return 0;
  const grade =
    0.39 * (wordCount / sentenceCount) +
    11.8 * (syllableCount / wordCount) -
    15.59;
  return Math.max(0, roundTo(grade, 1));
}

export function computeSentenceLengthStdDev(sentences: string[]): {
  mean: number;
  stdDev: number;
} {
  if (sentences.length === 0) return { mean: 0, stdDev: 0 };

  const lengths = sentences.map((s) => tokenizeWords(s).length);
  const mean = lengths.reduce((sum, len) => sum + len, 0) / lengths.length;

  if (lengths.length < 2) {
    return { mean: roundTo(mean, 2), stdDev: 0 };
  }

  const variance =
    lengths.reduce((sum, len) => sum + Math.pow(len - mean, 2), 0) /
    (lengths.length - 1);

  return {
    mean: roundTo(mean, 2),
    stdDev: roundTo(Math.sqrt(variance), 1),
  };
}

export function computePronounRatios(text: string): PronounRatios {
  const words = tokenizeWords(text);
  const totalWords = words.length;

  let firstPersonSingularCount = 0;
  let firstPersonPluralCount = 0;
  let secondPersonCount = 0;
  let thirdPersonCount = 0;

  for (const rawWord of words) {
    const normalized = rawWord.toLowerCase().replace(/’/g, "'");
    const token = CONTRACTION_BASE_MAP[normalized] ?? normalized;

    if (FIRST_PERSON_SINGULAR.has(token)) {
      firstPersonSingularCount += 1;
    } else if (FIRST_PERSON_PLURAL.has(token)) {
      firstPersonPluralCount += 1;
    } else if (SECOND_PERSON.has(token)) {
      secondPersonCount += 1;
    } else if (THIRD_PERSON.has(token)) {
      thirdPersonCount += 1;
    }
  }

  const totalPronouns =
    firstPersonSingularCount +
    firstPersonPluralCount +
    secondPersonCount +
    thirdPersonCount;

  const safeDiv = (num: number, den: number, decimals = 4) =>
    den > 0 ? roundTo(num / den, decimals) : 0;

  return {
    totalWords,
    totalPronouns,
    firstPersonSingularCount,
    firstPersonSingularRatio: safeDiv(firstPersonSingularCount, totalWords),
    firstPersonPluralCount,
    firstPersonPluralRatio: safeDiv(firstPersonPluralCount, totalWords),
    secondPersonCount,
    secondPersonRatio: safeDiv(secondPersonCount, totalWords),
    thirdPersonCount,
    thirdPersonRatio: safeDiv(thirdPersonCount, totalWords),
    ownershipIndex: safeDiv(
      firstPersonSingularCount + firstPersonPluralCount,
      totalPronouns
    ),
  };
}


export function computeDeterministicTextMetrics(
  text: string
): DeterministicTextMetrics {
  const words = tokenizeWords(text);
  const sentences = splitSentences(text);
  const syllableCount = countSyllablesInText(words);
  const wordCount = words.length;
  const sentenceCount = sentences.length;
  const paragraphCount = text.trim()
    ? text
        .trim()
        .split(/\n+/)
        .filter((p) => p.trim().length > 0).length
    : 0;
  const { mean, stdDev } = computeSentenceLengthStdDev(sentences);
  const fleschKincaidGrade = computeFleschKincaidGrade(
    wordCount,
    sentenceCount,
    syllableCount
  );
  const pronounRatios = computePronounRatios(text);

  return {
    wordCount,
    sentenceCount,
    syllableCount,
    paragraphCount,
    charCount: text.length,
    fleschKincaidGrade,
    sentenceLengthMean: mean,
    sentenceLengthStdDev: stdDev,
    pronounRatios,
  };
}

export function evaluateHiddenConstraints(
  text: string,
  constraints: HiddenConstraint[] = []
): { met: string[]; missed: string[] } {
  const lower = text.toLowerCase();
  const met: string[] = [];
  const missed: string[] = [];

  for (const constraint of constraints) {
    const matched = constraint.markers.some((marker) =>
      lower.includes(marker.toLowerCase())
    );
    if (matched) {
      met.push(constraint.id);
    } else {
      missed.push(constraint.id);
    }
  }

  return { met, missed };
}

export function computeKeystrokeTelemetry(
  responses: QuestionResponsePayload[],
  violations: SecurityViolationEvent[] = []
): DeterministicTelemetry {
  const tabBlurEvents = violations.filter(
    (v) => v.type === "WINDOW_BLUR" || v.type === "VISIBILITY_HIDDEN"
  ).length;

  if (responses.length === 0) {
    return {
      reading_and_planning_latency_sec: 0,
      active_typing_duration_sec: 0,
      backspace_to_char_ratio: 0,
      inter_paragraph_pauses_over_3s: 0,
      tab_blur_events: tabBlurEvents,
    };
  }

  const meanLatencyMs =
    responses.reduce((sum, r) => sum + (r.biometrics?.timeToFirstKeystrokeMs ?? 0), 0) /
    responses.length;
  const totalActiveMs = responses.reduce(
    (sum, r) => sum + (r.biometrics?.activeTypingDurationMs ?? 0),
    0
  );
  const totalBackspaces = responses.reduce(
    (sum, r) => sum + (r.biometrics?.backspaceCount ?? 0),
    0
  );
  const totalChars = responses.reduce(
    (sum, r) => sum + Math.max(r.charCount ?? 0, r.responseText?.length ?? 0),
    0
  );
  const totalInterParagraphPauses = responses.reduce(
    (sum, r) => sum + (r.biometrics?.interParagraphPausesOver3s ?? 0),
    0
  );

  return {
    reading_and_planning_latency_sec: roundTo(meanLatencyMs / 1000, 1),
    active_typing_duration_sec: roundTo(totalActiveMs / 1000, 1),
    backspace_to_char_ratio:
      totalChars > 0 ? roundTo(totalBackspaces / totalChars, 2) : 0,
    inter_paragraph_pauses_over_3s: totalInterParagraphPauses,
    tab_blur_events: tabBlurEvents,
  };
}

export function buildDeterministicAssessmentPayload(params: {
  candidateId: string;
  assessmentModule: string;
  responses: QuestionResponsePayload[];
  questionBank: AssessmentQuestion[];
  violations?: SecurityViolationEvent[];
  telemetryOverride?: Partial<DeterministicTelemetry>;
}): DeterministicAssessmentPayload {
  const {
    candidateId,
    assessmentModule,
    responses,
    questionBank,
    violations = [],
    telemetryOverride,
  } = params;

  const computedTelemetry = computeKeystrokeTelemetry(responses, violations);
  const telemetry: DeterministicTelemetry = {
    reading_and_planning_latency_sec:
      telemetryOverride?.reading_and_planning_latency_sec ??
      computedTelemetry.reading_and_planning_latency_sec,
    active_typing_duration_sec:
      telemetryOverride?.active_typing_duration_sec ??
      computedTelemetry.active_typing_duration_sec,
    backspace_to_char_ratio:
      telemetryOverride?.backspace_to_char_ratio ??
      computedTelemetry.backspace_to_char_ratio,
    inter_paragraph_pauses_over_3s:
      telemetryOverride?.inter_paragraph_pauses_over_3s ??
      computedTelemetry.inter_paragraph_pauses_over_3s,
    tab_blur_events:
      telemetryOverride?.tab_blur_events ?? computedTelemetry.tab_blur_events,
  };

  const combinedText = responses
    .map((r) => r.responseText || "")
    .filter((t) => t.trim().length > 0)
    .join("\n\n");

  const aggregateTextMetrics = computeDeterministicTextMetrics(combinedText);

  const metSet = new Set<string>();
  const missedSet = new Set<string>();

  const rawResponses = responses.map((resp) => {
    const question = questionBank.find(
      (q) => q.id === resp.questionId || q.promptId === resp.questionId
    );
    const { met, missed } = evaluateHiddenConstraints(
      resp.responseText || "",
      question?.hiddenConstraints
    );

    met.forEach((id) => metSet.add(id));
    missed.forEach((id) => {
      if (!metSet.has(id)) missedSet.add(id);
    });

    return {
      prompt_id: question?.promptId || resp.questionId,
      prompt_intent:
        question?.promptIntent ||
        question?.moralTradeoffAxis ||
        `Evaluates ${resp.dimension.replace(/-/g, " ")}`,
      candidate_text: resp.responseText || "",
    };
  });

  const hiddenConstraintsMet = Array.from(metSet);
  const hiddenConstraintsMissed = Array.from(missedSet).filter(
    (id) => !metSet.has(id)
  );

  return {
    candidate_id: candidateId,
    assessment_module: assessmentModule,
    telemetry,
    competency_metrics: {
      hidden_constraints_met: hiddenConstraintsMet,
      hidden_constraints_missed: hiddenConstraintsMissed,
      flesch_kincaid_grade: aggregateTextMetrics.fleschKincaidGrade,
      sentence_length_std_dev: aggregateTextMetrics.sentenceLengthStdDev,
    },
    linguistic_metrics: {
      word_count: aggregateTextMetrics.wordCount,
      sentence_count: aggregateTextMetrics.sentenceCount,
      syllable_count: aggregateTextMetrics.syllableCount,
      sentence_length_mean: aggregateTextMetrics.sentenceLengthMean,
      pronoun_ratios: aggregateTextMetrics.pronounRatios,
    },
    raw_responses: rawResponses,
  };
}

const CONCRETE_ACTION_TERMS = new Set([
  "deploy", "deployed", "isolate", "isolated", "rollback", "page", "paged",
  "audit", "audited", "notify", "notified", "throttle", "throttled",
  "measure", "measured", "reconcile", "reconciled", "document", "documented",
  "escalate", "escalated", "verify", "verified", "mitigate", "mitigated",
  "assign", "assigned", "schedule", "scheduled", "contact", "contacted",
  "patch", "patched", "drain", "drained", "run", "check", "checked",
  "fix", "fixed", "send", "sent", "disable", "disabled", "enable", "enabled",
  "block", "blocked", "split", "update", "updated", "monitor", "monitored",
  "test", "tested", "ship", "shipped", "reroute", "rerouted", "limit",
  "limited", "investigate", "investigated", "call", "called", "email", "emailed",
]);

const ABSTRACTION_TERMS = new Set([
  "synergy", "alignment", "paradigm", "holistic", "leverage", "strategy",
  "strategic", "ecosystem", "excellence", "vision", "culture", "optimize",
  "optimization", "transformative", "bandwidth", "proactive", "framework",
  "philosophy", "concept", "conceptual", "ideation", "mindset", "methodology",
  "theoretically", "ultimately", "essentially", "fundamentally", "governance",
]);

const SINGLE_WORD_HEDGES = new Set([
  "maybe", "perhaps", "possibly", "might", "could", "somewhat", "arguably",
  "presumably", "likely", "seem", "seems", "seemingly", "appear", "appears",
  "probably", "hopefully", "generally", "roughly", "approximately", "typically",
  "unclear", "uncertain",
]);

const MULTI_WORD_HEDGE_REGEX =
  /\b(?:sort of|kind of|i think|i guess|i believe|in theory|to some extent)\b/gi;

const PASSIVE_CLAUSE_REGEX =
  /\b(?:is|are|was|were|been|be|being|wasn't|weren't|isn't|aren't)\s+(?:being\s+)?(?:[a-z]+(?:ed|en)|made|done|sent|given|taken|broken|driven|held|kept|left|lost|put|run|seen|set|shown|shut|told|written|known)\b/i;

const DEFENSIVE_EXTERNALIZATION_REGEX =
  /\b(?:out of (?:my|our) control|not (?:my|our) fault|caused by (?:upstream|external|the client|third[- ]party)|beyond (?:my|our) control|was (?:forced|blocked) by)\b/i;

export function computeActionToAbstractionRatio(text: string): number {
  const words = tokenizeWords(text);
  if (words.length === 0) return 0;

  let actionCount = 0;
  let abstractionCount = 0;
  for (const w of words) {
    const token = w.toLowerCase();
    if (CONCRETE_ACTION_TERMS.has(token)) actionCount += 1;
    if (ABSTRACTION_TERMS.has(token)) abstractionCount += 1;
  }

  if (actionCount === 0 && abstractionCount === 0) return 0;
  return roundTo(actionCount / Math.max(1, abstractionCount), 2);
}

export function computeEpistemicHedgingScore(text: string): number {
  const words = tokenizeWords(text);
  if (words.length === 0) return 0;

  let hedgeCount = 0;
  for (const w of words) {
    if (SINGLE_WORD_HEDGES.has(w.toLowerCase())) {
      hedgeCount += 1;
    }
  }

  const phraseMatches = text.match(MULTI_WORD_HEDGE_REGEX);
  if (phraseMatches) {
    hedgeCount += phraseMatches.length;
  }

  return roundTo(hedgeCount / words.length, 2);
}

export function computeDefensivePassiveRatio(text: string): number {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return 0;

  let defensivePassiveSentences = 0;
  for (const sentence of sentences) {
    if (
      PASSIVE_CLAUSE_REGEX.test(sentence) ||
      DEFENSIVE_EXTERNALIZATION_REGEX.test(sentence)
    ) {
      defensivePassiveSentences += 1;
    }
  }

  return roundTo(defensivePassiveSentences / sentences.length, 2);
}

export function computeTurnPronounShift(
  turn1Text: string,
  turn2Text: string
): TurnPronounShift {
  const p1 = computePronounRatios(turn1Text);
  const p2 = computePronounRatios(turn2Text);

  const share1 = p1.totalPronouns > 0 ? p1.firstPersonPluralCount / p1.totalPronouns : 0;
  const share2 = p2.totalPronouns > 0 ? p2.firstPersonPluralCount / p2.totalPronouns : 0;

  const passive1 = computeDefensivePassiveRatio(turn1Text);
  const passive2 = computeDefensivePassiveRatio(turn2Text);

  return {
    first_person_plural_delta: roundTo(share2 - share1, 2),
    defensive_passive_delta: roundTo(passive2 - passive1, 2),
  };
}

export function computeAdvancedTelemetry(
  responses: QuestionResponsePayload[]
): AdvancedTelemetry {
  if (responses.length === 0) {
    return {
      mean_typing_burst_words: 0,
      in_place_typo_edits: 0,
      structural_cursor_revisions: 0,
      latency_delta_turn_1_vs_turn_2_sec: 0,
    };
  }

  const burstMeans = responses.map((r) => {
    if (typeof r.biometrics?.meanTypingBurstWords === "number") {
      return r.biometrics.meanTypingBurstWords;
    }
    const pauses = Math.max(1, (r.biometrics?.interParagraphPausesOver3s ?? 0) + 1);
    return r.wordCount / pauses;
  });

  const meanTypingBurstWords = roundTo(
    burstMeans.reduce((sum, v) => sum + v, 0) / burstMeans.length,
    1
  );

  const inPlaceTypoEdits = responses.reduce(
    (sum, r) =>
      sum +
      (typeof r.biometrics?.inPlaceTypoEdits === "number"
        ? r.biometrics.inPlaceTypoEdits
        : r.biometrics?.backspaceCount ?? 0),
    0
  );

  const structuralCursorRevisions = responses.reduce(
    (sum, r) =>
      sum +
      (typeof r.biometrics?.structuralCursorRevisions === "number"
        ? r.biometrics.structuralCursorRevisions
        : r.biometrics?.deleteCount ?? 0),
    0
  );

  const latencyDeltaSec =
    responses.length >= 2
      ? roundTo(
          ((responses[1].biometrics?.timeToFirstKeystrokeMs ?? 0) -
            (responses[0].biometrics?.timeToFirstKeystrokeMs ?? 0)) /
            1000,
          1
        )
      : 0;

  return {
    mean_typing_burst_words: meanTypingBurstWords,
    in_place_typo_edits: inPlaceTypoEdits,
    structural_cursor_revisions: structuralCursorRevisions,
    latency_delta_turn_1_vs_turn_2_sec: latencyDeltaSec,
  };
}

export function buildMultiTurnAssessmentPayload(params: {
  candidateId: string;
  targetRole: string;
  cohortBaselineVersion?: string;
  responses?: QuestionResponsePayload[];
  transcript?: MultiTurnTranscriptItem[];
  telemetryAdvancedOverride?: Partial<AdvancedTelemetry>;
}): MultiTurnAssessmentPayload {
  const {
    candidateId,
    targetRole,
    cohortBaselineVersion = "v2.4",
    responses = [],
    transcript,
    telemetryAdvancedOverride,
  } = params;

  const multiTurnTranscript: MultiTurnTranscriptItem[] =
    transcript && transcript.length > 0
      ? transcript.map((item, idx) => ({
          turn: typeof item.turn === "number" ? item.turn : idx + 1,
          prompt_type:
            item.prompt_type ||
            (idx === 0 ? "baseline_scenario" : "adversarial_pushback"),
          candidate_text: item.candidate_text || "",
        }))
      : responses.map((resp, idx) => ({
          turn: idx + 1,
          prompt_type:
            idx === 0
              ? "baseline_scenario"
              : resp.dimension === "ethical-moral-gauge" ||
                resp.dimension === "socratic-tradeoff"
              ? "adversarial_pushback"
              : "follow_up_probe",
          candidate_text: resp.responseText || "",
        }));

  const computedTelemetry = computeAdvancedTelemetry(responses);
  const telemetry_advanced: AdvancedTelemetry = {
    mean_typing_burst_words:
      telemetryAdvancedOverride?.mean_typing_burst_words ??
      computedTelemetry.mean_typing_burst_words,
    in_place_typo_edits:
      telemetryAdvancedOverride?.in_place_typo_edits ??
      computedTelemetry.in_place_typo_edits,
    structural_cursor_revisions:
      telemetryAdvancedOverride?.structural_cursor_revisions ??
      computedTelemetry.structural_cursor_revisions,
    latency_delta_turn_1_vs_turn_2_sec:
      telemetryAdvancedOverride?.latency_delta_turn_1_vs_turn_2_sec ??
      computedTelemetry.latency_delta_turn_1_vs_turn_2_sec,
  };

  const combinedText = multiTurnTranscript
    .map((t) => t.candidate_text)
    .filter((t) => t.trim().length > 0)
    .join("\n\n");

  const turn1Text = multiTurnTranscript[0]?.candidate_text || "";
  const turn2Text =
    multiTurnTranscript[1]?.candidate_text ||
    multiTurnTranscript[multiTurnTranscript.length - 1]?.candidate_text ||
    "";

  const linguistic_ratios: LinguisticRatios = {
    action_to_abstraction_ratio: computeActionToAbstractionRatio(combinedText),
    epistemic_hedging_score: computeEpistemicHedgingScore(combinedText),
    turn_1_to_turn_2_pronoun_shift: computeTurnPronounShift(turn1Text, turn2Text),
  };

  return {
    candidate_id: candidateId,
    target_role: targetRole,
    cohort_baseline_version: cohortBaselineVersion,
    telemetry_advanced,
    linguistic_ratios,
    multi_turn_transcript: multiTurnTranscript,
  };
}



