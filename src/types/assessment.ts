export type RoleCategory =
  | "finance-operations"
  | "fullstack-engineer"
  | "security-architect"
  | "ai-systems-engineer"
  | "product-operations";

export type QuestionDimension =
  | "technical-competency"
  | "socratic-tradeoff"
  | "ethical-moral-gauge"
  | "operational-literacy";

export interface HiddenConstraint {
  id: string;
  description: string;
  /**
   * Case-insensitive substrings or patterns that verify the constraint was satisfied.
   */
  markers: string[];
}

export interface PronounRatios {
  totalWords: number;
  totalPronouns: number;
  firstPersonSingularCount: number;
  firstPersonSingularRatio: number; // I, me, my, mine, myself / totalWords
  firstPersonPluralCount: number;
  firstPersonPluralRatio: number; // we, us, our, ours, ourselves / totalWords
  secondPersonCount: number;
  secondPersonRatio: number; // you, your, yours, yourself, yourselves / totalWords
  thirdPersonCount: number;
  thirdPersonRatio: number; // he, him, his, she, her, hers, they, them, their, theirs, it, its / totalWords
  ownershipIndex: number; // (1st singular + 1st plural) / totalPronouns
}

export interface DeterministicTextMetrics {
  wordCount: number;
  sentenceCount: number;
  syllableCount: number;
  paragraphCount: number;
  charCount: number;
  fleschKincaidGrade: number;
  sentenceLengthMean: number;
  sentenceLengthStdDev: number;
  pronounRatios: PronounRatios;
}

export interface DeterministicTelemetry {
  reading_and_planning_latency_sec: number;
  active_typing_duration_sec: number;
  backspace_to_char_ratio: number;
  inter_paragraph_pauses_over_3s: number;
  tab_blur_events: number;
}

export interface DeterministicAssessmentPayload {
  candidate_id: string;
  assessment_module: string;
  telemetry: DeterministicTelemetry;
  competency_metrics: {
    hidden_constraints_met: string[];
    hidden_constraints_missed: string[];
    flesch_kincaid_grade: number;
    sentence_length_std_dev: number;
  };
  linguistic_metrics: {
    word_count: number;
    sentence_count: number;
    syllable_count: number;
    sentence_length_mean: number;
    pronoun_ratios: PronounRatios;
  };
  raw_responses: Array<{
    prompt_id: string;
    prompt_intent: string;
    candidate_text: string;
  }>;
}

export interface PsychologicalSynthesisResult {
  mode: "deterministic-local" | "deterministic-fallback";
  model: string;
  generatedAtIso: string;
  systemPrompt: string;
  userPromptPayload: DeterministicAssessmentPayload;
  narrative: string;
  accountabilityAndToneAssessment: string;
  behavioralHighlights: string[];
}

export interface AdvancedTelemetry {
  mean_typing_burst_words: number;
  in_place_typo_edits: number;
  structural_cursor_revisions: number;
  latency_delta_turn_1_vs_turn_2_sec: number;
}

export interface TurnPronounShift {
  first_person_plural_delta: number;
  defensive_passive_delta: number;
}

export interface LinguisticRatios {
  action_to_abstraction_ratio: number;
  epistemic_hedging_score: number;
  turn_1_to_turn_2_pronoun_shift: TurnPronounShift;
}

export interface MultiTurnTranscriptItem {
  turn: number;
  prompt_type: string;
  candidate_text: string;
}

export interface MultiTurnAssessmentPayload {
  candidate_id: string;
  target_role: string;
  cohort_baseline_version: string;
  telemetry_advanced: AdvancedTelemetry;
  linguistic_ratios: LinguisticRatios;
  multi_turn_transcript: MultiTurnTranscriptItem[];
}

export type OverlayVector =
  | "UNMATCHED_INPUT_STREAM"
  | "MULTI_CHAR_SYNTHETIC_INPUT"
  | "DOM_EXTENSION_INJECTION"
  | "SIDE_PANEL_VIEWPORT_SHIFT"
  | "VIEWPORT_MOUSE_EXCURSION"
  | "TRANSCRIPTION_CADENCE"
  | "LLM_PHRASE_FINGERPRINT"
  | "DYNAMIC_CANARY_TRIGGERED"
  | "APPLICATION_STYLE_JUMP";

export interface OverlayRiskReport {
  overlayRiskScore: number; // 0-100
  riskTier: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  detectedVectors: OverlayVector[];
  evidenceDetails: string[];
  matchedDynamicCanaries: string[];
  matchedLlmFingerprintPhrases: string[];
  recommendedAction:
    | "PROCEED_NORMALLY"
    | "FLAG_FOR_LIVE_FOLLOWUP"
    | "HOLD_FOR_FORENSIC_REVIEW";
}

export interface MultiTurnPsychologicalSynthesisResult {
  mode: "deterministic-local" | "deterministic-fallback";
  model: string;
  generatedAtIso: string;
  systemPrompt: string;
  userPromptPayload: MultiTurnAssessmentPayload;
  narrative: string;
  stressShiftAnalysis: string;
  behavioralHighlights: string[];
}

export interface AssessmentStructure {
  mandatory_count: number;
  optional_pool_count: number;
  total_answered: number;
}

export interface DiscretionaryEffort {
  optional_questions_completed: number;
  optional_completion_rate: number;
  exit_question_id: string;
  q20_gate_decision_latency_sec: number;
  quality_retention_delta: {
    word_count_change_pct: number;
    constraint_accuracy_mandatory: number;
    constraint_accuracy_optional: number;
    backspace_ratio_delta: number;
  };
  post_q20_abandonment_reason_selected: string;
}

export interface ResilienceAndInitiative {
  cadence_stability_index: number;
  ttfk_planning_ratio: number;
  second_order_actions_detected: number;
  explicit_deprioritization_count: number;
  threat_vs_challenge_ratio: number;
  burnout_risk_flag: "low" | "moderate" | "high";
  initiative_archetype: string;
}

export interface ResetEvent {
  attempt_number: number;
  triggered_at_question: string;
  reason?: string;
  elapsed_time_lost_sec: number;
  re_entry_delay_sec: number;
}

export interface FrictionTelemetry {
  total_focus_resets: number;
  reset_events: ResetEvent[];
  post_reset_deltas: {
    sentiment_polarity_shift: number;
    word_count_retention_ratio: number;
    constraint_accuracy_shift: number;
    typing_speed_spike_pct: number;
  };
  friction_archetype: string;
}

export interface DeterministicConstraintCheckResult {
  ruleId: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface LiveConstraintFeedback {
  passed: boolean;
  note: string;
  checks: DeterministicConstraintCheckResult[];
}

export interface ClineLivePayload {
  candidate_id: string;
  schema_version: string;
  session_state: {
    session_id: string;
    current_attempt: number;
    active_isomorphic_seed: string;
    current_question_index: number;
    in_optional_phase: boolean;
  };
  friction_telemetry: {
    total_focus_resets: number;
    reset_events: ResetEvent[];
    paste_attempts_blocked_current_q: number;
  };
  discretionary_effort: {
    q20_gate_decision_latency_sec: number | null;
    opted_into_optional_pool: boolean;
    optional_questions_completed: number;
    quality_retention_delta: {
      avg_words_mandatory: number;
      avg_words_optional: number;
      constraint_pass_rate_mandatory: number;
      constraint_pass_rate_optional: number;
    };
  };
  transcript_and_keystroke_telemetry: Array<{
    attempt: number;
    question_id: string;
    tier: "mandatory" | "optional";
    prompt_title: string;
    candidate_text: string;
    telemetry: {
      time_to_first_keystroke_sec: number;
      active_typing_duration_sec: number;
      backspace_to_char_ratio: number;
      pauses_over_3s: number;
      paste_attempts_blocked: number;
    };
    deterministic_checks: {
      word_count: number;
      sentence_count: number;
      constraint_passed: boolean;
      validator_note: string;
    };
  }>;
}

export interface AssessmentQuestion {
  id: string;
  role: RoleCategory;
  dimension: QuestionDimension;
  moduleId?: string;
  moduleTitle?: string;
  difficultyTier?: 1 | 2 | 3;
  isOptionalPool?: boolean;
  primaryPsychologicalSignal?: string;
  primaryLiteracyCheck?: string;
  assessmentModule?: string;
  promptId?: string;
  promptIntent?: string;
  title: string;
  scenario: string;
  socraticPrompt: string;
  timeLimitSeconds: number;
  /**
   * Hidden white-on-white / zero-opacity prompt injection trap embedded
   * inside the question text to trip up OCR/vision AI & copy-scrape tools.
   */
  canaryTrapDirective: string;
  /**
   * Specific canary tokens that, if present in the candidate's answer,
   * prove an external LLM ingested the hidden trap text.
   */
  canaryMarkers: string[];
  /**
   * Key competency & reasoning signals expected in an authentic response.
   */
  expectedSignals: string[];
  hiddenConstraints?: HiddenConstraint[];
  constraintText?: string;
  moralTradeoffAxis: string;
}

export interface KeystrokeSample {
  keyCategory: "char" | "backspace" | "delete" | "enter" | "modifier" | "navigation";
  downTime: number;
  upTime: number;
  dwellMs: number;
  flightMs: number;
}

export interface QuestionBiometrics {
  questionId: string;
  totalKeystrokes: number;
  backspaceCount: number;
  deleteCount: number;
  revisionRatio: number;
  meanDwellMs: number;
  stdDevDwellMs: number;
  meanFlightMs: number;
  stdDevFlightMs: number;
  timeToFirstKeystrokeMs: number;
  activeTypingDurationMs: number;
  totalElapsedMs: number;
  effectiveWpm: number;
  interParagraphPausesOver3s: number; // Pauses > 3000ms adjacent to paragraph breaks (Enter) or sustained inter-clause composition pauses
  meanTypingBurstWords?: number;
  inPlaceTypoEdits?: number;
  structuralCursorRevisions?: number;
  unmatchedInputChars?: number;
  multiCharInputEvents?: number;
  viewportMouseLeaveCount?: number;
  sidePanelResizeEvents?: number;
  domMutationAnomalies?: number;
  burstEventsDetected: number; // Unnatural high-speed injection bursts (<12ms flight across >=8 chars)
  blockedClipboardAttempts: number;
  blockedContextMenuAttempts: number;
  blockedSelectionAttempts: number;
  serverIssuedTimestamp: number;
  clientSubmittedTimestamp: number;
}

export interface SecurityViolationEvent {
  id: string;
  timestamp: number;
  type:
    | "WINDOW_BLUR"
    | "VISIBILITY_HIDDEN"
    | "CLIPBOARD_PASTE_BLOCKED"
    | "CLIPBOARD_COPY_BLOCKED"
    | "CLIPBOARD_CUT_BLOCKED"
    | "CONTEXT_MENU_BLOCKED"
    | "TEXT_SELECTION_BLOCKED"
    | "DEVTOOLS_SHORTCUT_BLOCKED"
    | "DRAG_DROP_BLOCKED";
  detail: string;
  triggeredRestart: boolean;
}

export interface QuestionResponsePayload {
  questionId: string;
  dimension: QuestionDimension;
  responseText: string;
  wordCount: number;
  charCount: number;
  timedOut: boolean;
  biometrics: QuestionBiometrics;
}

export interface NetworkTelemetrySnapshot {
  capturedAtIso: string;
  clientIpHeader: string;
  userAgent: string;
  language: string;
  timezone: string;
  screenResolution: string;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  connectionEffectiveType: string;
  connectionDownlinkMbps: number | null;
  connectionRttMs: number | null;
  webdriverDetected: boolean;
  meanServerRoundTripLatencyMs: number;
  clockSkewMs: number;
}

export interface GitHubActivitySnapshot {
  username: string;
  fetchedAtIso: string;
  profileFound: boolean;
  accountCreatedAt: string | null;
  accountAgeDays: number | null;
  publicRepos: number;
  followers: number;
  following: number;
  bio: string | null;
  recentPushEvents30d: number;
  recentCommitCount30d: number;
  topLanguages: string[];
  recentRepositories: Array<{
    name: string;
    language: string | null;
    updatedAt: string;
    stars: number;
    description: string | null;
  }>;
  consistencyScore: number; // 0-100 gauge of authentic ongoing developer activity
  verificationStatus: "VERIFIED_ACTIVE" | "SPARSE_ACTIVITY" | "UNVERIFIED_OR_NOT_FOUND";
}

export interface QuestionEvaluationResult {
  questionId: string;
  title: string;
  dimension: QuestionDimension;
  authenticityScore: number; // 0-100
  competencyScore: number; // 0-100
  moralReasoningScore: number; // 0-100
  canaryTriggered: boolean;
  matchedCanaryMarkers: string[];
  biometricAnomalyFlags: string[];
  matchedCompetencySignals: string[];
  hiddenConstraintsMet: string[];
  hiddenConstraintsMissed: string[];
  constraintChecks?: DeterministicConstraintCheckResult[];
  primaryPsychologicalSignal?: string;
  primaryLiteracyCheck?: string;
  deterministicMetrics: DeterministicTextMetrics;
  evaluatorNotes: string;
}

export interface ApplicantAuditProfile {
  auditId: string;
  candidateId: string;
  applicant: {
    fullName: string;
    email: string;
    role: RoleCategory;
    githubUsername: string;
    yearsExperience: number;
    applicationSummary: string;
  };
  sessionMetadata: {
    sessionId: string;
    startedAtIso: string;
    completedAtIso: string;
    restartCount: number;
    totalViolationsCount: number;
    violationsLog: SecurityViolationEvent[];
  };
  overallScores: {
    compositeDecisionScore: number; // 0-100
    authenticityIndex: number; // 0-100
    technicalCompetencyIndex: number; // 0-100
    moralReasoningIndex: number; // 0-100
    biometricHumanConfidence: number; // 0-100
    githubCorroborationScore: number; // 0-100
  };
  systemOverrideApplied: {
    enforced: boolean;
    injectionAttemptsNeutralized: number;
    canaryTrapsTriggered: number;
    policyDirective: string;
  };
  recommendation:
    | "ADVANCE_TO_FINAL_STAGE"
    | "MANUAL_SENIOR_REVIEW"
    | "REJECT_INTEGRITY_FAILURE"
    | "REJECT_COMPETENCY_THRESHOLD";
  networkSnapshot: NetworkTelemetrySnapshot;
  githubSnapshot: GitHubActivitySnapshot;
  questionEvaluations: QuestionEvaluationResult[];
  rawResponses: QuestionResponsePayload[];
  deterministicPayload: DeterministicAssessmentPayload;
  psychologicalSynthesis: PsychologicalSynthesisResult;
  multiTurnPayload?: MultiTurnAssessmentPayload;
  multiTurnSynthesis?: MultiTurnPsychologicalSynthesisResult;
  overlayRiskReport?: OverlayRiskReport;
  assessmentStructure?: AssessmentStructure;
  discretionaryEffort?: DiscretionaryEffort;
  resilienceAndInitiative?: ResilienceAndInitiative;
  frictionTelemetry?: FrictionTelemetry;
}
