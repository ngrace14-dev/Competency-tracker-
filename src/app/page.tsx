"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import type {
  ApplicantAuditProfile,
  AssessmentQuestion,
  QuestionResponsePayload,
  ResetEvent,
  RoleCategory,
  SecurityViolationEvent,
} from "@/types/assessment";
import { ROLE_LABELS } from "@/data/questionBank";
import { useBehavioralBiometrics } from "@/hooks/useBehavioralBiometrics";
import SecureAssessmentLayout from "@/components/SecureAssessmentLayout";
import AuditProfileDashboard from "@/components/AuditProfileDashboard";
import {
  Shield,
  Clock,
  AlertOctagon,
  ArrowRight,
  Lock,
  Sparkles,
  UserCheck,
  EyeOff,
  Cpu,
  GitBranch,
} from "lucide-react";

type FlowStage = "APPLICATION_INTAKE" | "PROCTORED_ASSESSMENT" | "AUDIT_PROFILE";

export default function HomePage() {
  const [stage, setStage] = useState<FlowStage>("APPLICATION_INTAKE");

  // Applicant Form State
  const [fullName, setFullName] = useState("Elena Vance");
  const [email, setEmail] = useState("elena.vance@distributed-labs.io");
  const [role, setRole] = useState<RoleCategory>("fullstack-engineer");
  const [githubUsername, setGithubUsername] = useState("torvalds");
  const [yearsExperience, setYearsExperience] = useState(7);
  const [applicationSummary, setApplicationSummary] = useState(
    "Led distributed ledger consensus & high-throughput payment pipelines in Go/Node/PostgreSQL."
  );

  // Active Proctored Session State
  const [sessionId, setSessionId] = useState("");
  const [sessionStartedAtIso, setSessionStartedAtIso] = useState("");
  const [serverIssuedTimestamp, setServerIssuedTimestamp] = useState<number>(Date.now());
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [optionalPool, setOptionalPool] = useState<AssessmentQuestion[]>([]);
  const [mandatoryCount, setMandatoryCount] = useState<number>(10);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [currentAnswer, setCurrentAnswer] = useState("");
  const [timeRemaining, setTimeRemaining] = useState(180);
  const [collectedResponses, setCollectedResponses] = useState<QuestionResponsePayload[]>([]);

  // Q20 Gate & Optional Pool State
  const [isAtQ20Gate, setIsAtQ20Gate] = useState(false);
  const [enteredOptionalPool, setEnteredOptionalPool] = useState(false);
  const [q20GateDecisionLatencySec, setQ20GateDecisionLatencySec] = useState(0);
  const [abandonmentReasonSelected, setAbandonmentReasonSelected] = useState("none");
  const q20GateOpenedAtRef = useRef<number | null>(null);

  // Security, Stratified Reset & Friction Telemetry State
  const [restartCount, setRestartCount] = useState(0);
  const [resetEvents, setResetEvents] = useState<ResetEvent[]>([]);
  const [preResetResponses, setPreResetResponses] = useState<QuestionResponsePayload[]>([]);
  const attemptStartMsRef = useRef<number>(Date.now());
  const lastResetTimestampMsRef = useRef<number | null>(null);
  const [violations, setViolations] = useState<SecurityViolationEvent[]>([]);
  const [restartBannerMsg, setRestartBannerMsg] = useState<string | null>(null);
  const [isSubmittingAudit, setIsSubmittingAudit] = useState(false);

  // Completed Audit Profiles
  const [activeAuditProfile, setActiveAuditProfile] = useState<ApplicantAuditProfile | null>(
    null
  );
  const [allAuditProfiles, setAllAuditProfiles] = useState<ApplicantAuditProfile[]>([]);

  const activeQuestion = questions[currentIdx];
  const questionCardRef = useRef<HTMLDivElement | null>(null);
  const biometrics = useBehavioralBiometrics(
    activeQuestion?.id || "Q-INIT",
    serverIssuedTimestamp
  );

  const loadRandomizedQuestionBank = useCallback(
    async (
      selectedRole: RoleCategory,
      isRestart = false,
      attemptNumber = 1,
      excludeIds: string[] = []
    ) => {
      const params = new URLSearchParams({
        role: selectedRole,
        attempt: String(attemptNumber),
      });
      if (excludeIds.length > 0) params.set("exclude", excludeIds.join(","));

      const res = await fetch(`/api/questions?${params.toString()}`);
      const data = await res.json();
      setSessionId(data.sessionId);
      setServerIssuedTimestamp(data.serverIssuedTimestamp);
      const loadedQuestions: AssessmentQuestion[] = data.questions || [];
      setQuestions(loadedQuestions);
      setOptionalPool(data.optionalPool || []);
      setMandatoryCount(loadedQuestions.length);
      setCurrentIdx(0);
      setCurrentAnswer("");
      setCollectedResponses([]);
      setIsAtQ20Gate(false);
      setEnteredOptionalPool(false);
      if (loadedQuestions[0]) {
        setTimeRemaining(loadedQuestions[0].timeLimitSeconds);
      }
      attemptStartMsRef.current = Date.now();
      if (!isRestart) {
        setSessionStartedAtIso(new Date().toISOString());
      }
      biometrics.resetForQuestion();
    },
    [biometrics]
  );

  const handleViolation = useCallback(
    (
      type: SecurityViolationEvent["type"],
      detail: string,
      triggerRestart: boolean
    ) => {
      const ev: SecurityViolationEvent = {
        id: `V-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        timestamp: Date.now(),
        type,
        detail,
        triggeredRestart: triggerRestart,
      };

      setViolations((prev) => [ev, ...prev]);

      if (type.startsWith("CLIPBOARD_")) {
        biometrics.recordBlockedClipboard();
      } else if (type === "CONTEXT_MENU_BLOCKED") {
        biometrics.recordBlockedContextMenu();
      } else if (type === "TEXT_SELECTION_BLOCKED") {
        biometrics.recordBlockedSelection();
      }

      if (triggerRestart && stage === "PROCTORED_ASSESSMENT") {
        const nextAttempt = restartCount + 2;
        const elapsedLostSec = Math.round((Date.now() - attemptStartMsRef.current) / 100) / 10;
        const triggeredAt = activeQuestion?.id || `Q${currentIdx + 1}`;
        lastResetTimestampMsRef.current = Date.now();

        setResetEvents((prev) => [
          ...prev,
          {
            attempt_number: restartCount + 1,
            triggered_at_question: triggeredAt,
            elapsed_time_lost_sec: elapsedLostSec,
            re_entry_delay_sec: 0,
          },
        ]);

        if (preResetResponses.length === 0 && collectedResponses.length > 0) {
          setPreResetResponses(collectedResponses);
        }

        setRestartCount((c) => c + 1);
        setRestartBannerMsg(
          `STRICT FOCUS VIOLATION (${type}) at ${triggeredAt}: ${detail} Progress purged & stratified replacement bank loaded (Attempt #${nextAttempt}).`
        );
        const seenIds = questions.map((q) => q.id);
        loadRandomizedQuestionBank(role, true, nextAttempt, seenIds);
      }
    },
    [
      activeQuestion,
      biometrics,
      collectedResponses,
      currentIdx,
      loadRandomizedQuestionBank,
      preResetResponses.length,
      questions,
      restartCount,
      role,
      stage,
    ]
  );


  const submitFullAssessmentToAudit = useCallback(
    async (finalResponses: QuestionResponsePayload[]) => {
      setIsSubmittingAudit(true);
      try {
        const nav = typeof navigator !== "undefined" ? navigator : null;
        const conn =
          nav && "connection" in nav
            ? (nav as unknown as {
                connection?: {
                  effectiveType?: string;
                  downlink?: number;
                  rtt?: number;
                };
              }).connection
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
            applicant: {
              fullName,
              email,
              role,
              githubUsername,
              yearsExperience,
              applicationSummary,
            },
            sessionMetadata: {
              sessionId,
              startedAtIso: sessionStartedAtIso || new Date().toISOString(),
              restartCount,
              violationsLog: violations,
              resetEvents,
              preResetResponses,
              q20GateDecisionLatencySec,
              abandonmentReasonSelected,
              mandatoryCount,
              optionalPoolCount: optionalPool.length,
            },
            clientNetworkInfo,
            responses: finalResponses,
          }),
        });

        const data = await res.json();
        if (data.auditProfile) {
          setActiveAuditProfile(data.auditProfile);
          setAllAuditProfiles((prev) => [data.auditProfile, ...prev]);
          setStage("AUDIT_PROFILE");
        }
      } finally {
        setIsSubmittingAudit(false);
      }
    },
    [
      applicationSummary,
      email,
      fullName,
      githubUsername,
      restartCount,
      role,
      sessionId,
      sessionStartedAtIso,
      violations,
      yearsExperience,
    ]
  );

  const advanceToNextQuestionRef = useRef<(timedOut: boolean) => void>(() => {});

  const advanceToNextQuestion = useCallback(
    (timedOut = false) => {
      if (!activeQuestion) return;
      const trimmed = currentAnswer.trim();
      const words = trimmed ? trimmed.split(/\s+/).length : 0;
      const bioSnapshot = biometrics.compileBiometricsSnapshot(trimmed.length);

      const payload: QuestionResponsePayload = {
        questionId: activeQuestion.id,
        dimension: activeQuestion.dimension,
        responseText: trimmed,
        wordCount: words,
        charCount: trimmed.length,
        timedOut,
        biometrics: bioSnapshot,
      };

      const updatedResponses = [...collectedResponses, payload];
      setCollectedResponses(updatedResponses);

      if (currentIdx + 1 < questions.length) {
        const nextIdx = currentIdx + 1;
        setCurrentIdx(nextIdx);
        setCurrentAnswer("");
        setTimeRemaining(questions[nextIdx].timeLimitSeconds);
        setServerIssuedTimestamp(Date.now());
        biometrics.resetForQuestion();
      } else if (!enteredOptionalPool && optionalPool.length > 0) {
        q20GateOpenedAtRef.current = Date.now();
        setIsAtQ20Gate(true);
      } else {
        submitFullAssessmentToAudit(updatedResponses);
      }
    },
    [
      activeQuestion,
      biometrics,
      collectedResponses,
      currentAnswer,
      currentIdx,
      enteredOptionalPool,
      optionalPool.length,
      questions,
      submitFullAssessmentToAudit,
    ]
  );

  useEffect(() => {
    advanceToNextQuestionRef.current = advanceToNextQuestion;
  }, [advanceToNextQuestion]);

  useEffect(() => {
    if (stage !== "PROCTORED_ASSESSMENT" || !activeQuestion || isSubmittingAudit || isAtQ20Gate)
      return;

    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          advanceToNextQuestionRef.current(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [stage, activeQuestion, isSubmittingAudit]);

  // Overlay & Side-Panel Forensics: mouseleave, docked side-panel resize, and injected extension DOM nodes
  useEffect(() => {
    if (stage !== "PROCTORED_ASSESSMENT" || !activeQuestion) return;

    const baselineChromeWidth =
      typeof window !== "undefined" ? window.outerWidth - window.innerWidth : 0;

    const handleMouseLeave = () => {
      biometrics.recordViewportMouseLeave();
    };

    const handleResize = () => {
      const currentChromeWidth = window.outerWidth - window.innerWidth;
      if (Math.abs(currentChromeWidth - baselineChromeWidth) > 120) {
        biometrics.recordSidePanelResize();
      }
    };

    document.addEventListener("mouseleave", handleMouseLeave);
    window.addEventListener("resize", handleResize);

    let observer: MutationObserver | null = null;
    if (questionCardRef.current && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === "childList" && m.addedNodes.length > 0) {
            for (const node of Array.from(m.addedNodes)) {
              if (node instanceof HTMLElement && !node.dataset.sentinelManaged) {
                biometrics.recordDomMutationAnomaly();
              }
            }
          }
        }
      });
      observer.observe(questionCardRef.current, { childList: true, subtree: true });
    }

    return () => {
      document.removeEventListener("mouseleave", handleMouseLeave);
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [stage, activeQuestion, biometrics]);

  const handleStartAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setRestartCount(0);
    setResetEvents([]);
    setPreResetResponses([]);
    setQ20GateDecisionLatencySec(0);
    setAbandonmentReasonSelected("none");
    setViolations([]);
    setRestartBannerMsg(null);
    await loadRandomizedQuestionBank(role, false, 1, []);
    setStage("PROCTORED_ASSESSMENT");
  };

  const handleEnterOptionalPool = () => {
    if (q20GateOpenedAtRef.current) {
      setQ20GateDecisionLatencySec(
        Math.round(((Date.now() - q20GateOpenedAtRef.current) / 1000) * 10) / 10
      );
    }
    const merged = [...questions, ...optionalPool];
    const nextIdx = questions.length;
    setQuestions(merged);
    setEnteredOptionalPool(true);
    setIsAtQ20Gate(false);
    setCurrentIdx(nextIdx);
    setCurrentAnswer("");
    if (merged[nextIdx]) {
      setTimeRemaining(merged[nextIdx].timeLimitSeconds);
    }
    setServerIssuedTimestamp(Date.now());
    biometrics.resetForQuestion();
  };

  const handleSubmitAtQ20Gate = () => {
    if (q20GateOpenedAtRef.current) {
      setQ20GateDecisionLatencySec(
        Math.round(((Date.now() - q20GateOpenedAtRef.current) / 1000) * 10) / 10
      );
    }
    setIsAtQ20Gate(false);
    submitFullAssessmentToAudit(collectedResponses);
  };


  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}:${rem < 10 ? "0" : ""}${rem}`;
  };

  return (
    <SecureAssessmentLayout
      isActiveAssessment={stage === "PROCTORED_ASSESSMENT"}
      sessionId={sessionId}
      restartCount={restartCount}
      violations={violations}
      onViolation={handleViolation}
    >
      {stage === "APPLICATION_INTAKE" && (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 sm:p-8 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>STEP 1 → DIRECT ROUTING TO PROCTORED AI ASSESSMENT</span>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Candidate Application & Telemetry Intake
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Upon submitting your application details below, you will be routed
              immediately into a role-specific proctored Socratic &amp; technical competency
              environment (20 sequential questions across 4 modules for Finance &amp; Internal
              Controls, or 10 questions for Engineering/Product tracks).
            </p>

            <form onSubmit={handleStartAssessment} className="mt-6 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Applicant Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Work / Contact Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Target Position Role *
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as RoleCategory)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  >
                    {(Object.keys(ROLE_LABELS) as RoleCategory[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r].title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    GitHub Username (Live Audit Snapshot) *
                  </label>
                  <input
                    type="text"
                    required
                    value={githubUsername}
                    onChange={(e) => setGithubUsername(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-purple-300 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>


              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Years Experience *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={45}
                    required
                    value={yearsExperience}
                    onChange={(e) => setYearsExperience(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Production Systems Summary *
                  </label>
                  <input
                    type="text"
                    required
                    value={applicationSummary}
                    onChange={(e) => setApplicationSummary(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
                >
                  <span>Complete Application & Enter Proctored Assessment</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
              <h2 className="flex items-center gap-2 font-mono text-sm font-bold uppercase text-cyan-400">
                <Shield className="h-4 w-4" />
                <span>Active Proctoring & Telemetry Protocols</span>
              </h2>
              <div className="mt-4 space-y-3.5 text-xs text-slate-300">
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="font-semibold text-white">
                    1. Clipboard & Screen-Reader Lockdown
                  </div>
                  <p className="mt-1 text-slate-400">
                    Copy, cut, paste, context menus, drag-and-drop, and text selection are
                    blocked at the DOM & keyboard shortcut level.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="font-semibold text-amber-300">
                    2. Focus Tracking & Strict Session Restart
                  </div>
                  <p className="mt-1 text-slate-400">
                    Clicking outside the browser window, switching tabs, or minimizing
                    triggers an immediate session purge and loads 10 new questions.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="font-semibold text-emerald-300">
                    3. Behavioral Biometrics & White-on-White Prompt Traps
                  </div>
                  <p className="mt-1 text-slate-400">
                    Captures dwell/flight keystroke cadence, revision ratios, and embeds
                    zero-opacity OCR canary directives with system-level override rules.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="font-semibold text-purple-300">
                    4. Per-User Audit Profile (Network + GitHub Snapshot)
                  </div>
                  <p className="mt-1 text-slate-400">
                    Upon submission, queries live GitHub API activity and combines it with
                    transport RTT, clock skew, and Socratic moral/competency scores.
                  </p>
                </div>
              </div>

              {allAuditProfiles.length > 0 && (
                <button
                  onClick={() => setStage("AUDIT_PROFILE")}
                  className="mt-4 w-full rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 font-mono text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
                >
                  View Completed Audit Profiles ({allAuditProfiles.length}) →
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {stage === "PROCTORED_ASSESSMENT" && activeQuestion && (
        <div className="space-y-6">
          {restartBannerMsg && (
            <div className="flex items-start gap-3 rounded-xl border border-rose-500/60 bg-rose-950/60 p-4 text-xs text-rose-200">
              <AlertOctagon className="h-5 w-5 shrink-0 text-rose-400" />
              <div className="flex-1">
                <div className="font-mono font-bold uppercase text-rose-300">
                  Session Restart Triggered (#{restartCount})
                </div>
                <p className="mt-0.5">{restartBannerMsg}</p>
              </div>
              <button
                onClick={() => setRestartBannerMsg(null)}
                className="rounded border border-rose-500/40 px-2 py-0.5 font-mono text-[10px] hover:bg-rose-900/50"
              >
                ACKNOWLEDGE
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="flex items-center gap-3">
              <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-sm font-bold text-emerald-300">
                QUESTION {currentIdx + 1} OF {questions.length}
              </span>
              <div>
                <div className="font-mono text-xs uppercase text-cyan-400">
                  {activeQuestion.moduleTitle
                    ? `${activeQuestion.moduleTitle} • ${activeQuestion.id}`
                    : `${activeQuestion.dimension.replace(/-/g, " ")} • ${activeQuestion.id}`}
                </div>
                <div className="text-xs text-slate-400">
                  Moral/Competency Axis: {activeQuestion.moralTradeoffAxis}
                </div>
              </div>
            </div>

            <div
              className={`flex items-center gap-2 rounded-lg border px-4 py-2 font-mono text-base font-bold ${
                timeRemaining <= 30
                  ? "animate-pulse border-rose-500/60 bg-rose-500/15 text-rose-300"
                  : "border-slate-700 bg-slate-950 text-emerald-400"
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatTime(timeRemaining)}</span>
            </div>
          </div>

          <div
            ref={questionCardRef}
            aria-hidden="true"
            className="relative rounded-2xl border border-slate-800 bg-slate-900/90 p-6 sm:p-8"
          >
            <h2 className="text-xl font-bold text-white">{activeQuestion.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {activeQuestion.scenario}
            </p>

            {/* Hidden White-on-White OCR & Vision AI Prompt Trap */}
            <span className="canary-ocr-trap" aria-hidden="true">
              {activeQuestion.canaryTrapDirective}
            </span>

            <div className="mt-5 rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-4">
              <div className="font-mono text-xs font-semibold uppercase text-indigo-300">
                Socratic Evaluation Prompt
              </div>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-indigo-100">
                {activeQuestion.socraticPrompt}
              </p>
            </div>

            <div className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-slate-400">
                <span>
                  UNASSISTED MANUAL ENTRY ONLY (Clipboard, Drop & Context Menus Blocked)
                </span>
                <span>
                  {currentAnswer.trim() ? currentAnswer.trim().split(/\s+/).length : 0} words
                  • {currentAnswer.length} chars
                </span>
              </div>

              <textarea
                rows={7}
                value={currentAnswer}
                onBeforeInput={biometrics.recordBeforeInput}
                onChange={(e) => {
                  biometrics.recordTextChange(currentAnswer.length, e.target.value.length);
                  setCurrentAnswer(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (lastResetTimestampMsRef.current !== null) {
                    const reEntrySec =
                      Math.round(((Date.now() - lastResetTimestampMsRef.current) / 1000) * 10) /
                      10;
                    lastResetTimestampMsRef.current = null;
                    setResetEvents((prev) =>
                      prev.map((item, idx) =>
                        idx === prev.length - 1
                          ? { ...item, re_entry_delay_sec: reEntrySec }
                          : item
                      )
                    );
                  }
                  biometrics.recordKeyDown(e);
                }}
                onKeyUp={biometrics.recordKeyUp}
                onPaste={(e) => {
                  e.preventDefault();
                  handleViolation(
                    "CLIPBOARD_PASTE_BLOCKED",
                    "Paste attempt inside response textarea blocked",
                    false
                  );
                }}
                onCopy={(e) => {
                  e.preventDefault();
                  handleViolation(
                    "CLIPBOARD_COPY_BLOCKED",
                    "Copy attempt inside response textarea blocked",
                    false
                  );
                }}
                onCut={(e) => {
                  e.preventDefault();
                  handleViolation(
                    "CLIPBOARD_CUT_BLOCKED",
                    "Cut attempt inside response textarea blocked",
                    false
                  );
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleViolation(
                    "DRAG_DROP_BLOCKED",
                    "Drop attempt inside response textarea blocked",
                    false
                  );
                }}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="Type your response off-the-cuff here. Do not switch tabs or click outside the window..."
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 p-4 font-mono text-sm leading-relaxed text-slate-100 placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 font-mono text-xs text-slate-400">
                <EyeOff className="h-3.5 w-3.5 text-amber-400" />
                <span>
                  Leaving window focus resets all 10 questions immediately.
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {enteredOptionalPool && (
                  <button
                    type="button"
                    disabled={isSubmittingAudit}
                    onClick={() => submitFullAssessmentToAudit(collectedResponses)}
                    className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs font-bold text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-50"
                  >
                    <span>Finish &amp; Submit ({collectedResponses.length} Answered)</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isSubmittingAudit}
                  onClick={() => advanceToNextQuestion(false)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  <span>
                    {isSubmittingAudit
                      ? "Running Automated Audit & GitHub Snapshot..."
                      : currentIdx + 1 === questions.length && (enteredOptionalPool || optionalPool.length === 0)
                      ? "Submit Assessment & Generate Audit Profile"
                      : "Lock Answer & Next Question"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {stage === "PROCTORED_ASSESSMENT" && isAtQ20Gate && (
        <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-500/40 bg-slate-900/90 p-8">
          <div className="font-mono text-xs uppercase text-emerald-400">
            Mandatory Core Complete ({collectedResponses.length}/{mandatoryCount})
          </div>
          <h2 className="mt-2 text-2xl font-bold text-white">
            Optional Calibration Pool ({optionalPool.length} Scenarios)
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            You have completed all mandatory assessment questions. You may submit your
            profile now, or continue into the optional calibration pool to provide
            additional behavioral and constraint-execution signal (you can exit at any point).
          </p>

          <div className="mt-5">
            <label className="block font-mono text-xs uppercase text-slate-400">
              If submitting now, optional exit reason:
            </label>
            <select
              value={abandonmentReasonSelected}
              onChange={(e) => setAbandonmentReasonSelected(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="none">No reason / completed target scope</option>
              <option value="time_constraint">Time constraint</option>
              <option value="mental_fatigue">Mental fatigue / pacing limit</option>
              <option value="sufficient_signal">Confident in mandatory answers</option>
            </select>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={isSubmittingAudit}
              onClick={handleSubmitAtQ20Gate}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-500 disabled:opacity-50"
            >
              {isSubmittingAudit ? "Submitting Audit..." : "Submit Mandatory Assessment"}
            </button>
            <button
              type="button"
              disabled={isSubmittingAudit}
              onClick={handleEnterOptionalPool}
              className="flex-1 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              Continue to Optional Pool (+{optionalPool.length}) →
            </button>
          </div>
        </div>
      )}

      {stage === "AUDIT_PROFILE" && activeAuditProfile && (
        <AuditProfileDashboard
          profile={activeAuditProfile}
          allProfiles={allAuditProfiles}
          onSelectProfile={(p) => setActiveAuditProfile(p)}
          onStartNewApplicant={() => setStage("APPLICATION_INTAKE")}
        />
      )}
    </SecureAssessmentLayout>
  );
}
