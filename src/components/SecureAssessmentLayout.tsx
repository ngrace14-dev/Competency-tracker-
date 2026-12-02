"use client";

import React, { useEffect, useCallback } from "react";
import { SecurityViolationEvent } from "@/types/assessment";
import { ShieldAlert, Lock, Eye, Activity } from "lucide-react";

interface SecureAssessmentLayoutProps {
  isActiveAssessment: boolean;
  sessionId: string;
  restartCount: number;
  violations: SecurityViolationEvent[];
  onViolation: (
    type: SecurityViolationEvent["type"],
    detail: string,
    triggerRestart: boolean
  ) => void;
  children: React.ReactNode;
}

export default function SecureAssessmentLayout({
  isActiveAssessment,
  sessionId,
  restartCount,
  violations,
  onViolation,
  children,
}: SecureAssessmentLayoutProps) {
  useEffect(() => {
    if (!isActiveAssessment) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        onViolation(
          "VISIBILITY_HIDDEN",
          "Document visibility hidden (tab switch or minimize). Full session restart enforced.",
          true
        );
      }
    };

    const handleWindowBlur = () => {
      onViolation(
        "WINDOW_BLUR",
        "Browser window lost focus (external click or app switch). Full session restart enforced.",
        true
      );
    };

    const handleKeyDownGlobal = (e: KeyboardEvent) => {
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      const keyLower = e.key.toLowerCase();

      if (isCtrlOrMeta && ["c", "v", "x", "p", "s", "f", "u"].includes(keyLower)) {
        e.preventDefault();
        e.stopPropagation();
        const vType =
          keyLower === "v"
            ? "CLIPBOARD_PASTE_BLOCKED"
            : keyLower === "x"
            ? "CLIPBOARD_CUT_BLOCKED"
            : "CLIPBOARD_COPY_BLOCKED";
        onViolation(
          vType,
          `Blocked keyboard shortcut (${e.ctrlKey ? "Ctrl" : "Cmd"}+${e.key.toUpperCase()})`,
          false
        );
      }

      if (
        e.key === "F12" ||
        (isCtrlOrMeta && e.shiftKey && ["i", "j", "c"].includes(keyLower))
      ) {
        e.preventDefault();
        e.stopPropagation();
        onViolation("DEVTOOLS_SHORTCUT_BLOCKED", `Blocked shortcut (${e.key})`, false);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("keydown", handleKeyDownGlobal, true);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("keydown", handleKeyDownGlobal, true);
    };
  }, [isActiveAssessment, onViolation]);

  const handleCopy = useCallback(
    (e: React.ClipboardEvent) => {
      if (!isActiveAssessment) return;
      e.preventDefault();
      onViolation("CLIPBOARD_COPY_BLOCKED", "DOM onCopy event blocked", false);
    },
    [isActiveAssessment, onViolation]
  );

  const handleCut = useCallback(
    (e: React.ClipboardEvent) => {
      if (!isActiveAssessment) return;
      e.preventDefault();
      onViolation("CLIPBOARD_CUT_BLOCKED", "DOM onCut event blocked", false);
    },
    [isActiveAssessment, onViolation]
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      if (!isActiveAssessment) return;
      e.preventDefault();
      onViolation("CLIPBOARD_PASTE_BLOCKED", "DOM onPaste event blocked", false);
    },
    [isActiveAssessment, onViolation]
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (!isActiveAssessment) return;
      e.preventDefault();
      onViolation("CONTEXT_MENU_BLOCKED", "Context menu blocked", false);
    },
    [isActiveAssessment, onViolation]
  );

  const handleDragDrop = useCallback(
    (e: React.DragEvent) => {
      if (!isActiveAssessment) return;
      e.preventDefault();
      onViolation("DRAG_DROP_BLOCKED", "Drag-and-drop transfer blocked", false);
    },
    [isActiveAssessment, onViolation]
  );

  return (
    <div
      onCopy={handleCopy}
      onCut={handleCut}
      onPaste={handlePaste}
      onContextMenu={handleContextMenu}
      onDragStart={handleDragDrop}
      onDrop={handleDragDrop}
      className={`min-h-screen bg-slate-950 text-slate-100 ${
        isActiveAssessment ? "select-none" : ""
      }`}
    >
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold tracking-wider text-white">
                  SENTINEL // VERITAS-EVAL
                </span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-400">
                  System Override Active
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Unassisted Competency, Socratic Ethics & Behavioral Biometrics Engine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <div className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-slate-300">
              <Eye className="h-3.5 w-3.5 text-cyan-400" />
              <span>FOCUS LOCK:</span>
              <span
                className={
                  isActiveAssessment ? "font-semibold text-emerald-400" : "text-slate-500"
                }
              >
                {isActiveAssessment ? "ENFORCED (STRICT RESTART)" : "STANDBY"}
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-slate-300">
              <Activity className="h-3.5 w-3.5 text-indigo-400" />
              <span>RESTARTS:</span>
              <span
                className={restartCount > 0 ? "font-bold text-amber-400" : "text-slate-300"}
              >
                {restartCount}
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-slate-300">
              <ShieldAlert
                className={`h-3.5 w-3.5 ${
                  violations.length > 0 ? "text-rose-400" : "text-slate-500"
                }`}
              />
              <span>INTERCEPTS:</span>
              <span
                className={violations.length > 0 ? "font-bold text-rose-400" : "text-slate-300"}
              >
                {violations.length}
              </span>
            </div>

            {sessionId && (
              <div className="hidden rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-slate-400 md:block">
                {sessionId}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

