"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AssessmentProvider } from "@/components/assessment/AssessmentProvider";
import AssessmentViewport from "@/components/assessment/AssessmentViewport";
import AuditProfileDashboard from "@/components/AuditProfileDashboard";
import { loadStoredAuditProfiles } from "@/lib/clientAssessmentEngine";
import type { ApplicantAuditProfile } from "@/types/assessment";

export default function AssessmentPage() {
  const [completedProfile, setCompletedProfile] =
    useState<ApplicantAuditProfile | null>(null);
  const [allProfiles, setAllProfiles] = useState<ApplicantAuditProfile[]>([]);
  const [resetCounter, setResetCounter] = useState(0);

  if (completedProfile) {
    return (
      <div className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100 sm:px-6">
        <div className="mx-auto max-w-7xl space-y-6">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="font-mono text-xs text-indigo-300 transition hover:text-indigo-200"
            >
              ← Return to Candidate Intake
            </Link>
          </div>
          <AuditProfileDashboard
            profile={completedProfile}
            allProfiles={allProfiles}
            onSelectProfile={(p) => setCompletedProfile(p)}
            onStartNewApplicant={() => {
              setCompletedProfile(null);
              setResetCounter((c) => c + 1);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <AssessmentProvider
      key={resetCounter}
      mode="standalone"
      onAuditCompleted={(profile) => {
        setAllProfiles(loadStoredAuditProfiles());
        setCompletedProfile(profile);
      }}
    >
      <AssessmentViewport />
    </AssessmentProvider>
  );
}
