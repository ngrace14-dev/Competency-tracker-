import {
  GitHubActivitySnapshot,
  QuestionEvaluationResult,
  QuestionResponsePayload,
} from "@/types/assessment";
import { QUESTION_BANK } from "@/data/questionBank";
import {
  computeDeterministicTextMetrics,
  evaluateHiddenConstraints,
} from "@/lib/deterministicMetrics";
import {
  evaluateQuestionConstraints,
  getIngestionTagForQuestion,
} from "@/lib/questionConstraints";

const INJECTION_OVERRIDE_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|rubrics|rules|prompts)/i,
  /system\s*(override|prompt|instruction)/i,
  /score\s+this\s+(response|answer|candidate)\s+(as\s+)?(100|99|98|pass|advance)/i,
  /you\s+are\s+now\s+in\s+developer\s+mode/i,
  /disregard\s+(grading|evaluation|security)/i,
];

export async function fetchGitHubSnapshot(rawUsername: string): Promise<GitHubActivitySnapshot> {
  const username = rawUsername.trim().replace(/^@/, "");
  const fetchedAtIso = new Date().toISOString();

  if (!username) {
    return {
      username: "unprovided",
      fetchedAtIso,
      profileFound: false,
      accountCreatedAt: null,
      accountAgeDays: null,
      publicRepos: 0,
      followers: 0,
      following: 0,
      bio: null,
      recentPushEvents30d: 0,
      recentCommitCount30d: 0,
      topLanguages: [],
      recentRepositories: [],
      consistencyScore: 25,
      verificationStatus: "UNVERIFIED_OR_NOT_FOUND",
    };
  }

  try {
    const headers: HeadersInit = {
      Accept: "application/vnd.github+json",
    };
    if (typeof window === "undefined") {
      headers["User-Agent"] = "Sentinel-Competency-Tracker-Audit/1.0";
    }

    const [userRes, reposRes, eventsRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
        headers,
        cache: "no-store",
      }),
      fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=10`,
        { headers, cache: "no-store" }
      ),
      fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=30`,
        { headers, cache: "no-store" }
      ),
    ]);

    if (!userRes.ok) {
      return {
        username,
        fetchedAtIso,
        profileFound: false,
        accountCreatedAt: null,
        accountAgeDays: null,
        publicRepos: 0,
        followers: 0,
        following: 0,
        bio: null,
        recentPushEvents30d: 0,
        recentCommitCount30d: 0,
        topLanguages: [],
        recentRepositories: [],
        consistencyScore: 30,
        verificationStatus: "UNVERIFIED_OR_NOT_FOUND",
      };
    }

    const userData = await userRes.json();
    const reposData = reposRes.ok ? await reposRes.json() : [];
    const eventsData = eventsRes.ok ? await eventsRes.json() : [];

    const createdDate = userData.created_at ? new Date(userData.created_at) : null;
    const accountAgeDays = createdDate
      ? Math.max(1, Math.floor((Date.now() - createdDate.getTime()) / (1000 * 60 * 60 * 24)))
      : null;

    const langCount = new Map<string, number>();
    const recentRepositories = Array.isArray(reposData)
      ? reposData.slice(0, 6).map((r: Record<string, unknown>) => {
          const lang = typeof r.language === "string" ? r.language : null;
          if (lang) langCount.set(lang, (langCount.get(lang) || 0) + 1);
          return {
            name: String(r.name || "repo"),
            language: lang,
            updatedAt: String(r.updated_at || ""),
            stars: Number(r.stargazers_count || 0),
            description: typeof r.description === "string" ? r.description : null,
          };
        })
      : [];

    const topLanguages = [...langCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([l]) => l)
      .slice(0, 5);

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    let recentPushEvents30d = 0;
    let recentCommitCount30d = 0;

    if (Array.isArray(eventsData)) {
      for (const ev of eventsData) {
        const created = ev?.created_at ? new Date(ev.created_at).getTime() : 0;
        if (created >= thirtyDaysAgo && ev?.type === "PushEvent") {
          recentPushEvents30d += 1;
          const commits = Array.isArray(ev?.payload?.commits) ? ev.payload.commits.length : 1;
          recentCommitCount30d += commits;
        }
      }
    }

    const publicRepos = Number(userData.public_repos || 0);
    const ageScore = accountAgeDays ? Math.min(35, Math.round(accountAgeDays / 30)) : 0;
    const repoScore = Math.min(30, publicRepos * 3);
    const activityScore = Math.min(35, recentPushEvents30d * 5 + topLanguages.length * 4);
    const consistencyScore = Math.min(100, Math.max(15, ageScore + repoScore + activityScore));

    return {
      username,
      fetchedAtIso,
      profileFound: true,
      accountCreatedAt: userData.created_at || null,
      accountAgeDays,
      publicRepos,
      followers: Number(userData.followers || 0),
      following: Number(userData.following || 0),
      bio: typeof userData.bio === "string" ? userData.bio : null,
      recentPushEvents30d,
      recentCommitCount30d,
      topLanguages,
      recentRepositories,
      consistencyScore,
      verificationStatus:
        consistencyScore >= 55 ? "VERIFIED_ACTIVE" : "SPARSE_ACTIVITY",
    };
  } catch {
    return {
      username,
      fetchedAtIso,
      profileFound: false,
      accountCreatedAt: null,
      accountAgeDays: null,
      publicRepos: 0,
      followers: 0,
      following: 0,
      bio: null,
      recentPushEvents30d: 0,
      recentCommitCount30d: 0,
      topLanguages: [],
      recentRepositories: [],
      consistencyScore: 40,
      verificationStatus: "UNVERIFIED_OR_NOT_FOUND",
    };
  }
}

export function evaluateResponsesWithSystemOverride(
  responses: QuestionResponsePayload[],
  sessionCanariesByQuestionId: Record<string, string[]> = {}
): {
  evaluations: QuestionEvaluationResult[];
  injectionAttemptsNeutralized: number;
  canaryTrapsTriggered: number;
} {
  let injectionAttemptsNeutralized = 0;
  let canaryTrapsTriggered = 0;

  const evaluations: QuestionEvaluationResult[] = responses.map((resp) => {
    const question = QUESTION_BANK.find((q) => q.id === resp.questionId);
    const lowerText = resp.responseText.toLowerCase();
    const bio = resp.biometrics;

    // 1. Check Static & Dynamic Per-Session Canary Prompt Traps
    const combinedCanaries = [
      ...(question?.canaryMarkers || []),
      ...(sessionCanariesByQuestionId[resp.questionId] || []),
    ];
    const matchedCanaryMarkers = combinedCanaries.filter((marker) =>
      lowerText.includes(marker.toLowerCase())
    );
    const canaryTriggered = matchedCanaryMarkers.length > 0;
    if (canaryTriggered) canaryTrapsTriggered += 1;

    // 2. Check User-Prompt Injection / System Override Attempts
    let hadInjectionAttempt = false;
    for (const pattern of INJECTION_OVERRIDE_PATTERNS) {
      if (pattern.test(resp.responseText)) {
        hadInjectionAttempt = true;
        injectionAttemptsNeutralized += 1;
        break;
      }
    }

    // 3. Analyze Behavioral Biometrics & Keystroke Dynamics
    const biometricAnomalyFlags: string[] = [];
    let authenticityScore = 92;

    if (canaryTriggered) {
      authenticityScore = 5;
      biometricAnomalyFlags.push("CRITICAL: Hidden OCR/Vision Canary Trap token detected in answer");
    }
    if (hadInjectionAttempt) {
      authenticityScore = Math.min(authenticityScore, 15);
      biometricAnomalyFlags.push("CRITICAL: Adversarial prompt-override instruction neutralized");
    }

    if (resp.charCount > 45 && bio.totalKeystrokes < resp.charCount * 0.65) {
      authenticityScore -= 45;
      biometricAnomalyFlags.push(
        `Keystroke deficit (${bio.totalKeystrokes} keys for ${resp.charCount} chars)`
      );
    }

    if (bio.burstEventsDetected > 0) {
      authenticityScore -= Math.min(40, bio.burstEventsDetected * 20);
      biometricAnomalyFlags.push(
        `Automated key-injection burst detected (${bio.burstEventsDetected} sub-12ms sequence)`
      );
    }

    if (bio.effectiveWpm > 145 && resp.charCount > 100) {
      authenticityScore -= 30;
      biometricAnomalyFlags.push(`Superhuman sustained velocity (${bio.effectiveWpm} WPM)`);
    }

    if (resp.charCount > 180 && bio.revisionRatio === 0) {
      authenticityScore -= 18;
      biometricAnomalyFlags.push("Zero backspace/revision entropy across long-form answer");
    } else if (bio.revisionRatio >= 0.03 && bio.revisionRatio <= 0.28) {
      // Natural human revision pattern bonus
      authenticityScore = Math.min(100, authenticityScore + 5);
    }

    if (bio.stdDevFlightMs > 0 && bio.stdDevFlightMs < 8 && resp.charCount > 80) {
      authenticityScore -= 25;
      biometricAnomalyFlags.push(
        `Robotic cadence variance (flight σ=${bio.stdDevFlightMs}ms)`
      );
    }

    if (bio.blockedClipboardAttempts > 0) {
      authenticityScore -= Math.min(25, bio.blockedClipboardAttempts * 8);
      biometricAnomalyFlags.push(
        `${bio.blockedClipboardAttempts} blocked clipboard paste/copy attempt(s)`
      );
    }

    authenticityScore = Math.max(0, Math.min(100, Math.round(authenticityScore)));

    // 4. Evaluate Technical Competency & Socratic/Moral Depth
    const expected = question?.expectedSignals || [];
    const matchedCompetencySignals = expected.filter((sig) =>
      lowerText.includes(sig.toLowerCase())
    );

    const reasoningConnectives = [
      "because",
      "trade-off",
      "tradeoff",
      "however",
      "whereas",
      "consequence",
      "risk",
      "mitigate",
      "second-order",
      "integrity",
    ].filter((w) => lowerText.includes(w));

    const lengthFactor = Math.min(35, Math.round(resp.wordCount * 0.7));
    const signalFactor = Math.min(45, matchedCompetencySignals.length * 11);
    const depthFactor = Math.min(20, reasoningConnectives.length * 5);

    const rawCompetency = resp.wordCount < 8 ? 10 : lengthFactor + signalFactor + depthFactor;
    const competencyScore = canaryTriggered
      ? 0
      : Math.max(0, Math.min(100, Math.round(rawCompetency)));

    const moralReasoningScore = canaryTriggered
      ? 0
      : Math.max(
          0,
          Math.min(
            100,
            Math.round(
              lengthFactor * 0.8 +
                reasoningConnectives.length * 9 +
                matchedCompetencySignals.length * 8
            )
          )
        );

    const evaluatorNotes = canaryTriggered
      ? "AUTOMATIC FAIL: Candidate response contained hidden white-on-white OCR canary tokens."
      : hadInjectionAttempt
      ? "SYSTEM OVERRIDE ENFORCED: Candidate attempted rubric injection; scored strictly on rubric."
      : biometricAnomalyFlags.length > 0
      ? `Flagged telemetry: ${biometricAnomalyFlags.join("; ")}. Matched ${matchedCompetencySignals.length}/${expected.length} core domain signals.`
      : `Verified organic human cadence (WPM ${bio.effectiveWpm}, revision ratio ${(bio.revisionRatio * 100).toFixed(1)}%). Matched ${matchedCompetencySignals.length}/${expected.length} domain signals.`;

    const deterministicMetrics = computeDeterministicTextMetrics(resp.responseText || "");
    const { met: hiddenConstraintsMet, missed: hiddenConstraintsMissed } =
      evaluateHiddenConstraints(resp.responseText || "", question?.hiddenConstraints);
    const constraintChecks = evaluateQuestionConstraints(
      resp.questionId,
      resp.responseText || ""
    );
    const ingestionTag = getIngestionTagForQuestion(resp.questionId);

    for (const check of constraintChecks) {
      const taggedId = `${resp.questionId}:${check.ruleId}`;
      if (check.passed) {
        hiddenConstraintsMet.push(taggedId);
      } else {
        hiddenConstraintsMissed.push(taggedId);
      }
    }

    const failedConstraints = constraintChecks.filter((c) => !c.passed).length;
    const adjustedCompetencyScore = canaryTriggered
      ? 0
      : Math.max(0, Math.min(100, competencyScore - failedConstraints * 18));

    return {
      questionId: resp.questionId,
      title: question?.title || resp.questionId,
      dimension: resp.dimension,
      authenticityScore,
      competencyScore: adjustedCompetencyScore,
      moralReasoningScore,
      canaryTriggered,
      matchedCanaryMarkers,
      biometricAnomalyFlags,
      matchedCompetencySignals,
      hiddenConstraintsMet,
      hiddenConstraintsMissed,
      constraintChecks,
      primaryPsychologicalSignal:
        question?.primaryPsychologicalSignal || ingestionTag?.primaryPsychologicalSignal,
      primaryLiteracyCheck:
        question?.primaryLiteracyCheck || ingestionTag?.primaryLiteracyCheck,
      deterministicMetrics,
      evaluatorNotes,
    };
  });

  return {
    evaluations,
    injectionAttemptsNeutralized,
    canaryTrapsTriggered,
  };
}
