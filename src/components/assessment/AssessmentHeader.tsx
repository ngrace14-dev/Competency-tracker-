"use client";

import React from "react";
import { ShieldCheck, Code2 } from "lucide-react";
import { useAssessment } from "./AssessmentProvider";

export default function AssessmentHeader() {
  const {
    activeSeedLabel,
    attemptNumber,
    sessionId,
    inOptionalPhase,
    currentIndex,
    mandatoryCount,
    optionalPool,
    graceWarningVisible,
    openInspector,
  } = useAssessment();

  const displayNum = currentIndex + 1;
  const totalOptional = optionalPool.length;
  const totalPool = mandatoryCount + totalOptional;

  const mandatoryPct = inOptionalPhase
    ? 100
    : mandatoryCount > 0
    ? Math.min(100, (displayNum / mandatoryCount) * 100)
    : 0;

  const optCurrent = inOptionalPhase ? Math.max(1, displayNum - mandatoryCount) : 0;
  const optionalPct =
    inOptionalPhase && totalOptional > 0
      ? Math.min(100, (optCurrent / totalOptional) * 100)
      : 0;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-900/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
                  Core Reasoning &amp; Judgment Assessment
                </span>
                <span
                  className={
                    inOptionalPhase
                      ? "rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-emerald-300"
                      : "rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-indigo-300"
                  }
                >
                  {inOptionalPhase ? "Optional Discretionary Pool" : "Mandatory Core"}
                </span>
              </div>
              <p className="font-mono text-xs text-slate-400">
                SEED: #{activeSeedLabel} • ATTEMPT #{attemptNumber}
                {sessionId ? ` • ${sessionId}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`hidden items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium sm:flex ${
                graceWarningVisible
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  : "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full animate-pulse ${
                  graceWarningVisible ? "bg-amber-400" : "bg-emerald-400"
                }`}
              />
              <span>
                {graceWarningVisible ? "Grace Buffer Active" : "Focus Lock Active"}
              </span>
            </div>

            <button
              type="button"
              onClick={openInspector}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 font-mono text-xs text-slate-200 transition hover:bg-slate-700"
              title="Inspect live JSON telemetry captured for Cline"
            >
              <Code2 className="h-3.5 w-3.5 text-amber-400" />
              <span>Cline Payload</span>
            </button>
          </div>
        </div>

        {/* Dual-Tier Progress Bar */}
        <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-6">
          <div className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-slate-300">
              {inOptionalPhase
                ? `Optional Question ${optCurrent} of ${totalOptional} (Extension Pool)`
                : `Question ${displayNum} of ${mandatoryCount} (Mandatory Baseline)`}
            </span>
            <span className="hidden font-mono text-[11px] text-slate-500 sm:inline">
              {totalPool} Total Pool •{" "}
              {totalOptional > 0
                ? `Optional Extension Unlocks at Q${mandatoryCount}`
                : "Core Evaluation"}
            </span>
          </div>
          <div className="flex h-2 w-full gap-1 overflow-hidden rounded-full border border-slate-800 bg-slate-900 p-0.5">
            <div className="h-full w-[40%] overflow-hidden rounded-l-full bg-slate-800/80">
              <div
                className="h-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${mandatoryPct}%` }}
              />
            </div>
            <div className="h-full w-[60%] overflow-hidden rounded-r-full bg-slate-800/40">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${optionalPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      {graceWarningVisible && (
        <div className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-200">
          Focus loss detected — returning immediately to keep your session intact...
        </div>
      )}
    </>
  );
}
