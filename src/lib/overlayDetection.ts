import type {
  OverlayRiskReport,
  OverlayVector,
  QuestionResponsePayload,
} from "@/types/assessment";
import { computeDeterministicTextMetrics } from "./deterministicMetrics.ts";

const LLM_BOILERPLATE_PHRASES: string[] = [
  "it is important to note",
  "it's important to note",
  "it is crucial to note",
  "in conclusion",
  "let's break this down",
  "to delve into",
  "a multifaceted",
  "strike a balance between",
  "furthermore,",
  "moreover,",
  "additionally,",
  "in summary,",
  "foster a culture of",
  "navigating the complexities",
  "holistic approach",
];

export function detectLlmFingerprintPhrases(text: string): string[] {
  const lower = text.toLowerCase();
  return LLM_BOILERPLATE_PHRASES.filter((phrase) => lower.includes(phrase));
}

export function analyzeOverlayRisk(params: {
  responses: QuestionResponsePayload[];
  applicationSummary?: string;
  sessionCanariesByQuestionId?: Record<string, string[]>;
}): OverlayRiskReport {
  const {
    responses,
    applicationSummary = "",
    sessionCanariesByQuestionId = {},
  } = params;

  const vectorSet = new Set<OverlayVector>();
  const evidenceDetails: string[] = [];
  const matchedDynamicCanaries: string[] = [];
  const matchedLlmPhraseSet = new Set<string>();

  let score = 0;

  let totalUnmatchedChars = 0;
  let totalMultiCharEvents = 0;
  let totalMouseLeaves = 0;
  let totalSidePanelShifts = 0;
  let totalDomMutations = 0;
  let transcriptionCadenceCount = 0;

  for (const resp of responses) {
    const bio = resp.biometrics;
    const text = resp.responseText || "";
    const lowerText = text.toLowerCase();

    const dynMarkers = sessionCanariesByQuestionId[resp.questionId] || [];
    for (const marker of dynMarkers) {
      if (lowerText.includes(marker.toLowerCase())) {
        matchedDynamicCanaries.push(marker);
        vectorSet.add("DYNAMIC_CANARY_TRIGGERED");
        score += 60;
        evidenceDetails.push(
          `Dynamic session canary token "${marker}" echoed in ${resp.questionId}.`
        );
      }
    }

    totalUnmatchedChars += bio.unmatchedInputChars ?? 0;
    totalMultiCharEvents += bio.multiCharInputEvents ?? 0;
    totalMouseLeaves += bio.viewportMouseLeaveCount ?? 0;
    totalSidePanelShifts += bio.sidePanelResizeEvents ?? 0;
    totalDomMutations += bio.domMutationAnomalies ?? 0;

    const hasLongInitialWait = bio.timeToFirstKeystrokeMs >= 12000;
    const lowRevision = bio.revisionRatio < 0.025;
    const noStructuralRevisions = (bio.structuralCursorRevisions ?? 0) === 0;
    const steadyCadence = bio.stdDevFlightMs > 0 && bio.stdDevFlightMs < 22;
    if (
      resp.charCount >= 180 &&
      hasLongInitialWait &&
      lowRevision &&
      noStructuralRevisions &&
      steadyCadence
    ) {
      transcriptionCadenceCount += 1;
    }

    for (const phrase of detectLlmFingerprintPhrases(text)) {
      matchedLlmPhraseSet.add(phrase);
    }
  }

  if (totalUnmatchedChars >= 12) {
    vectorSet.add("UNMATCHED_INPUT_STREAM");
    score += Math.min(45, 20 + Math.round(totalUnmatchedChars / 4));
    evidenceDetails.push(
      `${totalUnmatchedChars} character(s) entered without matching physical keydown events.`
    );
  }

  if (totalMultiCharEvents > 0) {
    vectorSet.add("MULTI_CHAR_SYNTHETIC_INPUT");
    score += Math.min(35, totalMultiCharEvents * 15);
    evidenceDetails.push(
      `${totalMultiCharEvents} multi-character synthetic input/replacement event(s) detected.`
    );
  }

  if (totalDomMutations > 0) {
    vectorSet.add("DOM_EXTENSION_INJECTION");
    score += Math.min(35, totalDomMutations * 15);
    evidenceDetails.push(
      `${totalDomMutations} unexpected DOM node injection(s) inside proctored container (extension/overlay artifact).`
    );
  }

  if (totalSidePanelShifts > 0) {
    vectorSet.add("SIDE_PANEL_VIEWPORT_SHIFT");
    score += Math.min(25, totalSidePanelShifts * 12);
    evidenceDetails.push(
      `${totalSidePanelShifts} browser side-panel / viewport width shift(s) during active answering.`
    );
  }

  if (totalMouseLeaves >= 3) {
    vectorSet.add("VIEWPORT_MOUSE_EXCURSION");
    score += Math.min(20, totalMouseLeaves * 4);
    evidenceDetails.push(
      `${totalMouseLeaves} pointer excursions outside browser viewport without window blur.`
    );
  }

  if (transcriptionCadenceCount > 0) {
    vectorSet.add("TRANSCRIPTION_CADENCE");
    score += Math.min(30, transcriptionCadenceCount * 15);
    evidenceDetails.push(
      `${transcriptionCadenceCount} response(s) matched overlay read-then-transcribe cadence (long initial wait, <2.5% revisions, 0 structural cursor edits, low flight σ).`
    );
  }

  const matchedLlmFingerprintPhrases = Array.from(matchedLlmPhraseSet);
  if (matchedLlmFingerprintPhrases.length >= 2) {
    vectorSet.add("LLM_PHRASE_FINGERPRINT");
    score += Math.min(25, matchedLlmFingerprintPhrases.length * 7);
    evidenceDetails.push(
      `Matched ${matchedLlmFingerprintPhrases.length} high-frequency LLM structural phrases: ${matchedLlmFingerprintPhrases.join(", ")}.`
    );
  }

  const combinedResponseText = responses.map((r) => r.responseText || "").join("\n\n");
  if (applicationSummary.trim().length >= 30 && combinedResponseText.trim().length >= 120) {
    const summaryMetrics = computeDeterministicTextMetrics(applicationSummary);
    const responseMetrics = computeDeterministicTextMetrics(combinedResponseText);
    const fkDelta = responseMetrics.fleschKincaidGrade - summaryMetrics.fleschKincaidGrade;
    if (fkDelta >= 6.0 && summaryMetrics.wordCount >= 8) {
      vectorSet.add("APPLICATION_STYLE_JUMP");
      score += 18;
      evidenceDetails.push(
        `Flesch-Kincaid grade jumped +${fkDelta.toFixed(1)} levels from intake summary (${summaryMetrics.fleschKincaidGrade}) to responses (${responseMetrics.fleschKincaidGrade}).`
      );
    }
  }

  const overlayRiskScore = Math.max(0, Math.min(100, Math.round(score)));
  const riskTier: OverlayRiskReport["riskTier"] =
    overlayRiskScore >= 70
      ? "CRITICAL"
      : overlayRiskScore >= 45
      ? "HIGH"
      : overlayRiskScore >= 20
      ? "MODERATE"
      : "LOW";

  const recommendedAction: OverlayRiskReport["recommendedAction"] =
    riskTier === "CRITICAL" || riskTier === "HIGH"
      ? "HOLD_FOR_FORENSIC_REVIEW"
      : riskTier === "MODERATE"
      ? "FLAG_FOR_LIVE_FOLLOWUP"
      : "PROCEED_NORMALLY";

  return {
    overlayRiskScore,
    riskTier,
    detectedVectors: Array.from(vectorSet),
    evidenceDetails,
    matchedDynamicCanaries,
    matchedLlmFingerprintPhrases,
    recommendedAction,
  };
}

