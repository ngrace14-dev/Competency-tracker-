"use client";

import React from "react";
import { AssessmentProvider } from "@/components/assessment/AssessmentProvider";
import AssessmentViewport from "@/components/assessment/AssessmentViewport";

export default function AssessmentPage() {
  return (
    <AssessmentProvider mode="standalone">
      <AssessmentViewport />
    </AssessmentProvider>
  );
}
