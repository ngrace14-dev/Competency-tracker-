"use client";

import React, { useState } from "react";
import { ApplicantAuditProfile } from "@/types/assessment";
import { ROLE_LABELS } from "@/data/questionBank";
import { downloadAuditProfileJson } from "@/lib/clientAssessmentEngine";
import {
  ShieldCheck,
  ShieldAlert,
  GitBranch,
  Network,
  Activity,
  Terminal,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCcw,
  Brain,
  Code2,
  Download,
} from "lucide-react";

interface AuditProfileDashboardProps {
  profile: ApplicantAuditProfile;
  allProfiles: ApplicantAuditProfile[];
  onSelectProfile: (profile: ApplicantAuditProfile) => void;
  onStartNewApplicant: () => void;
}

export default function AuditProfileDashboard({
  profile,
  allProfiles,
  onSelectProfile,
  onStartNewApplicant,
}: AuditProfileDashboardProps) {
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState<number>(0);
  const [showPayloadJson, setShowPayloadJson] = useState<boolean>(false);

  const badgeStyle =
    profile.recommendation === "ADVANCE_TO_FINAL_STAGE"
      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
      : profile.recommendation === "MANUAL_SENIOR_REVIEW"
      ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
      : "border-rose-500/40 bg-rose-500/15 text-rose-300";

  const activeEval = profile.questionEvaluations[selectedQuestionIdx];
  const activeRaw = profile.rawResponses[selectedQuestionIdx];

  return (
    <div className="space-y-8">
      {/* Top Action & Multi-Profile Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs uppercase text-slate-400">
            Per-User Audit Profiles ({allProfiles.length}):
          </span>
          {allProfiles.map((p) => (
            <button
              key={p.auditId}
              onClick={() => {
                onSelectProfile(p);
                setSelectedQuestionIdx(0);
              }}
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                p.auditId === profile.auditId
                  ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-300"
                  : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
              }`}
            >
              {p.applicant.fullName} ({p.overallScores.compositeDecisionScore}/100)
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadAuditProfileJson(profile)}
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-4 py-2 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/20"
          >
            <Download className="h-3.5 w-3.5" />
            Download Profile JSON
          </button>
          <button
            onClick={onStartNewApplicant}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Applicant Assessment
          </button>
        </div>
      </div>

      {/* Applicant Audit Summary Header */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-6 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 font-mono text-xs text-cyan-400">
                <span>AUDIT ID: {profile.auditId}</span>
                <span>•</span>
                <span>SESSION: {profile.sessionMetadata.sessionId}</span>
              </div>
              <h1 className="mt-1 text-2xl font-bold text-white">
                {profile.applicant.fullName}
              </h1>
              <p className="text-sm text-slate-400">
                {ROLE_LABELS[profile.applicant.role]?.title} •{" "}
                {profile.applicant.yearsExperience} yrs exp • {profile.applicant.email}
              </p>
            </div>

            <div className={`rounded-lg border px-3.5 py-2 font-mono text-xs font-bold ${badgeStyle}`}>
              {profile.recommendation.replace(/_/g, " ")}
            </div>
          </div>

          {/* 6 Core Composite Gauges */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              {
                label: "Composite Decision",
                val: profile.overallScores.compositeDecisionScore,
                accent: "text-white",
              },
              {
                label: "Authenticity Index",
                val: profile.overallScores.authenticityIndex,
                accent: "text-emerald-400",
              },
              {
                label: "Technical Competency",
                val: profile.overallScores.technicalCompetencyIndex,
                accent: "text-cyan-400",
              },
              {
                label: "Moral & Socratic Depth",
                val: profile.overallScores.moralReasoningIndex,
                accent: "text-indigo-400",
              },
              {
                label: "Biometric Confidence",
                val: profile.overallScores.biometricHumanConfidence,
                accent: "text-amber-400",
              },
              {
                label: "GitHub Corroboration",
                val: profile.overallScores.githubCorroborationScore,
                accent: "text-purple-400",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-slate-800/90 bg-slate-950/80 p-3.5"
              >
                <div className="text-xs text-slate-400">{item.label}</div>
                <div className={`mt-1 font-mono text-2xl font-bold ${item.accent}`}>
                  {item.val}
                  <span className="text-xs font-normal text-slate-500">/100</span>
                </div>
              </div>
            ))}
          </div>
        </div>


        {/* System-Level Override & Security Telemetry Card */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>System Override & Anti-Cheat Audit</span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-slate-400">
            {profile.systemOverrideApplied.policyDirective}
          </p>

          <div className="mt-4 space-y-2.5 font-mono text-xs">
            <div className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-3 py-2">
              <span className="text-slate-400">White-on-White Canary Traps:</span>
              <span
                className={
                  profile.systemOverrideApplied.canaryTrapsTriggered > 0
                    ? "font-bold text-rose-400"
                    : "text-emerald-400"
                }
              >
                {profile.systemOverrideApplied.canaryTrapsTriggered} Triggered
              </span>
            </div>

            <div className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-3 py-2">
              <span className="text-slate-400">Prompt Override Attempts:</span>
              <span
                className={
                  profile.systemOverrideApplied.injectionAttemptsNeutralized > 0
                    ? "font-bold text-rose-400"
                    : "text-emerald-400"
                }
              >
                {profile.systemOverrideApplied.injectionAttemptsNeutralized} Neutralized
              </span>
            </div>

            <div className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-3 py-2">
              <span className="text-slate-400">Focus Loss Session Restarts:</span>
              <span
                className={
                  profile.sessionMetadata.restartCount > 0
                    ? "font-bold text-amber-400"
                    : "text-emerald-400"
                }
              >
                {profile.sessionMetadata.restartCount}
              </span>
            </div>

            <div className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-3 py-2">
              <span className="text-slate-400">DOM/Clipboard Intercepts:</span>
              <span className="text-slate-200">
                {profile.sessionMetadata.totalViolationsCount} Events
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Submission-Time Network Snapshot & Live GitHub Activity Snapshot */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Network className="h-4 w-4 text-cyan-400" />
              <span>Submission-Time Network & Transport Snapshot</span>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              {profile.networkSnapshot.capturedAtIso}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="rounded border border-slate-800 bg-slate-950 p-2.5">
              <div className="text-slate-500">Client IP / Edge Forward</div>
              <div className="mt-0.5 truncate text-slate-200">
                {profile.networkSnapshot.clientIpHeader}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-2.5">
              <div className="text-slate-500">Transport Profile</div>
              <div className="mt-0.5 text-slate-200">
                {profile.networkSnapshot.connectionEffectiveType.toUpperCase()} •{" "}
                {profile.networkSnapshot.connectionDownlinkMbps ?? "n/a"} Mbps • RTT{" "}
                {profile.networkSnapshot.connectionRttMs ?? "n/a"}ms
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-2.5">
              <div className="text-slate-500">Payload Timing & Clock Skew</div>
              <div className="mt-0.5 text-slate-200">
                Mean Elapsed:{" "}
                {Math.round(profile.networkSnapshot.meanServerRoundTripLatencyMs / 1000)}s •
                Skew: {profile.networkSnapshot.clockSkewMs}ms
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-2.5">
              <div className="text-slate-500">Automation / WebDriver Probe</div>
              <div
                className={`mt-0.5 font-bold ${
                  profile.networkSnapshot.webdriverDetected
                    ? "text-rose-400"
                    : "text-emerald-400"
                }`}
              >
                {profile.networkSnapshot.webdriverDetected
                  ? "HEADLESS WEBDRIVER DETECTED"
                  : `CLEAN (${profile.networkSnapshot.hardwareConcurrency} cores)`}
              </div>
            </div>
          </div>
          <div className="mt-3 rounded border border-slate-800 bg-slate-950 p-2.5 font-mono text-[11px] text-slate-400">
            UA: {profile.networkSnapshot.userAgent} ({profile.networkSnapshot.timezone} •{" "}
            {profile.networkSnapshot.screenResolution})
          </div>
        </div>


        {/* GitHub Activity Snapshot */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <GitBranch className="h-4 w-4 text-purple-400" />
              <span>Submission-Time GitHub Activity Snapshot</span>
            </div>
            <span className="rounded border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 font-mono text-[11px] text-purple-300">
              @{profile.githubSnapshot.username} • {profile.githubSnapshot.verificationStatus}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 font-mono text-xs">
            <div className="rounded border border-slate-800 bg-slate-950 p-2.5">
              <div className="text-slate-500">Account Age</div>
              <div className="mt-0.5 text-slate-200">
                {profile.githubSnapshot.accountAgeDays !== null
                  ? `${profile.githubSnapshot.accountAgeDays} days`
                  : "Unverified"}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-2.5">
              <div className="text-slate-500">Public Repos / Followers</div>
              <div className="mt-0.5 text-slate-200">
                {profile.githubSnapshot.publicRepos} repos •{" "}
                {profile.githubSnapshot.followers} followers
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-2.5">
              <div className="text-slate-500">30-Day Public Pushes</div>
              <div className="mt-0.5 text-slate-200">
                {profile.githubSnapshot.recentPushEvents30d} pushes (
                {profile.githubSnapshot.recentCommitCount30d} commits)
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="text-slate-500">Top Languages:</span>
            {profile.githubSnapshot.topLanguages.length > 0 ? (
              profile.githubSnapshot.topLanguages.map((lang) => (
                <span
                  key={lang}
                  className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-200"
                >
                  {lang}
                </span>
              ))
            ) : (
              <span className="text-slate-500">None detected</span>
            )}
          </div>

          {profile.githubSnapshot.recentRepositories.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[11px]">
              {profile.githubSnapshot.recentRepositories.slice(0, 4).map((repo) => (
                <div
                  key={repo.name}
                  className="truncate rounded border border-slate-800/80 bg-slate-950 px-2.5 py-1.5 text-slate-300"
                >
                  <span className="font-semibold text-purple-300">{repo.name}</span>{" "}
                  <span className="text-slate-500">({repo.language || "polyglot"})</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Deterministic Metrics + Separated Psychological Narrative Synthesis */}
      {profile.deterministicPayload && profile.psychologicalSynthesis && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Brain className="h-4 w-4 text-indigo-400" />
              <span>Deterministic Linguistic Telemetry &amp; Psychological Synthesis</span>
              <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-indigo-300">
                {profile.psychologicalSynthesis.mode}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowPayloadJson((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-300"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>{showPayloadJson ? "Hide LLM Input JSON" : "Inspect Pre-Computed LLM JSON"}</span>
            </button>
          </div>

          <div className="mt-4 grid gap-3 font-mono text-xs sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Flesch-Kincaid Grade</div>
              <div className="mt-1 text-lg font-bold text-cyan-300">
                {profile.deterministicPayload.competency_metrics.flesch_kincaid_grade}
              </div>
              <div className="text-[11px] text-slate-500">
                {profile.deterministicPayload.linguistic_metrics.word_count} words •{" "}
                {profile.deterministicPayload.linguistic_metrics.syllable_count} syllables
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Sentence Length σ</div>
              <div className="mt-1 text-lg font-bold text-emerald-300">
                {profile.deterministicPayload.competency_metrics.sentence_length_std_dev}
              </div>
              <div className="text-[11px] text-slate-500">
                μ={profile.deterministicPayload.linguistic_metrics.sentence_length_mean} w/sent
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Ownership / Pronouns</div>
              <div className="mt-1 text-lg font-bold text-indigo-300">
                {Math.round(profile.deterministicPayload.linguistic_metrics.pronoun_ratios.ownershipIndex * 100)}%
              </div>
              <div className="text-[11px] text-slate-500">
                1st:{" "}
                {profile.deterministicPayload.linguistic_metrics.pronoun_ratios.firstPersonSingularCount +
                  profile.deterministicPayload.linguistic_metrics.pronoun_ratios.firstPersonPluralCount}{" "}
                • 2nd: {profile.deterministicPayload.linguistic_metrics.pronoun_ratios.secondPersonCount} •
                3rd: {profile.deterministicPayload.linguistic_metrics.pronoun_ratios.thirdPersonCount}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Planning / Typing / Pauses</div>
              <div className="mt-1 text-sm font-bold text-amber-300">
                {profile.deterministicPayload.telemetry.reading_and_planning_latency_sec}s /{" "}
                {profile.deterministicPayload.telemetry.active_typing_duration_sec}s
              </div>
              <div className="text-[11px] text-slate-500">
                Pauses &gt;3s: {profile.deterministicPayload.telemetry.inter_paragraph_pauses_over_3s} •
                BS/Char: {profile.deterministicPayload.telemetry.backspace_to_char_ratio}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Hidden Constraints</div>
              <div className="mt-1 text-sm font-bold text-emerald-300">
                {profile.deterministicPayload.competency_metrics.hidden_constraints_met.length} Met
                {" / "}
                <span className="text-rose-300">
                  {profile.deterministicPayload.competency_metrics.hidden_constraints_missed.length} Missed
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Tab Blurs: {profile.deterministicPayload.telemetry.tab_blur_events}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-indigo-500/20 bg-slate-950/90 p-4">
            <div className="font-mono text-xs font-semibold uppercase text-indigo-300">
              Psychological &amp; Accountability Narrative ({profile.psychologicalSynthesis.model})
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              {profile.psychologicalSynthesis.narrative}
            </p>
            <p className="mt-2 font-mono text-xs text-slate-400">
              {profile.psychologicalSynthesis.accountabilityAndToneAssessment}
            </p>
          </div>

          {showPayloadJson && (
            <pre className="mt-4 max-h-96 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] text-cyan-200">
              {JSON.stringify(
                {
                  deterministicPayload: profile.deterministicPayload,
                  multiTurnPayload: profile.multiTurnPayload,
                },
                null,
                2
              )}
            </pre>
          )}
        </div>
      )}

      {profile.multiTurnPayload && profile.multiTurnSynthesis && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Activity className="h-4 w-4 text-amber-400" />
              <span>Multi-Turn Adversarial Shift &amp; Advanced Keystroke Telemetry</span>
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-amber-300">
                {profile.multiTurnPayload.target_role} • {profile.multiTurnPayload.cohort_baseline_version}
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 font-mono text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Burst / Typo / Cursor Edits</div>
              <div className="mt-1 text-sm font-bold text-cyan-300">
                {profile.multiTurnPayload.telemetry_advanced.mean_typing_burst_words} w/burst
              </div>
              <div className="text-[11px] text-slate-500">
                In-place typos: {profile.multiTurnPayload.telemetry_advanced.in_place_typo_edits} • Cursor
                revs: {profile.multiTurnPayload.telemetry_advanced.structural_cursor_revisions}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Turn 1→2 Latency Delta</div>
              <div className="mt-1 text-lg font-bold text-amber-300">
                {profile.multiTurnPayload.telemetry_advanced.latency_delta_turn_1_vs_turn_2_sec}s
              </div>
              <div className="text-[11px] text-slate-500">Negative = faster reactive Turn 2</div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Action / Abstraction &amp; Hedging</div>
              <div className="mt-1 text-sm font-bold text-emerald-300">
                Ratio: {profile.multiTurnPayload.linguistic_ratios.action_to_abstraction_ratio}
              </div>
              <div className="text-[11px] text-slate-500">
                Epistemic hedging: {profile.multiTurnPayload.linguistic_ratios.epistemic_hedging_score}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-slate-950 p-3">
              <div className="text-slate-500">Turn 1→2 Pronoun &amp; Passive Δ</div>
              <div className="mt-1 text-sm font-bold text-indigo-300">
                1st-Plur Δ:{" "}
                {profile.multiTurnPayload.linguistic_ratios.turn_1_to_turn_2_pronoun_shift.first_person_plural_delta}
              </div>
              <div className="text-[11px] text-slate-500">
                Defensive Passive Δ:{" "}
                {profile.multiTurnPayload.linguistic_ratios.turn_1_to_turn_2_pronoun_shift.defensive_passive_delta}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-amber-500/20 bg-slate-950/90 p-4">
            <div className="font-mono text-xs font-semibold uppercase text-amber-300">
              Multi-Turn Stress-Shift Narrative ({profile.multiTurnSynthesis.mode})
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              {profile.multiTurnSynthesis.narrative}
            </p>
          </div>
        </div>
      )}

      {profile.overlayRiskReport && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              <span>AI Overlay &amp; External Chatbot Forensics</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span
                className={`rounded border px-2.5 py-0.5 font-bold ${
                  profile.overlayRiskReport.riskTier === "CRITICAL" ||
                  profile.overlayRiskReport.riskTier === "HIGH"
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : profile.overlayRiskReport.riskTier === "MODERATE"
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                }`}
              >
                RISK: {profile.overlayRiskReport.riskTier} ({profile.overlayRiskReport.overlayRiskScore}/100)
              </span>
              <span className="rounded border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-slate-300">
                {profile.overlayRiskReport.recommendedAction.replace(/_/g, " ")}
              </span>
            </div>
          </div>

          {profile.overlayRiskReport.detectedVectors.length > 0 ? (
            <div className="mt-4 space-y-2 font-mono text-xs">
              <div className="flex flex-wrap gap-1.5">
                {profile.overlayRiskReport.detectedVectors.map((vec) => (
                  <span
                    key={vec}
                    className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-rose-300"
                  >
                    {vec}
                  </span>
                ))}
              </div>
              <div className="space-y-1 pt-1 text-slate-300">
                {profile.overlayRiskReport.evidenceDetails.map((detail, i) => (
                  <div key={i} className="rounded border border-slate-800 bg-slate-950 px-3 py-1.5">
                    {detail}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-3 font-mono text-xs text-emerald-400">
              No overlay injection, unmatched input stream, side-panel resize, or transcription-cadence anomalies detected.
            </p>
          )}
        </div>
      )}

      {(profile.discretionaryEffort ||
        profile.resilienceAndInitiative ||
        profile.frictionTelemetry) && (
        <div className="grid gap-6 lg:grid-cols-3">
          {profile.discretionaryEffort && profile.assessmentStructure && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 font-mono text-xs">
              <div className="font-sans text-sm font-semibold text-white">
                Discretionary Effort (Q20 Gate)
              </div>
              <div className="mt-3 space-y-2">
                <div className="flex justify-between border-b border-slate-800 pb-1">
                  <span className="text-slate-500">Answered / Opt Pool:</span>
                  <span className="text-emerald-300">
                    {profile.assessmentStructure.total_answered} total ({profile.discretionaryEffort.optional_questions_completed}/{profile.assessmentStructure.optional_pool_count})
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-800 pb-1">
                  <span className="text-slate-500">Gate Latency / Exit:</span>
                  <span className="text-slate-200">
                    {profile.discretionaryEffort.q20_gate_decision_latency_sec}s • {profile.discretionaryEffort.exit_question_id}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Mand vs Opt Acc:</span>
                  <span className="text-cyan-300">
                    {profile.discretionaryEffort.quality_retention_delta.constraint_accuracy_mandatory} vs {profile.discretionaryEffort.quality_retention_delta.constraint_accuracy_optional}
                  </span>
                </div>
              </div>
            </div>
          )}

          {profile.resilienceAndInitiative && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="font-sans text-sm font-semibold text-white">Resilience &amp; Initiative</span>
                <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] uppercase text-indigo-300">
                  {profile.resilienceAndInitiative.initiative_archetype}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                <div className="flex justify-between border-b border-slate-800 pb-1">
                  <span className="text-slate-500">Stability / TTFK Ratio:</span>
                  <span className="text-emerald-300">
                    {profile.resilienceAndInitiative.cadence_stability_index} / {profile.resilienceAndInitiative.ttfk_planning_ratio}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-800 pb-1">
                  <span className="text-slate-500">2nd-Order / Deprioritize:</span>
                  <span className="text-slate-200">
                    {profile.resilienceAndInitiative.second_order_actions_detected} / {profile.resilienceAndInitiative.explicit_deprioritization_count}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Threat/Challenge &amp; Burnout:</span>
                  <span className="text-amber-300">
                    {profile.resilienceAndInitiative.threat_vs_challenge_ratio} • {profile.resilienceAndInitiative.burnout_risk_flag.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>
          )}

          {profile.frictionTelemetry && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="font-sans text-sm font-semibold text-white">Friction &amp; Recovery</span>
                <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] uppercase text-amber-300">
                  {profile.frictionTelemetry.friction_archetype}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                <div className="flex justify-between border-b border-slate-800 pb-1">
                  <span className="text-slate-500">Focus Resets:</span>
                  <span className="text-slate-200">{profile.frictionTelemetry.total_focus_resets}</span>
                </div>
                <div className="flex justify-between border-b border-slate-800 pb-1">
                  <span className="text-slate-500">Word Retention / Spike:</span>
                  <span className="text-cyan-300">
                    {profile.frictionTelemetry.post_reset_deltas.word_count_retention_ratio}x • {Math.round(profile.frictionTelemetry.post_reset_deltas.typing_speed_spike_pct * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Sentiment / Acc Shift:</span>
                  <span className="text-slate-200">
                    {profile.frictionTelemetry.post_reset_deltas.sentiment_polarity_shift} / {profile.frictionTelemetry.post_reset_deltas.constraint_accuracy_shift}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Per-Question Behavioral Biometric & Socratic Evaluation Inspector */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Activity className="h-4 w-4 text-emerald-400" />
            <span>Question-by-Question Telemetry & Socratic Evaluation</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profile.questionEvaluations.map((ev, idx) => (
              <button
                key={ev.questionId}
                onClick={() => setSelectedQuestionIdx(idx)}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  idx === selectedQuestionIdx
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                    : ev.canaryTriggered || ev.authenticityScore < 50
                    ? "border-rose-500/40 bg-rose-950/30 text-rose-300"
                    : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
                }`}
              >
                #{idx + 1} ({ev.authenticityScore}%)
              </button>
            ))}
          </div>
        </div>


        {activeEval && activeRaw && (
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                <div className="flex items-center justify-between font-mono text-xs text-slate-400">
                  <span>
                    {activeEval.questionId} • {activeEval.dimension.toUpperCase()}
                  </span>
                  <span>
                    {activeRaw.wordCount} words • {activeRaw.charCount} chars
                  </span>
                </div>
                {(activeEval.primaryPsychologicalSignal || activeEval.primaryLiteracyCheck) && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                    {activeEval.primaryPsychologicalSignal && (
                      <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-300">
                        Psych Signal: {activeEval.primaryPsychologicalSignal}
                      </span>
                    )}
                    {activeEval.primaryLiteracyCheck && (
                      <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
                        Literacy Check: {activeEval.primaryLiteracyCheck}
                      </span>
                    )}
                  </div>
                )}
                <h3 className="mt-1 text-base font-semibold text-white">
                  {activeEval.title}
                </h3>
                <p className="mt-3 whitespace-pre-wrap rounded border border-slate-900 bg-slate-900/60 p-3.5 font-mono text-xs leading-relaxed text-slate-200">
                  {activeRaw.responseText || "[Empty / Timed-out submission]"}
                </p>
                {activeEval.constraintChecks && activeEval.constraintChecks.length > 0 && (
                  <div className="mt-3 space-y-1.5 font-mono text-xs">
                    <div className="text-[11px] font-semibold uppercase text-slate-400">
                      Deterministic Constraint Checks
                    </div>
                    {activeEval.constraintChecks.map((chk) => (
                      <div
                        key={chk.ruleId}
                        className={`flex items-start justify-between gap-2 rounded border px-2.5 py-1.5 ${
                          chk.passed
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {chk.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{chk.label}</span>
                        </div>
                        <span className="text-[11px] opacity-85">{chk.detail}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-xs">
                <div className="flex items-center gap-2 font-semibold text-cyan-300">
                  <Terminal className="h-3.5 w-3.5" />
                  <span>Evaluator Audit Notes</span>
                </div>
                <p className="mt-1.5 text-slate-300">{activeEval.evaluatorNotes}</p>

                {activeEval.biometricAnomalyFlags.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {activeEval.biometricAnomalyFlags.map((flag, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2 rounded border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-300"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{flag}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-xs">
              <div className="font-semibold text-white">Keystroke Biometrics</div>
              <div className="mt-3 space-y-2">
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">Total Keystrokes:</span>
                  <span className="text-slate-200">{activeRaw.biometrics.totalKeystrokes}</span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">Backspaces / Revisions:</span>
                  <span className="text-slate-200">
                    {activeRaw.biometrics.backspaceCount} (
                    {(activeRaw.biometrics.revisionRatio * 100).toFixed(1)}%)
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">Mean Dwell / σ:</span>
                  <span className="text-slate-200">
                    {activeRaw.biometrics.meanDwellMs}ms / σ{activeRaw.biometrics.stdDevDwellMs}ms
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">Mean Flight / σ:</span>
                  <span className="text-slate-200">
                    {activeRaw.biometrics.meanFlightMs}ms / σ{activeRaw.biometrics.stdDevFlightMs}ms
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">First Keystroke Latency:</span>
                  <span className="text-slate-200">
                    {activeRaw.biometrics.timeToFirstKeystrokeMs}ms
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">Effective Cadence:</span>
                  <span className="text-emerald-400">
                    {activeRaw.biometrics.effectiveWpm} WPM
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">Macro Injection Bursts:</span>
                  <span
                    className={
                      activeRaw.biometrics.burstEventsDetected > 0
                        ? "font-bold text-rose-400"
                        : "text-emerald-400"
                    }
                  >
                    {activeRaw.biometrics.burstEventsDetected}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">Pauses &gt;3s / Tab Blurs:</span>
                  <span className="text-slate-200">
                    {activeRaw.biometrics.interParagraphPausesOver3s ?? 0} pauses
                  </span>
                </div>
                {activeEval.deterministicMetrics && (
                  <div className="flex justify-between border-b border-slate-900 pb-1.5">
                    <span className="text-slate-500">FK Grade / Sent σ:</span>
                    <span className="text-cyan-300">
                      {activeEval.deterministicMetrics.fleschKincaidGrade} / σ
                      {activeEval.deterministicMetrics.sentenceLengthStdDev}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-b border-slate-900 pb-1.5">
                  <span className="text-slate-500">Unmatched / Overlay Signals:</span>
                  <span className="text-slate-200">
                    {activeRaw.biometrics.unmatchedInputChars ?? 0}ch •{" "}
                    {activeRaw.biometrics.viewportMouseLeaveCount ?? 0} leave •{" "}
                    {activeRaw.biometrics.sidePanelResizeEvents ?? 0} panel
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Clipboard Blocks:</span>
                  <span className="text-slate-200">
                    {activeRaw.biometrics.blockedClipboardAttempts}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
