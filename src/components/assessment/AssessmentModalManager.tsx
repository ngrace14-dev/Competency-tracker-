"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Check, Download } from "lucide-react";
import { downloadAuditProfileJson } from "@/lib/clientAssessmentEngine";
import { useAssessment } from "./AssessmentProvider";

export default function AssessmentModalManager() {
  const {
    mode,
    activeModal,
    candidateId,
    lastResetSummary,
    acknowledgeFocusReset,
    gateLiveSeconds,
    abandonmentReasonSelected,
    setAbandonmentReasonSelected,
    decideQ20Gate,
    exitReason,
    totalFocusResets,
    q20GateDecisionLatencySec,
    optionalAnsweredCount,
    totalOptionalPoolCount,
    isSubmittingAudit,
    auditProfile,
    auditError,
    openInspector,
    restartAssessment,
    onViewAuditProfile,
  } = useAssessment();

  if (activeModal === "reset" && lastResetSummary) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-rose-500/40 bg-slate-900 p-6 shadow-2xl sm:p-7">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-white">Focus Lost — Session Reset</h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Window focus was lost during an active prompt. To maintain assessment
              integrity, your previous progress has been cleared and a fresh isomorphic
              question set has been generated.
            </p>
            <div className="space-y-1 rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-400">
              <div>
                Triggered at: {lastResetSummary.triggeredAtQuestion} (
                {lastResetSummary.elapsedTimeLostSec}s elapsed)
              </div>
              <div>New Seed Hash: #{lastResetSummary.nextSeedLabel}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={acknowledgeFocusReset}
            className="w-full rounded-xl bg-rose-600 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-600/20 transition hover:bg-rose-500"
          >
            Begin New Session (Attempt #{lastResetSummary.nextAttemptNumber})
          </button>
        </div>
      </div>
    );
  }

  if (activeModal === "q20_gate") {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md">
        <div className="w-full max-w-lg space-y-6 rounded-2xl border border-indigo-500/40 bg-slate-900 p-6 shadow-2xl sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <span className="font-mono text-xs uppercase tracking-wider text-indigo-400">
                Checkpoint Reached
              </span>
              <h3 className="text-xl font-semibold text-white">Mandatory Core Complete</h3>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            You have completed the required core questions. Up to{" "}
            <strong>{totalOptionalPoolCount} additional optional questions</strong> are
            available if you wish to provide a fuller picture of your reasoning style. You
            may submit your assessment now or continue at any time.
          </p>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs text-slate-400">
            <span>Gate Decision Timer Active:</span>
            <span className="font-semibold text-indigo-300">
              {gateLiveSeconds.toFixed(1)}s
            </span>
          </div>

          <div>
            <label
              htmlFor="abandonmentReasonSelect"
              className="block font-mono text-[11px] uppercase text-slate-400"
            >
              If submitting now, optional exit reason:
            </label>
            <select
              id="abandonmentReasonSelect"
              value={abandonmentReasonSelected}
              onChange={(e) => setAbandonmentReasonSelected(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="none">No reason / completed target scope</option>
              <option value="time_constraint">Time constraint</option>
              <option value="mental_fatigue">Mental fatigue / pacing limit</option>
              <option value="sufficient_signal">Confident in mandatory answers</option>
            </select>
          </div>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <button
              type="button"
              disabled={isSubmittingAudit}
              onClick={() => decideQ20Gate(false)}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
            >
              Submit Assessment Now
            </button>
            <button
              type="button"
              disabled={isSubmittingAudit}
              onClick={() => decideQ20Gate(true)}
              className="flex-1 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:opacity-50"
            >
              Continue to Optional Pool
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeModal === "completion") {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md">
        <div className="w-full max-w-lg space-y-5 rounded-2xl border border-emerald-500/40 bg-slate-900 p-6 shadow-2xl sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
            <Check className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h3 className="text-xl font-semibold text-white">Assessment Recorded</h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Your responses and behavioral telemetry have been compiled into the candidate
              JSON packet for Cline synthesis.
            </p>
          </div>

          <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-slate-300">
            <div>
              Candidate ID: <span className="text-white">{candidateId}</span>
            </div>
            <div>
              Exit Classification: <span className="text-indigo-300">{exitReason}</span>
            </div>
            <div>
              Focus Resets Triggered:{" "}
              <span className="text-amber-300">{totalFocusResets}</span>
            </div>
            <div>
              Q20 Gate Decision Latency:{" "}
              <span className="text-emerald-300">{q20GateDecisionLatencySec ?? 0}s</span>
            </div>
            <div>
              Optional Pool Answered:{" "}
              <span className="text-white">
                {optionalAnsweredCount} / {totalOptionalPoolCount}
              </span>
            </div>
            <div>
              Audit Engine Status:{" "}
              <span className={auditError ? "text-rose-400" : "text-emerald-400"}>
                {isSubmittingAudit
                  ? "Running automated audit & GitHub snapshot..."
                  : auditError
                  ? auditError
                  : auditProfile
                  ? `Complete (${auditProfile.auditId})`
                  : "Compiled"}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={openInspector}
              className="flex-1 rounded-xl bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Inspect Cline JSON
            </button>
            {auditProfile && (
              <button
                type="button"
                onClick={() => downloadAuditProfileJson(auditProfile)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
              >
                <Download className="h-4 w-4" />
                <span>Download</span>
              </button>
            )}
            {auditProfile && mode === "integrated" ? (
              <button
                type="button"
                onClick={onViewAuditProfile}
                className="flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
              >
                View Audit Profile
              </button>
            ) : auditProfile ? (
              <button
                type="button"
                onClick={onViewAuditProfile}
                className="flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
              >
                View Profile
              </button>
            ) : (
              <button
                type="button"
                onClick={restartAssessment}
                className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
              >
                Reset Demo
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
