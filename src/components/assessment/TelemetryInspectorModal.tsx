"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { useAssessment } from "./AssessmentProvider";

export default function TelemetryInspectorModal() {
  const { isInspectorOpen, closeInspector, compileClinePayload } = useAssessment();
  const [copied, setCopied] = useState(false);

  if (!isInspectorOpen) return null;

  const jsonString = JSON.stringify(compileClinePayload(), null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = jsonString;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-white">
              Live Cline Ingestion JSON Schema
            </h3>
            <p className="text-xs text-slate-400">
              Real-time keystroke cadence, focus friction, and discretionary effort telemetry
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-lg border border-indigo-500/40 bg-indigo-600/20 px-3 py-1.5 font-mono text-xs text-indigo-300 transition hover:bg-indigo-600/30"
            >
              {copied ? "Copied!" : "Copy JSON"}
            </button>
            <button
              type="button"
              onClick={closeInspector}
              aria-label="Close JSON inspector"
              className="rounded-lg bg-slate-800 p-1.5 text-slate-300 transition hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-300 sm:p-6">
          <pre className="whitespace-pre-wrap break-words">{jsonString}</pre>
        </div>
      </div>
    </div>
  );
}
