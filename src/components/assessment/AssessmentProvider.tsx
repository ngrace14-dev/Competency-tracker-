"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAssessmentTelemetry } from "@/hooks/useAssessmentTelemetry";
import {
  evaluateLiveConstraintFeedback,
  extractPromptConstraintBanner,
} from "@/lib/questionConstraints";
import { splitSentences, tokenizeWords } from "@/lib/deterministicMetrics";
import type {
  ApplicantAuditProfile,
  AssessmentQuestion,
  ClineLivePayload,
  LiveConstraintFeedback,
  QuestionResponsePayload,
  ResetEvent,
  RoleCategory,
  SecurityViolationEvent,
} from "@/types/assessment";

export type AssessmentModalType = "reset" | "q20_gate" | "completion" | null;

export interface ApplicantIntakeInfo {
  fullName: string;
  email: string;
  role: RoleCategory;
  githubUsername: string;
  yearsExperience: number;
  applicationSummary: string;
}

export interface InitialSessionBundle {
  sessionId: string;
  serverIssuedTimestamp: number;
  questions: AssessmentQuestion[];
  optionalPool: AssessmentQuestion[];
}

export interface AssessmentContextValue {
  mode: "integrated" | "standalone";
  applicant: ApplicantIntakeInfo;
  candidateId: string;
  sessionId: string;
  attemptNumber: number;
  activeSeedLabel: string;
  isLoadingQuestions: boolean;
  questions: AssessmentQuestion[];
  optionalPool: AssessmentQuestion[];
  mandatoryCount: number;
  currentIndex: number;
  activeQuestion: AssessmentQuestion | null;
  inOptionalPhase: boolean;
  responseText: string;
  setResponseText: (val: string) => void;
  wordCount: number;
  sentenceCount: number;
  constraintBanner: string;
  liveConstraintFeedback: LiveConstraintFeedback;
  elapsedPromptSec: number;
  graceWarningVisible: boolean;
  pasteBlockedMessage: string | null;
  activeModal: AssessmentModalType;
  isInspectorOpen: boolean;
  openInspector: () => void;
  closeInspector: () => void;
  totalFocusResets: number;
  resetEvents: ResetEvent[];
  lastResetSummary: {
    triggeredAtQuestion: string;
    elapsedTimeLostSec: number;
    nextSeedLabel: string;
    nextAttemptNumber: number;
  } | null;
  q20GateDecisionLatencySec: number | null;
  gateLiveSeconds: number;
  abandonmentReasonSelected: string;
  setAbandonmentReasonSelected: (reason: string) => void;
  exitReason: string;
  optionalAnsweredCount: number;
  totalOptionalPoolCount: number;
  isSubmittingAudit: boolean;
  auditProfile: ApplicantAuditProfile | null;
  auditError: string | null;
  submitCurrentResponse: () => Promise<void>;
  finishEarly: () => Promise<void>;
  decideQ20Gate: (optedIn: boolean) => Promise<void>;
  simulateTabBlurReset: () => void;
  acknowledgeFocusReset: () => Promise<void>;
  restartAssessment: () => Promise<void>;
  compileClinePayload: () => ClineLivePayload;
  onViewAuditProfile: () => void;
  telemetryHandlers: ReturnType<typeof useAssessmentTelemetry>;
}

const AssessmentContext = createContext<AssessmentContextValue | null>(null);

export function useAssessment() {
  const ctx = useContext(AssessmentContext);
  if (!ctx) {
    throw new Error("useAssessment must be used within an AssessmentProvider");
  }
  return ctx;
}

const DEFAULT_STANDALONE_APPLICANT: ApplicantIntakeInfo = {
  fullName: "Standalone Candidate",
  email: "candidate@veritas-eval.local",
  role: "finance-operations",
  githubUsername: "octocat",
  yearsExperience: 5,
  applicationSummary: "Operations and internal controls candidate evaluated via standalone viewport.",
};

interface RecordedClineTranscriptEntry {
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
}

export interface AssessmentProviderProps {
  mode?: "integrated" | "standalone";
  initialApplicant?: ApplicantIntakeInfo;
  initialSessionData?: InitialSessionBundle | null;
  onAuditCompleted?: (profile: ApplicantAuditProfile) => void;
  onExitToIntake?: () => void;
  children: React.ReactNode;
}

export function AssessmentProvider({
  mode = "standalone",
  initialApplicant,
  initialSessionData,
  onAuditCompleted,
  onExitToIntake,
  children,
}: AssessmentProviderProps) {
  const applicant = initialApplicant ?? DEFAULT_STANDALONE_APPLICANT;

  const [candidateId] = useState(
    () => `CAND-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
  );
  const [sessionId, setSessionId] = useState(initialSessionData?.sessionId || "");
  const [sessionStartedAtIso, setSessionStartedAtIso] = useState(() => new Date().toISOString());
  const [serverIssuedTimestamp, setServerIssuedTimestamp] = useState(
    initialSessionData?.serverIssuedTimestamp || Date.now()
  );
  const [attemptNumber, setAttemptNumber] = useState(1);
  const [activeSeedLabel, setActiveSeedLabel] = useState("SEED_A");
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(!initialSessionData);

  const [questions, setQuestions] = useState<AssessmentQuestion[]>(
    initialSessionData?.questions || []
  );
  const [optionalPool, setOptionalPool] = useState<AssessmentQuestion[]>(
    initialSessionData?.optionalPool || []
  );
  const [mandatoryCount, setMandatoryCount] = useState(
    initialSessionData?.questions.length || 20
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [inOptionalPhase, setInOptionalPhase] = useState(false);
  const [responseText, setResponseText] = useState("");

  const [activeModal, setActiveModal] = useState<AssessmentModalType>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);

  const [collectedResponses, setCollectedResponses] = useState<QuestionResponsePayload[]>([]);
  const [preResetResponses, setPreResetResponses] = useState<QuestionResponsePayload[]>([]);
  const [transcriptHistory, setTranscriptHistory] = useState<RecordedClineTranscriptEntry[]>([]);
  const [resetEvents, setResetEvents] = useState<ResetEvent[]>([]);
  const [violations, setViolations] = useState<SecurityViolationEvent[]>([]);
  const [lastResetSummary, setLastResetSummary] =
    useState<AssessmentContextValue["lastResetSummary"]>(null);

  const [q20GateDecisionLatencySec, setQ20GateDecisionLatencySec] = useState<number | null>(null);
  const [gateLiveSeconds, setGateLiveSeconds] = useState(0);
  const [optedIntoOptionalPool, setOptedIntoOptionalPool] = useState(false);
  const [abandonmentReasonSelected, setAbandonmentReasonSelected] = useState("none");
  const [exitReason, setExitReason] = useState("completed");

  const [isSubmittingAudit, setIsSubmittingAudit] = useState(false);
  const [auditProfile, setAuditProfile] = useState<ApplicantAuditProfile | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);

  const attemptStartMsRef = useRef<number>(Date.now());
  const resetModalShownAtRef = useRef<number | null>(null);
  const gateShownAtRef = useRef<number | null>(null);
  const pendingAuditProfileRef = useRef<ApplicantAuditProfile | null>(null);

  const activeQuestion = questions[currentIndex] || null;
  const isLockedInModal = activeModal !== null || isInspectorOpen;

  const loadQuestionBank = useCallback(
    async (nextAttempt: number, excludeIds: string[] = [], isRestart = false) => {
      setIsLoadingQuestions(true);
      try {
        const params = new URLSearchParams({
          role: applicant.role,
          attempt: String(nextAttempt),
        });
        if (excludeIds.length > 0) params.set("exclude", excludeIds.join(","));

        const res = await fetch(`/api/questions?${params.toString()}`);
        const data = await res.json();
        const loadedQuestions: AssessmentQuestion[] = data.questions || [];
        const loadedOptional: AssessmentQuestion[] = data.optionalPool || [];

        setSessionId(data.sessionId || "");
        setServerIssuedTimestamp(data.serverIssuedTimestamp || Date.now());
        setQuestions(loadedQuestions);
        setOptionalPool(loadedOptional);
        setMandatoryCount(loadedQuestions.length);
        setCurrentIndex(0);
        setInOptionalPhase(false);
        setResponseText("");
        setCollectedResponses([]);
        attemptStartMsRef.current = Date.now();
        if (!isRestart) {
          setSessionStartedAtIso(new Date().toISOString());
        }
      } finally {
        setIsLoadingQuestions(false);
      }
    },
    [applicant.role]
  );

  // Auto-fetch in standalone mode if no initialSessionData was passed
  useEffect(() => {
    if (!initialSessionData) {
      loadQuestionBank(1, [], false);
    }
  }, [initialSessionData, loadQuestionBank]);

  const handleViolationRecorded = useCallback((ev: SecurityViolationEvent) => {
    setViolations((prev) => [ev, ...prev]);
  }, []);

  const triggerFocusReset = useCallback(
    (sourceReason = "window_blur_exceeded_1.5s") => {
      if (activeModal !== null || !activeQuestion) return;

      const elapsedLost = Number(((Date.now() - attemptStartMsRef.current) / 1000).toFixed(1));
      const nextAttempt = attemptNumber + 1;
      const nextSeed = `SEED_${String.fromCharCode(64 + ((nextAttempt - 1) % 26) + 1)}`;

      resetModalShownAtRef.current = Date.now();

      if (preResetResponses.length === 0 && collectedResponses.length > 0) {
        setPreResetResponses(collectedResponses);
      }

      setResetEvents((prev) => [
        ...prev,
        {
          attempt_number: attemptNumber,
          triggered_at_question: activeQuestion.id,
          reason: sourceReason,
          elapsed_time_lost_sec: elapsedLost,
          re_entry_delay_sec: 0,
        },
      ]);

      setLastResetSummary({
        triggeredAtQuestion: activeQuestion.id,
        elapsedTimeLostSec: elapsedLost,
        nextSeedLabel: `${nextSeed}-0${nextAttempt}`,
        nextAttemptNumber: nextAttempt,
      });

      setActiveModal("reset");
    },
    [activeModal, activeQuestion, attemptNumber, collectedResponses, preResetResponses.length]
  );

  const telemetry = useAssessmentTelemetry({
    questionId: activeQuestion?.id || "Q-INIT",
    serverIssuedTimestamp,
    isActive: !isLoadingQuestions && activeQuestion !== null && activeModal !== "completion",
    isLockedInModal,
    graceDurationMs: 1500,
    onFocusResetTriggered: triggerFocusReset,
    onViolationRecorded: handleViolationRecorded,
  });

  // Live Gate Decision Timer while Q20 Gate modal is open
  useEffect(() => {
    if (activeModal !== "q20_gate") return;
    gateShownAtRef.current = Date.now();
    setGateLiveSeconds(0);
    const interval = setInterval(() => {
      if (gateShownAtRef.current) {
        setGateLiveSeconds(Number(((Date.now() - gateShownAtRef.current) / 1000).toFixed(1)));
      }
    }, 100);
    return () => clearInterval(interval);
  }, [activeModal]);

  const wordCount = useMemo(() => tokenizeWords(responseText).length, [responseText]);
  const sentenceCount = useMemo(() => splitSentences(responseText).length, [responseText]);
  const constraintBanner = useMemo(
    () =>
      activeQuestion
        ? extractPromptConstraintBanner(activeQuestion)
        : "Provide a direct, concrete response.",
    [activeQuestion]
  );
  const liveConstraintFeedback = useMemo(
    () =>
      activeQuestion
        ? evaluateLiveConstraintFeedback(activeQuestion, responseText)
        : { passed: false, note: "Awaiting input...", checks: [] },
    [activeQuestion, responseText]
  );

  const submitToAuditEndpoint = useCallback(
    async (
      finalResponses: QuestionResponsePayload[],
      overrideGateLatency?: number,
      overrideAbandonReason?: string
    ) => {
      setIsSubmittingAudit(true);
      setAuditError(null);
      try {
        const nav = typeof navigator !== "undefined" ? navigator : null;
        const conn =
          nav && "connection" in nav
            ? (
                nav as unknown as {
                  connection?: {
                    effectiveType?: string;
                    downlink?: number;
                    rtt?: number;
                  };
                }
              ).connection
            : undefined;

        const clientNetworkInfo = {
          userAgent: nav?.userAgent || "Unknown Browser",
          language: nav?.language || "en-US",
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          screenResolution:
            typeof window !== "undefined"
              ? `${window.screen.width}x${window.screen.height}`
              : "1920x1080",
          hardwareConcurrency: nav?.hardwareConcurrency || 8,
          deviceMemoryGb:
            nav && "deviceMemory" in nav
              ? Number((nav as unknown as { deviceMemory?: number }).deviceMemory)
              : null,
          connectionEffectiveType: conn?.effectiveType || "4g",
          connectionDownlinkMbps: conn?.downlink ?? 10,
          connectionRttMs: conn?.rtt ?? 35,
          webdriverDetected: Boolean(nav?.webdriver),
          clientDispatchTimestamp: Date.now(),
        };

        const res = await fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            candidateId,
            applicant,
            sessionMetadata: {
              sessionId,
              startedAtIso: sessionStartedAtIso,
              restartCount: resetEvents.length,
              violationsLog: violations,
              resetEvents,
              preResetResponses,
              q20GateDecisionLatencySec:
                overrideGateLatency ?? q20GateDecisionLatencySec ?? 0,
              abandonmentReasonSelected:
                overrideAbandonReason ?? abandonmentReasonSelected,
              mandatoryCount,
              optionalPoolCount: optionalPool.length,
            },
            clientNetworkInfo,
            responses: finalResponses,
          }),
        });

        if (!res.ok) {
          throw new Error(`Audit submission failed (${res.status})`);
        }
        const data = await res.json();
        if (data.auditProfile) {
          pendingAuditProfileRef.current = data.auditProfile;
          setAuditProfile(data.auditProfile);
        }
      } catch (err) {
        setAuditError(err instanceof Error ? err.message : "Failed to submit audit");
      } finally {
        setIsSubmittingAudit(false);
      }
    },
    [
      abandonmentReasonSelected,
      applicant,
      candidateId,
      mandatoryCount,
      optionalPool.length,
      preResetResponses,
      q20GateDecisionLatencySec,
      resetEvents,
      sessionId,
      sessionStartedAtIso,
      violations,
    ]
  );

  const commitCurrentResponse = useCallback(() => {
    if (!activeQuestion) return collectedResponses;
    const trimmed = responseText.trim();
    const wc = tokenizeWords(trimmed).length;
    const sc = splitSentences(trimmed).length;
    const { biometrics: bioSnapshot, liveTiming } = telemetry.compileQuestionSnapshots(
      trimmed.length
    );
    const feedback = evaluateLiveConstraintFeedback(activeQuestion, trimmed);

    const payload: QuestionResponsePayload = {
      questionId: activeQuestion.id,
      dimension: activeQuestion.dimension,
      responseText: trimmed,
      wordCount: wc,
      charCount: trimmed.length,
      timedOut: false,
      biometrics: bioSnapshot,
    };

    const transcriptEntry: RecordedClineTranscriptEntry = {
      attempt: attemptNumber,
      question_id: activeQuestion.id,
      tier: inOptionalPhase ? "optional" : "mandatory",
      prompt_title: activeQuestion.title,
      candidate_text: trimmed,
      telemetry: {
        time_to_first_keystroke_sec: liveTiming.ttfkSec,
        active_typing_duration_sec: liveTiming.activeTypingDurationSec,
        backspace_to_char_ratio: Number(
          (liveTiming.backspaceCount / Math.max(1, trimmed.length)).toFixed(3)
        ),
        pauses_over_3s: liveTiming.pausesOver3s,
        paste_attempts_blocked: liveTiming.pasteAttemptsBlocked,
      },
      deterministic_checks: {
        word_count: wc,
        sentence_count: sc,
        constraint_passed: feedback.passed,
        validator_note: feedback.note,
      },
    };

    const updatedResponses = [...collectedResponses, payload];
    setCollectedResponses(updatedResponses);
    setTranscriptHistory((prev) => [...prev, transcriptEntry]);
    return updatedResponses;
  }, [activeQuestion, attemptNumber, collectedResponses, inOptionalPhase, responseText, telemetry]);

  const finishAssessmentFlow = useCallback(
    async (
      reason: string,
      finalResponses: QuestionResponsePayload[],
      overrideGateLatency?: number,
      overrideAbandonReason?: string
    ) => {
      setExitReason(reason);
      setActiveModal("completion");
      await submitToAuditEndpoint(finalResponses, overrideGateLatency, overrideAbandonReason);
    },
    [submitToAuditEndpoint]
  );

  const submitCurrentResponse = useCallback(async () => {
    if (!activeQuestion) return;
    const updatedResponses = commitCurrentResponse();

    if (!inOptionalPhase && currentIndex + 1 >= mandatoryCount) {
      if (optionalPool.length > 0) {
        setActiveModal("q20_gate");
      } else {
        await finishAssessmentFlow("completed_mandatory_core", updatedResponses);
      }
      return;
    }

    if (currentIndex + 1 >= questions.length) {
      await finishAssessmentFlow("completed_all_questions", updatedResponses);
      return;
    }

    setCurrentIndex((i) => i + 1);
    setResponseText("");
    setServerIssuedTimestamp(Date.now());
    telemetry.resetForQuestion();
  }, [
    activeQuestion,
    commitCurrentResponse,
    currentIndex,
    finishAssessmentFlow,
    inOptionalPhase,
    mandatoryCount,
    optionalPool.length,
    questions.length,
    telemetry,
  ]);

  const finishEarly = useCallback(async () => {
    let finalResponses = collectedResponses;
    if (responseText.trim().length > 0) {
      finalResponses = commitCurrentResponse();
    }
    await finishAssessmentFlow("voluntary_optional_exit", finalResponses);
  }, [collectedResponses, commitCurrentResponse, finishAssessmentFlow, responseText]);

  const decideQ20Gate = useCallback(
    async (optedIn: boolean) => {
      const latency = gateShownAtRef.current
        ? Number(((Date.now() - gateShownAtRef.current) / 1000).toFixed(2))
        : 0;
      setQ20GateDecisionLatencySec(latency);
      setOptedIntoOptionalPool(optedIn);

      if (!optedIn) {
        await finishAssessmentFlow(
          "bare_minimum_exit_at_q20",
          collectedResponses,
          latency,
          abandonmentReasonSelected
        );
        return;
      }

      const merged = [...questions, ...optionalPool];
      setQuestions(merged);
      setInOptionalPhase(true);
      setActiveModal(null);
      setCurrentIndex((i) => i + 1);
      setResponseText("");
      setServerIssuedTimestamp(Date.now());
      telemetry.resetForQuestion();
    },
    [
      abandonmentReasonSelected,
      collectedResponses,
      finishAssessmentFlow,
      optionalPool,
      questions,
      telemetry,
    ]
  );

  const simulateTabBlurReset = useCallback(() => {
    triggerFocusReset("simulated_tab_blur_test");
  }, [triggerFocusReset]);

  const acknowledgeFocusReset = useCallback(async () => {
    const delaySec = resetModalShownAtRef.current
      ? Number(((Date.now() - resetModalShownAtRef.current) / 1000).toFixed(2))
      : 0;

    setResetEvents((prev) =>
      prev.map((ev, idx) =>
        idx === prev.length - 1 ? { ...ev, re_entry_delay_sec: delaySec } : ev
      )
    );

    const nextAttempt = attemptNumber + 1;
    const nextSeed = `SEED_${String.fromCharCode(64 + ((nextAttempt - 1) % 26) + 1)}`;
    const seenIds = questions.map((q) => q.id);

    setAttemptNumber(nextAttempt);
    setActiveSeedLabel(nextSeed);
    setActiveModal(null);
    await loadQuestionBank(nextAttempt, seenIds, true);
    telemetry.resetForQuestion();
  }, [attemptNumber, loadQuestionBank, questions, telemetry]);

  const restartAssessment = useCallback(async () => {
    if (mode === "integrated" && onExitToIntake) {
      onExitToIntake();
      return;
    }
    setAttemptNumber(1);
    setActiveSeedLabel("SEED_A");
    setResetEvents([]);
    setViolations([]);
    setPreResetResponses([]);
    setTranscriptHistory([]);
    setLastResetSummary(null);
    setQ20GateDecisionLatencySec(null);
    setOptedIntoOptionalPool(false);
    setAbandonmentReasonSelected("none");
    setAuditProfile(null);
    pendingAuditProfileRef.current = null;
    setActiveModal(null);
    await loadQuestionBank(1, [], false);
    telemetry.resetForQuestion();
  }, [loadQuestionBank, mode, onExitToIntake, telemetry]);

  const compileClinePayload = useCallback((): ClineLivePayload => {
    const currentAttemptEntries = transcriptHistory.filter((r) => r.attempt === attemptNumber);
    const mandatoryRes = currentAttemptEntries.filter((r) => r.tier === "mandatory");
    const optionalRes = currentAttemptEntries.filter((r) => r.tier === "optional");

    const avgWords = (arr: RecordedClineTranscriptEntry[]) =>
      arr.length
        ? Number(
            (
              arr.reduce((sum, r) => sum + r.deterministic_checks.word_count, 0) / arr.length
            ).toFixed(1)
          )
        : 0;

    const passRate = (arr: RecordedClineTranscriptEntry[]) =>
      arr.length
        ? Number(
            (
              arr.filter((r) => r.deterministic_checks.constraint_passed).length / arr.length
            ).toFixed(2)
          )
        : 0;

    const liveSnap = telemetry.getLiveTelemetrySnapshot();

    return {
      candidate_id: candidateId,
      schema_version: "cline_psych_profiler_v3.2",
      session_state: {
        session_id: sessionId,
        current_attempt: attemptNumber,
        active_isomorphic_seed: activeSeedLabel,
        current_question_index: currentIndex + 1,
        in_optional_phase: inOptionalPhase,
      },
      friction_telemetry: {
        total_focus_resets: resetEvents.length,
        reset_events: resetEvents,
        paste_attempts_blocked_current_q: liveSnap.pasteAttemptsBlocked,
      },
      discretionary_effort: {
        q20_gate_decision_latency_sec: q20GateDecisionLatencySec,
        opted_into_optional_pool: optedIntoOptionalPool,
        optional_questions_completed: optionalRes.length,
        quality_retention_delta: {
          avg_words_mandatory: avgWords(mandatoryRes),
          avg_words_optional: avgWords(optionalRes),
          constraint_pass_rate_mandatory: passRate(mandatoryRes),
          constraint_pass_rate_optional: passRate(optionalRes),
        },
      },
      transcript_and_keystroke_telemetry: transcriptHistory,
    };
  }, [
    activeSeedLabel,
    attemptNumber,
    candidateId,
    currentIndex,
    inOptionalPhase,
    optedIntoOptionalPool,
    q20GateDecisionLatencySec,
    resetEvents,
    sessionId,
    telemetry,
    transcriptHistory,
  ]);

  const optionalAnsweredCount = useMemo(
    () =>
      transcriptHistory.filter((r) => r.tier === "optional" && r.attempt === attemptNumber)
        .length,
    [attemptNumber, transcriptHistory]
  );

  const onViewAuditProfile = useCallback(() => {
    const profile = pendingAuditProfileRef.current || auditProfile;
    if (profile && onAuditCompleted) {
      onAuditCompleted(profile);
    }
  }, [auditProfile, onAuditCompleted]);

  const value: AssessmentContextValue = {
    mode,
    applicant,
    candidateId,
    sessionId,
    attemptNumber,
    activeSeedLabel,
    isLoadingQuestions,
    questions,
    optionalPool,
    mandatoryCount,
    currentIndex,
    activeQuestion,
    inOptionalPhase,
    responseText,
    setResponseText,
    wordCount,
    sentenceCount,
    constraintBanner,
    liveConstraintFeedback,
    elapsedPromptSec: telemetry.elapsedPromptSec,
    graceWarningVisible: telemetry.graceWarningVisible,
    pasteBlockedMessage: telemetry.pasteBlockedMessage,
    activeModal,
    isInspectorOpen,
    openInspector: () => setIsInspectorOpen(true),
    closeInspector: () => setIsInspectorOpen(false),
    totalFocusResets: resetEvents.length,
    resetEvents,
    lastResetSummary,
    q20GateDecisionLatencySec,
    gateLiveSeconds,
    abandonmentReasonSelected,
    setAbandonmentReasonSelected,
    exitReason,
    optionalAnsweredCount,
    totalOptionalPoolCount: optionalPool.length,
    isSubmittingAudit,
    auditProfile,
    auditError,
    submitCurrentResponse,
    finishEarly,
    decideQ20Gate,
    simulateTabBlurReset,
    acknowledgeFocusReset,
    restartAssessment,
    compileClinePayload,
    onViewAuditProfile,
    telemetryHandlers: telemetry,
  };

  return (
    <AssessmentContext.Provider value={value}>{children}</AssessmentContext.Provider>
  );
}
