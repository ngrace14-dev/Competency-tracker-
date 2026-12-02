export type RoleCategory =
  | "fullstack-engineer"
  | "security-architect"
  | "ai-systems-engineer"
  | "product-operations";

export type QuestionDimension =
  | "technical-competency"
  | "socratic-tradeoff"
  | "ethical-moral-gauge"
  | "operational-literacy";

export interface AssessmentQuestion {
  id: string;
  role: RoleCategory;
  dimension: QuestionDimension;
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
  evaluatorNotes: string;
}

export interface ApplicantAuditProfile {
  auditId: string;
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
}
