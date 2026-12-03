"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useBehavioralBiometrics } from "@/hooks/useBehavioralBiometrics";
import type { QuestionBiometrics, SecurityViolationEvent } from "@/types/assessment";

export interface UseAssessmentTelemetryOptions {
  questionId: string;
  serverIssuedTimestamp: number;
  isActive: boolean;
  isLockedInModal: boolean;
  graceDurationMs?: number;
  onFocusResetTriggered: (reason: string) => void;
  onViolationRecorded?: (event: SecurityViolationEvent) => void;
}

export interface LiveQuestionTimingSnapshot {
  promptLoadedAtMs: number;
  ttfkSec: number;
  activeTypingDurationSec: number;
  backspaceCount: number;
  pausesOver3s: number;
  pasteAttemptsBlocked: number;
}

export function useAssessmentTelemetry({
  questionId,
  serverIssuedTimestamp,
  isActive,
  isLockedInModal,
  graceDurationMs = 1500,
  onFocusResetTriggered,
  onViolationRecorded,
}: UseAssessmentTelemetryOptions) {
  const biometrics = useBehavioralBiometrics(questionId, serverIssuedTimestamp);

  const [elapsedPromptSec, setElapsedPromptSec] = useState(0);
  const [graceWarningVisible, setGraceWarningVisible] = useState(false);
  const [pasteBlockedMessage, setPasteBlockedMessage] = useState<string | null>(null);

  const promptLoadedAtRef = useRef<number>(Date.now());
  const firstKeystrokeAtRef = useRef<number | null>(null);
  const lastKeystrokeAtRef = useRef<number | null>(null);
  const backspaceCountRef = useRef<number>(0);
  const pausesOver3sRef = useRef<number>(0);
  const pasteAttemptsBlockedRef = useRef<number>(0);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pasteBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearBlurGraceTimer = useCallback(() => {
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    setGraceWarningVisible(false);
  }, []);

  const resetForQuestion = useCallback(() => {
    biometrics.resetForQuestion();
    promptLoadedAtRef.current = Date.now();
    firstKeystrokeAtRef.current = null;
    lastKeystrokeAtRef.current = null;
    backspaceCountRef.current = 0;
    pausesOver3sRef.current = 0;
    setElapsedPromptSec(0);
    setPasteBlockedMessage(null);
    clearBlurGraceTimer();
  }, [biometrics, clearBlurGraceTimer]);

  const emitViolation = useCallback(
    (
      type: SecurityViolationEvent["type"],
      detail: string,
      triggeredRestart: boolean
    ) => {
      onViolationRecorded?.({
        id: `V-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        timestamp: Date.now(),
        type,
        detail,
        triggeredRestart,
      });
    },
    [onViolationRecorded]
  );

  useEffect(() => {
    if (!isActive || isLockedInModal) return;
    const interval = setInterval(() => {
      setElapsedPromptSec(Math.floor((Date.now() - promptLoadedAtRef.current) / 1000));
    }, 500);
    return () => clearInterval(interval);
  }, [isActive, isLockedInModal, questionId]);

  useEffect(() => {
    if (!isActive) {
      clearBlurGraceTimer();
      return;
    }

    const startGraceCountdown = (reason: string, violationType: SecurityViolationEvent["type"]) => {
      if (isLockedInModal || blurTimerRef.current) return;
      setGraceWarningVisible(true);
      blurTimerRef.current = setTimeout(() => {
        blurTimerRef.current = null;
        setGraceWarningVisible(false);
        emitViolation(
          violationType,
          `Focus lost for >${(graceDurationMs / 1000).toFixed(1)}s (${reason}). Isomorphic session reset enforced.`,
          true
        );
        onFocusResetTriggered(reason);
      }, graceDurationMs);
    };

    const handleVisibilityChange = () => {
      if (document.hidden || document.visibilityState === "hidden") {
        startGraceCountdown("tab_visibility_hidden", "VISIBILITY_HIDDEN");
      } else {
        clearBlurGraceTimer();
      }
    };

    const handleWindowBlur = () => {
      startGraceCountdown("window_blur_exceeded_1.5s", "WINDOW_BLUR");
    };

    const handleWindowFocus = () => {
      if (!document.hidden) clearBlurGraceTimer();
    };

    const handleKeyDownGlobal = (e: KeyboardEvent) => {
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      const keyLower = e.key.toLowerCase();

      if (isCtrlOrMeta && ["c", "v", "x", "p", "s", "f", "u"].includes(keyLower)) {
        e.preventDefault();
        e.stopPropagation();
        const vType: SecurityViolationEvent["type"] =
          keyLower === "v"
            ? "CLIPBOARD_PASTE_BLOCKED"
            : keyLower === "x"
            ? "CLIPBOARD_CUT_BLOCKED"
            : "CLIPBOARD_COPY_BLOCKED";
        if (keyLower === "v") {
          pasteAttemptsBlockedRef.current += 1;
          setPasteBlockedMessage("Paste blocked — direct typing required");
          if (pasteBannerTimerRef.current) clearTimeout(pasteBannerTimerRef.current);
          pasteBannerTimerRef.current = setTimeout(() => setPasteBlockedMessage(null), 2500);
        }
        biometrics.recordBlockedClipboard();
        emitViolation(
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
        emitViolation("DEVTOOLS_SHORTCUT_BLOCKED", `Blocked shortcut (${e.key})`, false);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("keydown", handleKeyDownGlobal, true);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("keydown", handleKeyDownGlobal, true);
      clearBlurGraceTimer();
    };
  }, [
    biometrics,
    clearBlurGraceTimer,
    emitViolation,
    graceDurationMs,
    isActive,
    isLockedInModal,
    onFocusResetTriggered,
  ]);

  const handleTextareaKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      const now = Date.now();
      if (firstKeystrokeAtRef.current === null) {
        firstKeystrokeAtRef.current = now;
      }
      if (lastKeystrokeAtRef.current !== null && now - lastKeystrokeAtRef.current > 3000) {
        pausesOver3sRef.current += 1;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        backspaceCountRef.current += 1;
      }
      lastKeystrokeAtRef.current = now;
      biometrics.recordKeyDown(e);
    },
    [biometrics]
  );

  const handleTextareaKeyUp = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      biometrics.recordKeyUp(e);
    },
    [biometrics]
  );

  const handleTextareaBeforeInput = useCallback(
    (e: React.FormEvent<HTMLTextAreaElement>) => {
      biometrics.recordBeforeInput(e);
    },
    [biometrics]
  );

  const handleTextareaChange = useCallback(
    (prevLength: number, nextLength: number) => {
      biometrics.recordTextChange(prevLength, nextLength);
    },
    [biometrics]
  );

  const handleBlockedPaste = useCallback(
    (source = "Paste attempt inside response editor blocked") => {
      pasteAttemptsBlockedRef.current += 1;
      biometrics.recordBlockedClipboard();
      setPasteBlockedMessage("Paste blocked — direct typing required");
      if (pasteBannerTimerRef.current) clearTimeout(pasteBannerTimerRef.current);
      pasteBannerTimerRef.current = setTimeout(() => setPasteBlockedMessage(null), 2500);
      emitViolation("CLIPBOARD_PASTE_BLOCKED", source, false);
    },
    [biometrics, emitViolation]
  );

  const handleBlockedCopy = useCallback(
    (source = "Copy attempt blocked") => {
      biometrics.recordBlockedClipboard();
      emitViolation("CLIPBOARD_COPY_BLOCKED", source, false);
    },
    [biometrics, emitViolation]
  );

  const handleBlockedCut = useCallback(
    (source = "Cut attempt blocked") => {
      biometrics.recordBlockedClipboard();
      emitViolation("CLIPBOARD_CUT_BLOCKED", source, false);
    },
    [biometrics, emitViolation]
  );

  const handleBlockedContextMenu = useCallback(() => {
    biometrics.recordBlockedContextMenu();
    emitViolation("CONTEXT_MENU_BLOCKED", "Context menu blocked", false);
  }, [biometrics, emitViolation]);

  const handleBlockedDrop = useCallback(() => {
    biometrics.recordBlockedClipboard();
    emitViolation("DRAG_DROP_BLOCKED", "Drag-and-drop transfer blocked", false);
  }, [biometrics, emitViolation]);

  const compileQuestionSnapshots = useCallback(
    (finalCharCount: number): {
      biometrics: QuestionBiometrics;
      liveTiming: LiveQuestionTimingSnapshot;
    } => {
      const now = Date.now();
      const bio = biometrics.compileBiometricsSnapshot(finalCharCount);
      const ttfkSec = firstKeystrokeAtRef.current
        ? Number(((firstKeystrokeAtRef.current - promptLoadedAtRef.current) / 1000).toFixed(2))
        : 0;
      const activeTypingDurationSec = firstKeystrokeAtRef.current
        ? Number(((now - firstKeystrokeAtRef.current) / 1000).toFixed(2))
        : 0;

      return {
        biometrics: bio,
        liveTiming: {
          promptLoadedAtMs: promptLoadedAtRef.current,
          ttfkSec,
          activeTypingDurationSec,
          backspaceCount: backspaceCountRef.current,
          pausesOver3s: pausesOver3sRef.current,
          pasteAttemptsBlocked: pasteAttemptsBlockedRef.current,
        },
      };
    },
    [biometrics]
  );

  const getLiveTelemetrySnapshot = useCallback(() => {
    return {
      promptLoadedAtMs: promptLoadedAtRef.current,
      pasteAttemptsBlocked: pasteAttemptsBlockedRef.current,
      backspaceCount: backspaceCountRef.current,
      pausesOver3s: pausesOver3sRef.current,
    };
  }, []);

  return {
    elapsedPromptSec,
    graceWarningVisible,
    pasteBlockedMessage,
    resetForQuestion,
    clearBlurGraceTimer,
    handleTextareaKeyDown,
    handleTextareaKeyUp,
    handleTextareaBeforeInput,
    handleTextareaChange,
    handleBlockedPaste,
    handleBlockedCopy,
    handleBlockedCut,
    handleBlockedContextMenu,
    handleBlockedDrop,
    recordViewportMouseLeave: biometrics.recordViewportMouseLeave,
    recordSidePanelResize: biometrics.recordSidePanelResize,
    recordDomMutationAnomaly: biometrics.recordDomMutationAnomaly,
    compileQuestionSnapshots,
    getLiveTelemetrySnapshot,
  };
}
