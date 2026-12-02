import { NextRequest, NextResponse } from "next/server";
import { selectQuestionsForRole } from "@/data/questionBank";
import { RoleCategory } from "@/types/assessment";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const roleParam = (searchParams.get("role") || "fullstack-engineer") as RoleCategory;

  const validRoles: RoleCategory[] = [
    "fullstack-engineer",
    "security-architect",
    "ai-systems-engineer",
    "product-operations",
  ];

  const role: RoleCategory = validRoles.includes(roleParam)
    ? roleParam
    : "fullstack-engineer";

  const questions = selectQuestionsForRole(role, 10);

  return NextResponse.json({
    sessionId: `SES-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .substring(2, 7)
      .toUpperCase()}`,
    serverIssuedTimestamp: Date.now(),
    role,
    questionCount: questions.length,
    questions,
  });
}
