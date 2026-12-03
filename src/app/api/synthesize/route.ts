import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { QUESTION_BANK } from "@/data/questionBank";
import {
  buildDeterministicAssessmentPayload,
  buildMultiTurnAssessmentPayload,
} from "@/lib/deterministicMetrics";
import {
  generateMultiTurnPsychologicalSynthesis,
  generatePsychologicalSynthesis,
} from "@/lib/psychologicalSynthesis";
import type {
  AdvancedTelemetry,
  DeterministicTelemetry,
  MultiTurnTranscriptItem,
  QuestionResponsePayload,
  SecurityViolationEvent,
} from "@/types/assessment";

export async function POST(request: NextRequest) {
  const body = await request.json();

  const candidateId =
    typeof body.candidate_id === "string" && body.candidate_id.trim()
      ? body.candidate_id.trim()
      : crypto.randomUUID();

  // Multi-turn adversarial schema branch
  if (
    Array.isArray(body.multi_turn_transcript) ||
    typeof body.target_role === "string" ||
    body.telemetry_advanced
  ) {
    const targetRole =
      typeof body.target_role === "string" && body.target_role.trim()
        ? body.target_role.trim()
        : "senior_operations_lead";
    const cohortBaselineVersion =
      typeof body.cohort_baseline_version === "string" && body.cohort_baseline_version.trim()
        ? body.cohort_baseline_version.trim()
        : "v2.4";

    const transcript = Array.isArray(body.multi_turn_transcript)
      ? (body.multi_turn_transcript as MultiTurnTranscriptItem[])
      : undefined;
    const responses = Array.isArray(body.responses)
      ? (body.responses as QuestionResponsePayload[])
      : [];
    const telemetryAdvancedOverride = (body.telemetry_advanced || undefined) as
      | Partial<AdvancedTelemetry>
      | undefined;

    const payload = buildMultiTurnAssessmentPayload({
      candidateId,
      targetRole,
      cohortBaselineVersion,
      responses,
      transcript,
      telemetryAdvancedOverride,
    });

    const synthesis = await generateMultiTurnPsychologicalSynthesis(payload);

    return NextResponse.json({
      payload,
      synthesis,
    });
  }

  const assessmentModule =
    typeof body.assessment_module === "string" && body.assessment_module.trim()
      ? body.assessment_module.trim()
      : "scenario_conflict_01";

  const rawList = Array.isArray(body.raw_responses) ? body.raw_responses : [];
  const providedResponses = Array.isArray(body.responses)
    ? (body.responses as QuestionResponsePayload[])
    : rawList.map(
        (item: { prompt_id?: string; candidate_text?: string }): QuestionResponsePayload => {
          const text = String(item.candidate_text || "");
          const words = text.trim() ? text.trim().split(/\s+/).length : 0;
          return {
            questionId: String(item.prompt_id || "ambiguous_client_escalation"),
            dimension: "socratic-tradeoff",
            responseText: text,
            wordCount: words,
            charCount: text.length,
            timedOut: false,
            biometrics: {
              questionId: String(item.prompt_id || "ambiguous_client_escalation"),
              totalKeystrokes: text.length,
              backspaceCount: 0,
              deleteCount: 0,
              revisionRatio: 0,
              meanDwellMs: 0,
              stdDevDwellMs: 0,
              meanFlightMs: 0,
              stdDevFlightMs: 0,
              timeToFirstKeystrokeMs: 0,
              activeTypingDurationMs: 0,
              totalElapsedMs: 0,
              effectiveWpm: 0,
              interParagraphPausesOver3s: 0,
              burstEventsDetected: 0,
              blockedClipboardAttempts: 0,
              blockedContextMenuAttempts: 0,
              blockedSelectionAttempts: 0,
              serverIssuedTimestamp: Date.now(),
              clientSubmittedTimestamp: Date.now(),
            },
          };
        }
      );

  const violations = Array.isArray(body.violations)
    ? (body.violations as SecurityViolationEvent[])
    : [];

  const telemetryOverride = (body.telemetry || undefined) as
    | Partial<DeterministicTelemetry>
    | undefined;

  const payload = buildDeterministicAssessmentPayload({
    candidateId,
    assessmentModule,
    responses: providedResponses,
    questionBank: QUESTION_BANK,
    violations,
    telemetryOverride,
  });

  const synthesis = await generatePsychologicalSynthesis(payload);

  return NextResponse.json({
    payload,
    synthesis,
  });
}

