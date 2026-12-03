"use client";

import { useCallback, useRef } from "react";
import { KeystrokeSample, QuestionBiometrics } from "@/types/assessment";

function computeMean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function computeStdDev(values: number[], mean: number): number {
  if (values.length < 2) return 0;
  const variance =
    values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function classifyKey(key: string): KeystrokeSample["keyCategory"] {
  if (key === "Backspace") return "backspace";
  if (key === "Delete") return "delete";
  if (key === "Enter") return "enter";
  if (["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(key)) return "modifier";
  if (key.startsWith("Arrow") || ["Home", "End", "PageUp", "PageDown", "Tab"].includes(key)) {
    return "navigation";
  }
  return "char";
}

export function useBehavioralBiometrics(questionId: string, serverIssuedTimestamp: number) {
  const questionStartRef = useRef<number>(performance.now());
  const firstKeystrokeTimeRef = useRef<number | null>(null);
  const lastKeyDownTimeRef = useRef<number | null>(null);
  const activeKeyDownMapRef = useRef<Map<string, number>>(new Map());
  const samplesRef = useRef<KeystrokeSample[]>([]);

  const totalKeystrokesRef = useRef<number>(0);
  const backspaceCountRef = useRef<number>(0);
  const deleteCountRef = useRef<number>(0);
  const consecutiveUltraFastCountRef = useRef<number>(0);
  const burstEventsDetectedRef = useRef<number>(0);
  const interParagraphPausesOver3sRef = useRef<number>(0);
  const lastNonModifierCategoryRef = useRef<KeystrokeSample["keyCategory"] | null>(null);
  const currentBurstWordsRef = useRef<number>(0);
  const burstWordCountsRef = useRef<number[]>([]);
  const inWordTokenRef = useRef<boolean>(false);
  const inPlaceTypoEditsRef = useRef<number>(0);
  const structuralCursorRevisionsRef = useRef<number>(0);
  const cursorRepositionedRef = useRef<boolean>(false);
  const printableKeysSinceLastChangeRef = useRef<number>(0);
  const unmatchedInputCharsRef = useRef<number>(0);
  const multiCharInputEventsRef = useRef<number>(0);
  const viewportMouseLeaveCountRef = useRef<number>(0);
  const sidePanelResizeEventsRef = useRef<number>(0);
  const domMutationAnomaliesRef = useRef<number>(0);
  const blockedClipboardRef = useRef<number>(0);
  const blockedContextMenuRef = useRef<number>(0);
  const blockedSelectionRef = useRef<number>(0);

  const resetForQuestion = useCallback(() => {
    questionStartRef.current = performance.now();
    firstKeystrokeTimeRef.current = null;
    lastKeyDownTimeRef.current = null;
    activeKeyDownMapRef.current.clear();
    samplesRef.current = [];
    totalKeystrokesRef.current = 0;
    backspaceCountRef.current = 0;
    deleteCountRef.current = 0;
    consecutiveUltraFastCountRef.current = 0;
    burstEventsDetectedRef.current = 0;
    interParagraphPausesOver3sRef.current = 0;
    lastNonModifierCategoryRef.current = null;
    currentBurstWordsRef.current = 0;
    burstWordCountsRef.current = [];
    inWordTokenRef.current = false;
    inPlaceTypoEditsRef.current = 0;
    structuralCursorRevisionsRef.current = 0;
    cursorRepositionedRef.current = false;
    printableKeysSinceLastChangeRef.current = 0;
    unmatchedInputCharsRef.current = 0;
    multiCharInputEventsRef.current = 0;
    viewportMouseLeaveCountRef.current = 0;
    sidePanelResizeEventsRef.current = 0;
    domMutationAnomaliesRef.current = 0;
    blockedClipboardRef.current = 0;
    blockedContextMenuRef.current = 0;
    blockedSelectionRef.current = 0;
  }, []);

  const recordKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const now = performance.now();
    if (firstKeystrokeTimeRef.current === null) firstKeystrokeTimeRef.current = now;
    const category = classifyKey(e.key);
    totalKeystrokesRef.current += 1;
    if (category === "backspace") backspaceCountRef.current += 1;
    if (category === "delete") deleteCountRef.current += 1;

    const flightMs =
      lastKeyDownTimeRef.current !== null ? Math.max(0, now - lastKeyDownTimeRef.current) : 0;

    // Track continuous typing bursts (separated by >2s pauses) and words per burst
    if (lastKeyDownTimeRef.current !== null && flightMs > 2000 && currentBurstWordsRef.current > 0) {
      burstWordCountsRef.current.push(currentBurstWordsRef.current);
      currentBurstWordsRef.current = 0;
      inWordTokenRef.current = false;
    }

    if (category === "char") {
      printableKeysSinceLastChangeRef.current += 1;
      if (e.key === " ") {
        inWordTokenRef.current = false;
      } else if (!inWordTokenRef.current && /[A-Za-z0-9]/.test(e.key)) {
        inWordTokenRef.current = true;
        currentBurstWordsRef.current += 1;
      }
    } else if (category === "enter") {
      printableKeysSinceLastChangeRef.current += 1;
      inWordTokenRef.current = false;
    }

    // Differentiate sequential in-place typo edits from cursor-navigated structural revisions
    const target = e.currentTarget;
    const atTail =
      target && typeof target.selectionStart === "number" && typeof target.value === "string"
        ? target.selectionStart >= target.value.length
        : !cursorRepositionedRef.current;

    if (category === "navigation") {
      cursorRepositionedRef.current = true;
    } else if (category === "backspace" || category === "delete") {
      if (!atTail || cursorRepositionedRef.current) {
        structuralCursorRevisionsRef.current += 1;
      } else {
        inPlaceTypoEditsRef.current += 1;
      }
    } else if (category === "char" && atTail) {
      cursorRepositionedRef.current = false;
    }

    if (
      lastKeyDownTimeRef.current !== null &&
      flightMs > 3000 &&
      category !== "modifier" &&
      (lastNonModifierCategoryRef.current === "enter" || category === "enter")
    ) {
      interParagraphPausesOver3sRef.current += 1;
    }

    if (category !== "modifier") {
      lastNonModifierCategoryRef.current = category;
    }

    if (category === "char" && lastKeyDownTimeRef.current !== null && flightMs < 12) {
      consecutiveUltraFastCountRef.current += 1;
      if (consecutiveUltraFastCountRef.current === 8) burstEventsDetectedRef.current += 1;
    } else if (category === "char") {
      consecutiveUltraFastCountRef.current = 0;
    }

    lastKeyDownTimeRef.current = now;
    activeKeyDownMapRef.current.set(e.code || e.key, now);
    samplesRef.current.push({
      keyCategory: category,
      downTime: now,
      upTime: now,
      dwellMs: 0,
      flightMs,
    });
  }, []);

  const recordKeyUp = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const now = performance.now();
    const codeKey = e.code || e.key;
    const downTime = activeKeyDownMapRef.current.get(codeKey);
    if (downTime !== undefined) {
      const dwellMs = Math.max(1, now - downTime);
      activeKeyDownMapRef.current.delete(codeKey);
      for (let i = samplesRef.current.length - 1; i >= 0; i--) {
        if (samplesRef.current[i].downTime === downTime) {
          samplesRef.current[i].upTime = now;
          samplesRef.current[i].dwellMs = dwellMs;
          break;
        }
      }
    }
  }, []);

  const recordBlockedClipboard = useCallback(() => {
    blockedClipboardRef.current += 1;
  }, []);
  const recordBlockedContextMenu = useCallback(() => {
    blockedContextMenuRef.current += 1;
  }, []);
  const recordBlockedSelection = useCallback(() => {
    blockedSelectionRef.current += 1;
  }, []);

  const recordBeforeInput = useCallback((e: React.FormEvent<HTMLTextAreaElement>) => {
    const native = e.nativeEvent as InputEvent | undefined;
    if (!native) return;
    const dataLen = typeof native.data === "string" ? native.data.length : 0;
    if (
      dataLen > 1 ||
      native.inputType === "insertFromPaste" ||
      native.inputType === "insertReplacementText"
    ) {
      multiCharInputEventsRef.current += 1;
    }
  }, []);

  const recordTextChange = useCallback((prevLength: number, nextLength: number) => {
    const addedChars = Math.max(0, nextLength - prevLength);
    const expectedKeys = printableKeysSinceLastChangeRef.current;
    printableKeysSinceLastChangeRef.current = 0;
    if (addedChars > Math.max(1, expectedKeys)) {
      unmatchedInputCharsRef.current += addedChars - expectedKeys;
    }
  }, []);

  const recordViewportMouseLeave = useCallback(() => {
    viewportMouseLeaveCountRef.current += 1;
  }, []);

  const recordSidePanelResize = useCallback(() => {
    sidePanelResizeEventsRef.current += 1;
  }, []);

  const recordDomMutationAnomaly = useCallback(() => {
    domMutationAnomaliesRef.current += 1;
  }, []);

  const compileBiometricsSnapshot = useCallback(
    (finalCharCount: number): QuestionBiometrics => {
      const now = performance.now();
      const totalElapsedMs = Math.max(1, Math.round(now - questionStartRef.current));
      const timeToFirstKeystrokeMs =
        firstKeystrokeTimeRef.current !== null
          ? Math.max(0, Math.round(firstKeystrokeTimeRef.current - questionStartRef.current))
          : totalElapsedMs;

      const lastSample = samplesRef.current[samplesRef.current.length - 1];
      const activeTypingDurationMs =
        firstKeystrokeTimeRef.current !== null && lastSample
          ? Math.max(1, Math.round(lastSample.upTime - firstKeystrokeTimeRef.current))
          : 0;

      const dwellValues = samplesRef.current
        .filter((s) => s.dwellMs > 0 && s.dwellMs < 1500)
        .map((s) => s.dwellMs);
      const flightValues = samplesRef.current
        .filter((s) => s.flightMs > 0 && s.flightMs < 3000)
        .map((s) => s.flightMs);

      const meanDwellMs = Math.round(computeMean(dwellValues) * 10) / 10;
      const stdDevDwellMs = Math.round(computeStdDev(dwellValues, meanDwellMs) * 10) / 10;
      const meanFlightMs = Math.round(computeMean(flightValues) * 10) / 10;
      const stdDevFlightMs = Math.round(computeStdDev(flightValues, meanFlightMs) * 10) / 10;

      const totalKeys = totalKeystrokesRef.current;
      const revisions = backspaceCountRef.current + deleteCountRef.current;
      const revisionRatio = totalKeys > 0 ? Math.round((revisions / totalKeys) * 1000) / 1000 : 0;
      const effectiveMinutes = activeTypingDurationMs / 60000;
      const effectiveWpm =
        effectiveMinutes > 0.03 ? Math.round(finalCharCount / 5 / effectiveMinutes) : 0;

      const allBursts =
        currentBurstWordsRef.current > 0
          ? [...burstWordCountsRef.current, currentBurstWordsRef.current]
          : burstWordCountsRef.current;
      const meanTypingBurstWords =
        allBursts.length > 0
          ? Math.round(computeMean(allBursts) * 10) / 10
          : Math.round((finalCharCount / 5) * 10) / 10;

      return {
        questionId,
        totalKeystrokes: totalKeys,
        backspaceCount: backspaceCountRef.current,
        deleteCount: deleteCountRef.current,
        revisionRatio,
        meanDwellMs,
        stdDevDwellMs,
        meanFlightMs,
        stdDevFlightMs,
        timeToFirstKeystrokeMs,
        activeTypingDurationMs,
        totalElapsedMs,
        effectiveWpm,
        interParagraphPausesOver3s: interParagraphPausesOver3sRef.current,
        meanTypingBurstWords,
        inPlaceTypoEdits: inPlaceTypoEditsRef.current,
        structuralCursorRevisions: structuralCursorRevisionsRef.current,
        unmatchedInputChars: unmatchedInputCharsRef.current,
        multiCharInputEvents: multiCharInputEventsRef.current,
        viewportMouseLeaveCount: viewportMouseLeaveCountRef.current,
        sidePanelResizeEvents: sidePanelResizeEventsRef.current,
        domMutationAnomalies: domMutationAnomaliesRef.current,
        burstEventsDetected: burstEventsDetectedRef.current,
        blockedClipboardAttempts: blockedClipboardRef.current,
        blockedContextMenuAttempts: blockedContextMenuRef.current,
        blockedSelectionAttempts: blockedSelectionRef.current,
        serverIssuedTimestamp,
        clientSubmittedTimestamp: Date.now(),
      };
    },
    [questionId, serverIssuedTimestamp]
  );

  return {
    resetForQuestion,
    recordKeyDown,
    recordKeyUp,
    recordBlockedClipboard,
    recordBlockedContextMenu,
    recordBlockedSelection,
    recordBeforeInput,
    recordTextChange,
    recordViewportMouseLeave,
    recordSidePanelResize,
    recordDomMutationAnomaly,
    compileBiometricsSnapshot,
  };
}

