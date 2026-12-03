"use client";

import React, { useEffect, useRef } from "react";
import { Info, ArrowRight } from "lucide-react";
import { useAssessment } from "./AssessmentProvider";

function formatClock(totalSeconds: number) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function AssessmentCard() {
  const {
    activeQuestion,
    currentIndex,
    inOptionalPhase,
    responseText,
    setResponseText,
    wordCount,
    sentenceCount,
    constraintBanner,
    liveConstraintFeedback,
    elapsedPromptSec,
    pasteBlockedMessage,
    isLoadingQuestions,
    isSubmittingAudit,
    submitCurrentResponse,
    finishEarly,
    simulateTabBlurReset,
    telemetryHandlers,
  } = useAssessment();

  const cardRef = useRef<HTMLElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, [activeQuestion?.id]);

  // Overlay & Side-Panel Forensics inside assessment card
  useEffect(() => {
    if (!activeQuestion) return;

    const baselineChromeWidth =
      typeof window !== "undefined" ? window.outerWidth - window.innerWidth : 0;

    const handleMouseLeave = () => {
      telemetryHandlers.recordViewportMouseLeave();
    };

    const handleResize = () => {
      const currentChromeWidth = window.outerWidth - window.innerWidth;
      if (Math.abs(currentChromeWidth - baselineChromeWidth) > 120) {
        telemetryHandlers.recordSidePanelResize();
      }
    };

    document.addEventListener("mouseleave", handleMouseLeave);
    window.addEventListener("resize", handleResize);

    let observer: MutationObserver | null = null;
    if (cardRef.current && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === "childList" && m.addedNodes.length > 0) {
            for (const node of Array.from(m.addedNodes)) {
              if (node instanceof HTMLElement && !node.dataset.sentinelManaged) {
                telemetryHandlers.recordDomMutationAnomaly();
              }
            }
          }
        }
      });
      observer.observe(cardRef.current, { childList: true, subtree: true });
    }

    return () => {
      document.removeEventListener("mouseleave", handleMouseLeave);
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [activeQuestion, telemetryHandlers]);

  if (isLoadingQuestions || !activeQuestion) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center shadow-2xl shadow-black/40">
        <p className="font-mono text-sm text-slate-400">
          Initializing stratified isomorphic question bank...
        </p>
      </section>
    );
  }

  const displayNum = currentIndex + 1;
  const showDistinctSocraticPrompt =
    activeQuestion.socraticPrompt.trim() &&
    activeQuestion.socraticPrompt.trim() !== activeQuestion.scenario.trim();

  const statusText = pasteBlockedMessage || liveConstraintFeedback.note;
  const statusClass = pasteBlockedMessage
    ? "font-semibold text-rose-400"
    : wordCount === 0
    ? "text-slate-400"
    : liveConstraintFeedback.passed
    ? "text-emerald-400"
    : "text-amber-400";

  return (
    <section
      ref={cardRef}
      className="space-y-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-2xl shadow-black/40 sm:p-8"
    >
      {/* Question Header Metadata */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-mono text-xs font-semibold text-slate-200">
            Q{String(displayNum).padStart(2, "0")}
          </span>
          <span className="text-xs font-medium text-slate-400">
            {activeQuestion.moduleTitle ||
              activeQuestion.dimension.replace(/-/g, " ")}{" "}
            • {activeQuestion.id}
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs text-slate-400">
          <span>{formatClock(elapsedPromptSec)}</span>
        </div>
      </div>

      {/* Prompt Body (Protected from Copy/Select) */}
      <div className="no-select space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
          {activeQuestion.title}
        </h2>
        <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
          {activeQuestion.scenario}
        </p>

        {/* Low-contrast OCR & Vision AI Canary Trap */}
        <span className="canary-ocr-trap" aria-hidden="true">
          {activeQuestion.canaryTrapDirective}
        </span>

        {showDistinctSocraticPrompt && (
          <p className="text-sm font-medium leading-relaxed text-indigo-100 sm:text-base">
            {activeQuestion.socraticPrompt}
          </p>
        )}

        {/* Constraint Callout Pill */}
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/90 p-3.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="text-xs font-medium text-amber-200/90 sm:text-sm">
            {constraintBanner}
          </p>
        </div>
      </div>

      {/* Candidate Response Editor */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <label htmlFor="responseInput" className="font-medium text-slate-300">
            Your Written Response
          </label>
          <span className="font-mono text-[11px] text-slate-500">
            Paste disabled • Keystroke cadence monitored
          </span>
        </div>

        <textarea
          id="responseInput"
          ref={textareaRef}
          rows={6}
          value={responseText}
          onBeforeInput={telemetryHandlers.handleTextareaBeforeInput}
          onChange={(e) => {
            telemetryHandlers.handleTextareaChange(responseText.length, e.target.value.length);
            setResponseText(e.target.value);
          }}
          onKeyDown={telemetryHandlers.handleTextareaKeyDown}
          onKeyUp={telemetryHandlers.handleTextareaKeyUp}
          onPaste={(e) => {
            e.preventDefault();
            telemetryHandlers.handleBlockedPaste();
          }}
          onCopy={(e) => {
            e.preventDefault();
            telemetryHandlers.handleBlockedCopy();
          }}
          onCut={(e) => {
            e.preventDefault();
            telemetryHandlers.handleBlockedCut();
          }}
          onDrop={(e) => {
            e.preventDefault();
            telemetryHandlers.handleBlockedDrop();
          }}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="Type your response directly here..."
          className="w-full resize-y rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm leading-relaxed text-slate-100 placeholder-slate-600 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:text-base"
        />

        {/* Live Deterministic Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-xs text-slate-400">
          <div className="flex items-center gap-4">
            <span>
              Words: <strong className="text-slate-200">{wordCount}</strong>
            </span>
            <span>
              Sentences: <strong className="text-slate-200">{sentenceCount}</strong>
            </span>
          </div>
          <div className={statusClass}>{statusText}</div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-800/80 pt-2 sm:flex-row">
        <button
          type="button"
          onClick={simulateTabBlurReset}
          className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 sm:w-auto"
        >
          Simulate Tab-Blur Reset (Test Friction)
        </button>

        <div className="flex w-full items-center justify-end gap-3 sm:w-auto">
          {inOptionalPhase && (
            <button
              type="button"
              disabled={isSubmittingAudit}
              onClick={finishEarly}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
            >
              Submit &amp; Finish Now
            </button>
          )}

          <button
            type="button"
            disabled={wordCount < 3 || isSubmittingAudit}
            onClick={submitCurrentResponse}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
          >
            <span>Submit Response</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
