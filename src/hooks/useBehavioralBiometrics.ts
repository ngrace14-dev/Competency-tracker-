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
    compileBiometricsSnapshot,
  };
}

