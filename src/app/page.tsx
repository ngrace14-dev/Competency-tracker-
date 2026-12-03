"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { ApplicantAuditProfile, RoleCategory } from "@/types/assessment";
import { ROLE_LABELS } from "@/data/questionBank";
import {
  createClientQuestionSession,
  loadStoredAuditProfiles,
  saveAuditProfile,
} from "@/lib/clientAssessmentEngine";
import SecureAssessmentLayout from "@/components/SecureAssessmentLayout";
import AuditProfileDashboard from "@/components/AuditProfileDashboard";
import {
  AssessmentProvider,
  type InitialSessionBundle,
} from "@/components/assessment/AssessmentProvider";
import AssessmentViewport from "@/components/assessment/AssessmentViewport";
import { Shield, ArrowRight, Sparkles } from "lucide-react";

type FlowStage = "APPLICATION_INTAKE" | "PROCTORED_ASSESSMENT" | "AUDIT_PROFILE";

export default function HomePage() {
  const [stage, setStage] = useState<FlowStage>("APPLICATION_INTAKE");

  // Applicant Form State
  const [fullName, setFullName] = useState("Elena Vance");
  const [email, setEmail] = useState("elena.vance@distributed-labs.io");
  const [role, setRole] = useState<RoleCategory>("finance-operations");
  const [githubUsername, setGithubUsername] = useState("torvalds");
  const [yearsExperience, setYearsExperience] = useState(7);
  const [applicationSummary, setApplicationSummary] = useState(
    "Led distributed ledger consensus & high-throughput payment pipelines in Go/Node/PostgreSQL."
  );

  const [initialSessionData, setInitialSessionData] =
    useState<InitialSessionBundle | null>(null);
  const [isStartingSession, setIsStartingSession] = useState(false);

  // Completed Audit Profiles
  const [activeAuditProfile, setActiveAuditProfile] =
    useState<ApplicantAuditProfile | null>(null);
  const [allAuditProfiles, setAllAuditProfiles] = useState<ApplicantAuditProfile[]>([]);

  useEffect(() => {
    const stored = loadStoredAuditProfiles();
    if (stored.length > 0) {
      setAllAuditProfiles(stored);
      setActiveAuditProfile(stored[0]);
    }
  }, []);

  const handleStartAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    setIsStartingSession(true);
    try {
      const data = createClientQuestionSession({ role, attemptNumber: 1 });
      setInitialSessionData({
        sessionId: data.sessionId,
        serverIssuedTimestamp: data.serverIssuedTimestamp,
        questions: data.questions || [],
        optionalPool: data.optionalPool || [],
      });
      setStage("PROCTORED_ASSESSMENT");
    } finally {
      setIsStartingSession(false);
    }
  };

  if (stage === "PROCTORED_ASSESSMENT" && initialSessionData) {
    return (
      <AssessmentProvider
        mode="integrated"
        initialApplicant={{
          fullName,
          email,
          role,
          githubUsername,
          yearsExperience,
          applicationSummary,
        }}
        initialSessionData={initialSessionData}
        onAuditCompleted={(profile) => {
          const updated = saveAuditProfile(profile);
          setActiveAuditProfile(profile);
          setAllAuditProfiles(updated);
          setStage("AUDIT_PROFILE");
        }}
        onExitToIntake={() => setStage("APPLICATION_INTAKE")}
      >
        <AssessmentViewport />
      </AssessmentProvider>
    );
  }

  return (
    <SecureAssessmentLayout
      isActiveAssessment={false}
      sessionId={initialSessionData?.sessionId || ""}
      restartCount={0}
      violations={[]}
      onViolation={() => {}}
    >
      {stage === "APPLICATION_INTAKE" && (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 sm:p-8 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>STEP 1 → DIRECT ROUTING TO PROCTORED AI ASSESSMENT</span>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Candidate Application & Telemetry Intake
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Upon submitting your application details below, you will be routed
              immediately into a role-specific proctored Socratic &amp; technical competency
              environment (20 sequential questions across 4 modules for Finance &amp; Internal
              Controls, or 10 questions for Engineering/Product tracks).
            </p>

            <form onSubmit={handleStartAssessment} className="mt-6 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Applicant Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Work / Contact Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Target Position Role *
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as RoleCategory)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  >
                    {(Object.keys(ROLE_LABELS) as RoleCategory[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r].title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    GitHub Username (Live Audit Snapshot) *
                  </label>
                  <input
                    type="text"
                    required
                    value={githubUsername}
                    onChange={(e) => setGithubUsername(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-purple-300 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>


              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Years Experience *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={45}
                    required
                    value={yearsExperience}
                    onChange={(e) => setYearsExperience(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-mono text-xs uppercase text-slate-300">
                    Production Systems Summary *
                  </label>
                  <input
                    type="text"
                    required
                    value={applicationSummary}
                    onChange={(e) => setApplicationSummary(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isStartingSession}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  <span>
                    {isStartingSession
                      ? "Generating Stratified Question Bank..."
                      : "Complete Application & Enter Proctored Assessment"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
              <h2 className="flex items-center gap-2 font-mono text-sm font-bold uppercase text-cyan-400">
                <Shield className="h-4 w-4" />
                <span>Active Proctoring & Telemetry Protocols</span>
              </h2>
              <div className="mt-4 space-y-3.5 text-xs text-slate-300">
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="font-semibold text-white">
                    1. Clipboard & Screen-Reader Lockdown
                  </div>
                  <p className="mt-1 text-slate-400">
                    Copy, cut, paste, context menus, drag-and-drop, and text selection are
                    blocked at the DOM & keyboard shortcut level.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="font-semibold text-amber-300">
                    2. 1.5s Grace Buffer &amp; Stratified Isomorphic Reset
                  </div>
                  <p className="mt-1 text-slate-400">
                    Leaving the browser tab or window for more than 1.5 seconds purges the
                    attempt and loads a fresh stratified replacement question bank.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="font-semibold text-emerald-300">
                    3. Behavioral Biometrics &amp; White-on-White Prompt Traps
                  </div>
                  <p className="mt-1 text-slate-400">
                    Captures dwell/flight keystroke cadence, revision ratios, live constraint
                    checks, and embeds zero-opacity OCR canary directives.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="font-semibold text-purple-300">
                    4. Per-User Audit Profile (Network + GitHub Snapshot)
                  </div>
                  <p className="mt-1 text-slate-400">
                    Upon submission, queries live GitHub API activity and combines it with
                    transport RTT, clock skew, and Socratic moral/competency scores.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <Link
                  href="/assessment"
                  className="block w-full rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-4 py-2.5 text-center font-mono text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/20"
                >
                  Open Standalone Assessment Viewport (/assessment) →
                </Link>

                {allAuditProfiles.length > 0 && (
                  <button
                    onClick={() => setStage("AUDIT_PROFILE")}
                    className="w-full rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 font-mono text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
                  >
                    View Completed Audit Profiles ({allAuditProfiles.length}) →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {stage === "AUDIT_PROFILE" && activeAuditProfile && (
        <AuditProfileDashboard
          profile={activeAuditProfile}
          allProfiles={allAuditProfiles}
          onSelectProfile={(p) => setActiveAuditProfile(p)}
          onStartNewApplicant={() => setStage("APPLICATION_INTAKE")}
        />
      )}
    </SecureAssessmentLayout>
  );
}
