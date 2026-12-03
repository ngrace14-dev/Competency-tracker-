import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import {
  ApplicantAuditProfile,
  NetworkTelemetrySnapshot,
  QuestionResponsePayload,
  RoleCategory,
  SecurityViolationEvent,
} from "@/types/assessment";
import {
  evaluateResponsesWithSystemOverride,
  fetchGitHubSnapshot,
} from "@/lib/auditEngine";
import { QUESTION_BANK } from "@/data/questionBank";
import {
  buildDeterministicAssessmentPayload,
  buildMultiTurnAssessmentPayload,
} from "@/lib/deterministicMetrics";
import {
  generateMultiTurnPsychologicalSynthesis,
  generatePsychologicalSynthesis,
} from "@/lib/psychologicalSynthesis";
import { analyzeOverlayRisk } from "@/lib/overlayDetection";
import { getSessionCanaries } from "@/lib/sessionCanaryStore";
import {
  computeDiscretionaryEffort,
  computeFrictionTelemetry,
  computeResilienceAndInitiative,
} from "@/lib/resilienceAndFriction";
import type { ResetEvent } from "@/types/assessment";

const RUNTIME_AUDIT_PROFILES: ApplicantAuditProfile[] = [];

export async function GET() {
  return NextResponse.json({ profiles: RUNTIME_AUDIT_PROFILES });
}

export async function POST(request: NextRequest) {
  const serverReceiveTimestamp = Date.now();
  const body = await request.json();

  const applicant = body.applicant as {
    fullName: string;
    email: string;
    role: RoleCategory;
    githubUsername: string;
    yearsExperience: number;
    applicationSummary: string;
  };
  const sessionMetadata = body.sessionMetadata as {
    sessionId: string;
    startedAtIso: string;
    restartCount: number;
    violationsLog: SecurityViolationEvent[];
    resetEvents?: ResetEvent[];
    preResetResponses?: QuestionResponsePayload[];
    q20GateDecisionLatencySec?: number;
    abandonmentReasonSelected?: string;
    mandatoryCount?: number;
    optionalPoolCount?: number;
  };
  const clientNet = body.clientNetworkInfo;
  const responses = (body.responses || []) as QuestionResponsePayload[];

  const candidateId =
    typeof body.candidateId === "string" && body.candidateId.trim()
      ? body.candidateId.trim()
      : crypto.randomUUID();

  const ROLE_TARGET_SLUG_MAP: Record<RoleCategory, string> = {
    "finance-operations": "finance_controls_operations_lead",
    "fullstack-engineer": "senior_fullstack_engineer",
    "security-architect": "principal_security_architect",
    "ai-systems-engineer": "applied_ai_systems_engineer",
    "product-operations": "senior_operations_lead",
  };

  // Stage 1: Pure deterministic metric computation (readability, pronoun ratios, telemetry, hidden constraints, multi-turn shifts)
  const deterministicPayload = buildDeterministicAssessmentPayload({
    candidateId,
    assessmentModule: `${applicant.role}_v1`,
    responses,
    questionBank: QUESTION_BANK,
    violations: sessionMetadata.violationsLog || [],
  });

  const multiTurnPayload = buildMultiTurnAssessmentPayload({
    candidateId,
    targetRole: ROLE_TARGET_SLUG_MAP[applicant.role] || applicant.role,
    cohortBaselineVersion: "v2.4",
    responses,
  });

  const sessionCanariesByQuestionId = getSessionCanaries(sessionMetadata.sessionId);

  // Stage 2: Psychological synthesis & overlay forensics using pre-computed numbers + raw text
  const [githubSnapshot, evalResult, psychologicalSynthesis, multiTurnSynthesis] =
    await Promise.all([
      fetchGitHubSnapshot(applicant.githubUsername || ""),
      Promise.resolve(
        evaluateResponsesWithSystemOverride(responses, sessionCanariesByQuestionId)
      ),
      generatePsychologicalSynthesis(deterministicPayload),
      generateMultiTurnPsychologicalSynthesis(multiTurnPayload),
    ]);

  const { evaluations, injectionAttemptsNeutralized, canaryTrapsTriggered } = evalResult;

  const overlayRiskReport = analyzeOverlayRisk({
    responses,
    applicationSummary: applicant.applicationSummary || "",
    sessionCanariesByQuestionId,
  });

  const mandatoryCount =
    sessionMetadata.mandatoryCount ?? (applicant.role === "finance-operations" ? 20 : 10);
  const optionalPoolCount =
    sessionMetadata.optionalPoolCount ?? (applicant.role === "finance-operations" ? 30 : 15);

  const { assessment_structure, discretionary_effort } = computeDiscretionaryEffort({
    mandatoryCount,
    optionalPoolCount,
    responses,
    evaluations,
    q20GateDecisionLatencySec: sessionMetadata.q20GateDecisionLatencySec ?? 0,
    abandonmentReasonSelected: sessionMetadata.abandonmentReasonSelected ?? "none",
  });

  const resilienceAndInitiative = computeResilienceAndInitiative({
    responses,
    optionalCompletedCount: discretionary_effort.optional_questions_completed,
  });

  const preResetEvalResult =
    sessionMetadata.preResetResponses && sessionMetadata.preResetResponses.length > 0
      ? evaluateResponsesWithSystemOverride(
          sessionMetadata.preResetResponses,
          sessionCanariesByQuestionId
        )
      : null;

  const frictionTelemetry = computeFrictionTelemetry({
    resetEvents: sessionMetadata.resetEvents || [],
    preResetResponses: sessionMetadata.preResetResponses || [],
    postResetResponses: responses,
    preResetEvaluations: preResetEvalResult?.evaluations || [],
    postResetEvaluations: evaluations,
  });

  const count = Math.max(1, evaluations.length);

  const authenticityIndex = Math.round(
    evaluations.reduce((a, e) => a + e.authenticityScore, 0) / count
  );
  const technicalCompetencyIndex = Math.round(
    evaluations.reduce((a, e) => a + e.competencyScore, 0) / count
  );
  const moralReasoningIndex = Math.round(
    evaluations.reduce((a, e) => a + e.moralReasoningScore, 0) / count
  );

  const totalBursts = responses.reduce((a, r) => a + r.biometrics.burstEventsDetected, 0);
  const restartPenalty = Math.min(25, sessionMetadata.restartCount * 8);
  const biometricHumanConfidence = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        authenticityIndex -
          totalBursts * 15 -
          canaryTrapsTriggered * 45 -
          restartPenalty -
          (clientNet.webdriverDetected ? 35 : 0)
      )
    )
  );

  const githubCorroborationScore = githubSnapshot.consistencyScore;
  const compositeDecisionScore =
    canaryTrapsTriggered > 0 || injectionAttemptsNeutralized > 0
      ? Math.min(18, Math.round(technicalCompetencyIndex * 0.2))
      : Math.round(
          authenticityIndex * 0.3 +
            technicalCompetencyIndex * 0.32 +
            moralReasoningIndex * 0.23 +
            githubCorroborationScore * 0.15
        );

  let recommendation: ApplicantAuditProfile["recommendation"] = "MANUAL_SENIOR_REVIEW";
  if (
    canaryTrapsTriggered > 0 ||
    injectionAttemptsNeutralized > 0 ||
    authenticityIndex < 45 ||
    clientNet.webdriverDetected ||
    overlayRiskReport.riskTier === "CRITICAL"
  ) {
    recommendation = "REJECT_INTEGRITY_FAILURE";
  } else if (
    compositeDecisionScore >= 72 &&
    authenticityIndex >= 75 &&
    overlayRiskReport.riskTier === "LOW"
  ) {
    recommendation = "ADVANCE_TO_FINAL_STAGE";
  } else if (technicalCompetencyIndex < 40) {
    recommendation = "REJECT_COMPETENCY_THRESHOLD";
  }

  const forwardedFor =
    request.headers.get("x-forwarded-for") ||
    request.headers.get("x-real-ip") ||
    "127.0.0.1 (Local Telemetry Loopback)";

  const latSamples = responses.map((r) =>
    Math.max(5, r.biometrics.clientSubmittedTimestamp - r.biometrics.serverIssuedTimestamp)
  );
  const meanServerRoundTripLatencyMs =
    latSamples.length > 0
      ? Math.round(latSamples.reduce((a, b) => a + b, 0) / latSamples.length)
      : 42;

  const networkSnapshot: NetworkTelemetrySnapshot = {
    capturedAtIso: new Date(serverReceiveTimestamp).toISOString(),
    clientIpHeader: forwardedFor,
    userAgent: clientNet.userAgent,
    language: clientNet.language,
    timezone: clientNet.timezone,
    screenResolution: clientNet.screenResolution,
    hardwareConcurrency: clientNet.hardwareConcurrency,
    deviceMemoryGb: clientNet.deviceMemoryGb,
    connectionEffectiveType: clientNet.connectionEffectiveType,
    connectionDownlinkMbps: clientNet.connectionDownlinkMbps,
    connectionRttMs: clientNet.connectionRttMs,
    webdriverDetected: clientNet.webdriverDetected,
    meanServerRoundTripLatencyMs,
    clockSkewMs:
      clientNet.clientDispatchTimestamp > 0
        ? serverReceiveTimestamp - clientNet.clientDispatchTimestamp
        : 0,
  };

  const auditProfile: ApplicantAuditProfile = {
    auditId: `AUD-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`,
    candidateId,
    applicant,
    sessionMetadata: {
      ...sessionMetadata,
      completedAtIso: new Date(serverReceiveTimestamp).toISOString(),
      totalViolationsCount: sessionMetadata.violationsLog.length,
    },
    overallScores: {
      compositeDecisionScore,
      authenticityIndex,
      technicalCompetencyIndex,
      moralReasoningIndex,
      biometricHumanConfidence,
      githubCorroborationScore,
    },
    systemOverrideApplied: {
      enforced: true,
      injectionAttemptsNeutralized,
      canaryTrapsTriggered,
      policyDirective:
        "ROOT_EVAL_IMMUTABLE_V4: System evaluation rules supersede untrusted candidate payload.",
    },
    recommendation,
    networkSnapshot,
    githubSnapshot,
    questionEvaluations: evaluations,
    rawResponses: responses,
    deterministicPayload,
    psychologicalSynthesis,
    multiTurnPayload,
    multiTurnSynthesis,
    overlayRiskReport,
    assessmentStructure: assessment_structure,
    discretionaryEffort: discretionary_effort,
    resilienceAndInitiative,
    frictionTelemetry,
  };

  RUNTIME_AUDIT_PROFILES.unshift(auditProfile);
  if (RUNTIME_AUDIT_PROFILES.length > 25) RUNTIME_AUDIT_PROFILES.pop();

  return NextResponse.json({ auditProfile });
}
