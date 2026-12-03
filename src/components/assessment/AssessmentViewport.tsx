"use client";

import React from "react";
import { useAssessment } from "./AssessmentProvider";
import AssessmentHeader from "./AssessmentHeader";
import AssessmentCard from "./AssessmentCard";
import AssessmentModalManager from "./AssessmentModalManager";
import TelemetryInspectorModal from "./TelemetryInspectorModal";

export default function AssessmentViewport() {
  const { telemetryHandlers } = useAssessment();

  return (
    <div
      onCopy={(e) => {
        e.preventDefault();
        telemetryHandlers.handleBlockedCopy("DOM onCopy event blocked");
      }}
      onCut={(e) => {
        e.preventDefault();
        telemetryHandlers.handleBlockedCut("DOM onCut event blocked");
      }}
      onPaste={(e) => {
        e.preventDefault();
        telemetryHandlers.handleBlockedPaste("DOM onPaste event blocked");
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        telemetryHandlers.handleBlockedContextMenu();
      }}
      onDragStart={(e) => {
        e.preventDefault();
        telemetryHandlers.handleBlockedDrop();
      }}
      onDrop={(e) => {
        e.preventDefault();
        telemetryHandlers.handleBlockedDrop();
      }}
      className="flex min-h-screen flex-col bg-slate-950 text-slate-100"
    >
      <AssessmentHeader />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <AssessmentCard />

        <footer className="space-y-1 text-center text-xs text-slate-500">
          <p>
            Leaving this browser tab or window for more than 1.5 seconds automatically resets
            your session with newly generated isomorphic prompts.
          </p>
          <p className="font-mono text-[11px] text-slate-600">
            Use &quot;Simulate Tab-Blur Reset&quot; or switch tabs to test dynamic
            stratified regeneration.
          </p>
        </footer>
      </main>

      <AssessmentModalManager />
      <TelemetryInspectorModal />
    </div>
  );
}
