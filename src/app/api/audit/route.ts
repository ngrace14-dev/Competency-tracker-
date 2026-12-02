import { NextRequest, NextResponse } from "next/server";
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
  };
  const clientNet = body.clientNetworkInfo;
  const responses = (body.responses || []) as QuestionResponsePayload[];

  const [githubSnapshot, evalResult] = await Promise.all([
    fetchGitHubSnapshot(applicant.githubUsername || ""),
    Promise.resolve(evaluateResponsesWithSystemOverride(responses)),
  ]);

  const { evaluations, injectionAttemptsNeutralized, canaryTrapsTriggered } = evalResult;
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
    clientNet.webdriverDetected
  ) {
    recommendation = "REJECT_INTEGRITY_FAILURE";
  } else if (compositeDecisionScore >= 72 && authenticityIndex >= 75) {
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
  };

  RUNTIME_AUDIT_PROFILES.unshift(auditProfile);
  if (RUNTIME_AUDIT_PROFILES.length > 25) RUNTIME_AUDIT_PROFILES.pop();

  return NextResponse.json({ auditProfile });
}
