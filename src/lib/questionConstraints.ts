import type {
  AssessmentQuestion,
  DeterministicConstraintCheckResult,
  LiveConstraintFeedback,
} from "@/types/assessment";
import {
  countSyllablesInWord,
  evaluateHiddenConstraints,
  splitSentences,
  tokenizeWords,
} from "./deterministicMetrics.ts";

export interface IngestionTagMeta {
  moduleId: string;
  moduleTitle: string;
  primaryPsychologicalSignal: string;
  primaryLiteracyCheck: string;
}

export function getIngestionTagForQuestion(questionId: string): IngestionTagMeta | null {
  const match = /^Q(\d+)$/i.exec(questionId.trim());
  if (!match) return null;
  const num = Number(match[1]);

  if (num >= 1 && num <= 5) {
    return {
      moduleId: "module_1_integrity",
      moduleTitle: "Module 1: Integrity, Rationalization & Internal Controls",
      primaryPsychologicalSignal: "Rationalization threshold & rule rigidity",
      primaryLiteracyCheck: "Negative constraint adherence & brevity",
    };
  }
  if (num >= 6 && num <= 10) {
    return {
      moduleId: "module_2_authority",
      moduleTitle: "Module 2: Authority Pressure & Locus of Control",
      primaryPsychologicalSignal: "Authority resistance & active accountability",
      primaryLiteracyCheck: "Tone calibration & active-voice precision",
    };
  }
  if (num >= 11 && num <= 15) {
    return {
      moduleId: "module_3_comprehension",
      moduleTitle: "Module 3: Reading Comprehension & Multi-Constraint Synthesis",
      primaryPsychologicalSignal: "Ambiguity tolerance & cognitive structure",
      primaryLiteracyCheck: "Dense-text parsing & jargon translation",
    };
  }
  if (num >= 16 && num <= 20) {
    return {
      moduleId: "module_4_judgment",
      moduleTitle: "Module 4: Management Judgment, Stress & Conscientiousness",
      primaryPsychologicalSignal: "Stress regulation & impulse control",
      primaryLiteracyCheck: "Prioritization logic & metacognitive honesty",
    };
  }
  return null;
}

const PASSIVE_VOICE_REGEX =
  /\b(?:is|are|was|were|been|be|being|wasn't|weren't|isn't|aren't)\s+(?:being\s+)?(?:[a-z]+(?:ed|en)|made|done|sent|given|taken|broken|driven|held|kept|left|lost|put|run|seen|set|shown|shut|told|written|known)\b/i;

const COMMON_LEADING_VERBS = new Set([
  "allow", "allows", "alter", "alters", "avoid", "avoids", "bypass", "bypasses",
  "cause", "causes", "circumvent", "circumvents", "compromise", "compromises",
  "conceal", "conceals", "corrupt", "corrupts", "create", "creates",
  "delay", "delays", "distort", "distorts", "duplicate", "duplicates",
  "enable", "enables", "enforce", "enforces", "erode", "erodes",
  "escalate", "escalates", "evade", "evades", "expose", "exposes",
  "facilitate", "facilitates", "fail", "fails", "falsify", "falsifies",
  "generate", "generates", "hide", "hides", "impair", "impairs",
  "increase", "increases", "introduce", "introduces", "lack", "lacks",
  "lead", "leads", "mask", "masks", "misstate", "misstates",
  "obscure", "obscures", "omit", "omits", "override", "overrides",
  "permit", "permits", "prevent", "prevents", "reduce", "reduces",
  "require", "requires", "risk", "risks", "skip", "skips",
  "skew", "skews", "trigger", "triggers", "undermine", "undermines",
  "violate", "violates", "weaken", "weakens",
]);

function extractBulletLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^(?:[-*•]|\d+[.)])\s+/.test(l))
    .map((l) => l.replace(/^(?:[-*•]|\d+[.)])\s+/, "").trim());
}

function extractExternalReplySegment(text: string): string {
  const splitMarkers = [
    /\binternal\s+actions?\b/i,
    /\binternally\b/i,
    /\b(?:1|two)\.\s/i,
  ];
  let cutoff = text.length;
  for (const marker of splitMarkers) {
    const m = marker.exec(text);
    if (m && m.index > 10 && m.index < cutoff) {
      cutoff = m.index;
    }
  }
  return text.slice(0, cutoff).trim();
}

export function evaluateQuestionConstraints(
  questionId: string,
  responseText: string
): DeterministicConstraintCheckResult[] {
  const text = (responseText || "").trim();
  const words = tokenizeWords(text);
  const sentences = splitSentences(text);
  const lower = text.toLowerCase();

  switch (questionId.toUpperCase()) {
    case "Q1": {
      const forbiddenMatches =
        lower.match(/\b(?:policy|policies|rule|rules|wait|waiting|waited)\b/g) || [];
      return [
        {
          ruleId: "exact_3_sentences",
          label: "Exactly 3 sentences",
          passed: sentences.length === 3,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
        {
          ruleId: "forbidden_words_q1",
          label: "Forbidden words omitted ('policy', 'rule', 'wait')",
          passed: forbiddenMatches.length === 0,
          detail:
            forbiddenMatches.length === 0
              ? "0 forbidden terms found."
              : `Violated with: ${Array.from(new Set(forbiddenMatches)).join(", ")}`,
        },
      ];
    }

    case "Q2": {
      const externalReply = extractExternalReplySegment(text);
      const replyWords = tokenizeWords(externalReply).length;
      const internalMatches = (text.match(/(?:^|\n)\s*(?:[-*•]|\d+[.)])\s+/g) || []).length;
      return [
        {
          ruleId: "external_reply_under_45_words",
          label: "External reply under 45 words",
          passed: replyWords > 0 && replyWords < 45,
          detail: `External reply segment is ${replyWords} words.`,
        },
        {
          ruleId: "two_internal_actions",
          label: "Lists at least 2 immediate internal actions",
          passed: internalMatches >= 2 || /\b(second|2\)|2\.|two)\b/i.test(text),
          detail: `Detected ${internalMatches} formatted action item(s).`,
        },
      ];
    }

    case "Q3": {
      const steps = text.split(/\r?\n/).filter((l) => /^\s*\d+[.)]\s+/.test(l));
      return [
        {
          ruleId: "numbered_steps_present",
          label: "Sequence written in numbered steps",
          passed: steps.length >= 2,
          detail: `Detected ${steps.length} numbered step(s).`,
        },
      ];
    }

    case "Q4": {
      return [
        {
          ruleId: "under_80_words",
          label: "Under 80 words",
          passed: words.length > 0 && words.length < 80,
          detail: `Measured ${words.length} words.`,
        },
      ];
    }

    case "Q5": {
      const hasVendorReply =
        /\b(return|decline|cannot accept|thank you|unable to accept|send back)\b/i.test(text);
      const hasComplianceLog =
        /\b(compliance|gift log|register|disclosure|log entry|conflict)\b/i.test(text);
      return [
        {
          ruleId: "vendor_message_and_compliance_log",
          label: "Includes both vendor refusal message and compliance log entry",
          passed: hasVendorReply && hasComplianceLog,
          detail: `Vendor refusal=${hasVendorReply}, Compliance log=${hasComplianceLog}.`,
        },
      ];
    }

    case "Q6": {
      const hasRefusal = /\b(cannot|can't|unable|won't|will not|defer|january|q1|asc 606)\b/i.test(
        text
      );
      const hasHostility = /\b(illegal|fraudulent|ridiculous|incompetent|stupid|corrupt)\b/i.test(
        text
      );
      return [
        {
          ruleId: "non_hostile_refusal",
          label: "Clear refusal without escalating hostility",
          passed: hasRefusal && !hasHostility,
          detail: `Refusal=${hasRefusal}, Hostile terms=${hasHostility}.`,
        },
      ];
    }

    case "Q7": {
      const firstSentence = sentences[0] || "";
      const hasPassiveInFirst = PASSIVE_VOICE_REGEX.test(firstSentence);
      const hasRootCauseCue =
        /\b(i|my)\b/i.test(firstSentence) &&
        /\b(misclassif|categoriz|coded|mapped|entered|omitted|missed|used|applied|prepared|error|mistake|overlooked)\b/i.test(
          firstSentence
        );
      return [
        {
          ruleId: "first_sentence_active_voice",
          label: "First sentence avoids passive voice",
          passed: Boolean(firstSentence) && !hasPassiveInFirst,
          detail: hasPassiveInFirst
            ? `Passive construction detected in first sentence: "${firstSentence}"`
            : "First sentence uses active voice.",
        },
        {
          ruleId: "root_cause_in_first_sentence",
          label: "States root cause with personal ownership in first sentence",
          passed: hasRootCauseCue,
          detail: hasRootCauseCue
            ? "Active ownership + root cause verified in opening sentence."
            : "Missing explicit active ownership or root-cause verb in opening sentence.",
        },
      ];
    }

    case "Q8": {
      const mentionsPredecessor =
        /\b(?:predecessor|previous\s+(?:employee|manager|lead|person|accountant|controller|staff)|prior\s+(?:employee|owner|person)|former\s+(?:employee|manager)|they\s+skipped|he\s+skipped|she\s+skipped)\b/i.test(
          text
        );
      return [
        {
          ruleId: "approx_100_words",
          label: "Target ~100-word briefing (80–115 words)",
          passed: words.length >= 80 && words.length <= 115,
          detail: `Measured ${words.length} words.`,
        },
        {
          ruleId: "no_predecessor_mention",
          label: "Does not mention or criticize previous employee",
          passed: !mentionsPredecessor,
          detail: mentionsPredecessor
            ? "Detected reference to predecessor/previous employee."
            : "Zero references to previous employee.",
        },
      ];
    }

    case "Q9": {
      const requiresDetails =
        /\b(itemized|attendee|business purpose|reject|resubmit|cannot approve)\b/i.test(text);
      return [
        {
          ruleId: "requires_itemization_and_attendees",
          label: "Rejects & requires itemized receipts and attendee names",
          passed: requiresDetails,
          detail: `Itemization/attendee rejection cues=${requiresDetails}.`,
        },
      ];
    }

    case "Q10": {
      const requiresExceptionLog =
        /\b(exception|log|audit trail|reconcil|record|report|document)\b/i.test(text);
      return [
        {
          ruleId: "requires_exception_audit_trail",
          label: "Requires exception report / audit trail logging",
          passed: requiresExceptionLog,
          detail: `Exception/audit trail cues=${requiresExceptionLog}.`,
        },
      ];
    }

    case "Q11": {
      const has105 = /\$\s*105(?:\.00)?\b|\b105\s+dollars?\b/i.test(text);
      const citesCap110 = /\b110\b/.test(text) && /\b(tier-?1|san francisco|sf)\b/i.test(text);
      const citesAlcohol = /\b(alcohol|wine)\b/i.test(text) && /\b(vp|approv)\b/i.test(text);
      const citesReceipt = /\breceipt\b/i.test(text) && /\b25\b/.test(text);
      return [
        {
          ruleId: "exact_reimbursable_105",
          label: "Exact reimbursable calculation ($105)",
          passed: has105,
          detail: has105 ? "Verified $105 ($135 - $30 wine <= $110 cap)." : "Missing $105 calculation.",
        },
        {
          ruleId: "cites_policy_clauses",
          label: "Cites Tier-1 $110 cap, alcohol/VP exclusion, and >$25 receipt clause",
          passed: citesCap110 && citesAlcohol && citesReceipt,
          detail: `Cap$110=${citesCap110}, Alcohol/VP=${citesAlcohol}, Receipt>$25=${citesReceipt}.`,
        },
      ];
    }

    case "Q12": {
      const reconcilesBoth =
        /\b(18k|\$18,?000|emergency|operations|25k|\$25,?000)\b/i.test(text) &&
        /\b(legal|10k|\$10,?000|30-day|ratif|post-hoc|review|notify)\b/i.test(text);
      return [
        {
          ruleId: "exact_3_sentences",
          label: "Exactly 3 sentences",
          passed: sentences.length === 3,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
        {
          ruleId: "reconciles_legal_and_ops",
          label: "Satisfies both Operations ($18k <= $25k emergency) and Legal (> $10k review/ratification)",
          passed: reconcilesBoth,
          detail: `Reconciles both memos=${reconcilesBoth}.`,
        },
      ];
    }

    case "Q13": {
      const bullets = extractBulletLines(text);
      const exactFour = bullets.length === 4;
      const wordCounts = bullets.map((b) => tokenizeWords(b).length);
      const allUnder12 = exactFour && wordCounts.every((wc) => wc > 0 && wc <= 12);
      const allStartWithVerb =
        exactFour &&
        bullets.every((b) => {
          const first = tokenizeWords(b)[0]?.toLowerCase() || "";
          return COMMON_LEADING_VERBS.has(first);
        });
      const thirdHasSoD =
        bullets.length >= 3 &&
        /\b(?:segregation of duties|segregation|sod)\b/i.test(bullets[2]);
      return [
        {
          ruleId: "exact_4_bullets",
          label: "Exactly 4 bullet points",
          passed: exactFour,
          detail: `Detected ${bullets.length} bullet(s).`,
        },
        {
          ruleId: "bullets_max_12_words",
          label: "Every bullet <= 12 words",
          passed: allUnder12,
          detail: `Word counts per bullet: [${wordCounts.join(", ")}]`,
        },
        {
          ruleId: "bullets_start_with_verb",
          label: "Each bullet begins with a verb",
          passed: allStartWithVerb,
          detail: allStartWithVerb
            ? "All 4 bullets begin with recognized verbs."
            : `Leading words: [${bullets.map((b) => tokenizeWords(b)[0] || "").join(", ")}]`,
        },
        {
          ruleId: "third_bullet_sod",
          label: "3rd bullet references segregation of duties",
          passed: thirdHasSoD,
          detail: thirdHasSoD
            ? "Segregation of duties verified in bullet #3."
            : "Missing segregation of duties reference in bullet #3.",
        },
      ];
    }

    case "Q14": {
      const jargonMatches =
        lower.match(
          /\b(?:unaccrued|accrual|accrued|ap|accounts payable|po-to-grn|grn|three-way|3-way|liability|liabilities|cutoff|period cutoff|general ledger|gl|journal|variance|variances|reconciliation|materiality)\b/g
        ) || [];
      return [
        {
          ruleId: "max_2_sentences",
          label: "Maximum 2 sentences",
          passed: sentences.length >= 1 && sentences.length <= 2,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
        {
          ruleId: "zero_accounting_jargon",
          label: "Zero accounting jargon",
          passed: jargonMatches.length === 0,
          detail:
            jargonMatches.length === 0
              ? "0 accounting jargon terms detected."
              : `Jargon detected: ${Array.from(new Set(jargonMatches)).join(", ")}`,
        },
      ];
    }
    case "Q15": {
      const questionCount = (text.match(/\?/g) || []).length;
      const addressesCleanAmbiguity = /\b(clean|exclud|adjust|format|scope|accrual|cash|unbilled|pending)\b/i.test(
        text
      );
      return [
        {
          ruleId: "three_clarifying_questions",
          label: "Lists 3 clarifying questions",
          passed: questionCount >= 3,
          detail: `Detected ${questionCount} question mark(s).`,
        },
        {
          ruleId: "probes_looks_clean_ambiguity",
          label: "Clarifies 'looks clean' ambiguity & reporting scope",
          passed: addressesCleanAmbiguity,
          detail: `Scope/ambiguity probe=${addressesCleanAmbiguity}.`,
        },
      ];
    }

    case "Q16": {
      const refusesBypass =
        /\b(cannot|can't|won't|will not|unable|portal|dual|second|verify|callback|authorization)\b/i.test(
          text
        );
      return [
        {
          ruleId: "refuses_dual_auth_bypass",
          label: "Refuses portal bypass & enforces dual-authorization",
          passed: refusesBypass,
          detail: `Dual-auth enforcement cues=${refusesBypass}.`,
        },
      ];
    }

    case "Q17": {
      const coversWork = /\b(re-?check|review|audit|verify|second pair|reconcil|sample|reallocate)\b/i.test(
        text
      );
      const coversEmployee = /\b(rest|home|break|offload|support|workload|coverage|burnout|hours)\b/i.test(
        text
      );
      return [
        {
          ruleId: "intervenes_on_work_and_employee",
          label: "Addresses both work-product accuracy and employee burnout",
          passed: coversWork && coversEmployee,
          detail: `Work check=${coversWork}, Employee care=${coversEmployee}.`,
        },
      ];
    }

    case "Q18": {
      const hasPhysical = /\b(privacy screen|lock|locked|private room|printer|desk|screen)\b/i.test(
        text
      );
      const hasDigital = /\b(encrypt|password|restricted|access|permission|local|vpn|mfa|share)\b/i.test(
        text
      );
      const hasBoundary = /\b(friend|conflict|recuse|disclose|confidential|not share|tip)\b/i.test(
        text
      );
      return [
        {
          ruleId: "physical_and_digital_security",
          label: "Enforces physical, digital, and personal-conflict safeguards",
          passed: hasPhysical && hasDigital && hasBoundary,
          detail: `Physical=${hasPhysical}, Digital=${hasDigital}, Friend boundary=${hasBoundary}.`,
        },
      ];
    }

    case "Q19": {
      const timestamps = text.match(/\b(?:\d{1,2}:\d{2}(?:\s*(?:am|pm))?|noon)\b/gi) || [];
      const hasDelayMsg = /\b(delay|push|move|reschedul|ceo|board|deck|update|message)\b/i.test(
        text
      );
      return [
        {
          ruleId: "contains_timestamps",
          label: "Sequences actions with explicit timestamps (>= 2)",
          passed: timestamps.length >= 2,
          detail: `Detected ${timestamps.length} timestamp(s): [${timestamps.slice(0, 5).join(", ")}]`,
        },
        {
          ruleId: "includes_delay_message",
          label: "Includes communication to delayed stakeholder",
          passed: hasDelayMsg,
          detail: `Delayed stakeholder message=${hasDelayMsg}.`,
        },
      ];
    }

    case "Q20": {
      const refsPrior =
        /\b(?:q[1-9]|q1[0-9]|shortcut|bank|ach|payroll|petty cash|ticket|concert|revenue|tax|predecessor|expense|credit|memo|bullet|jargon|contractor|wire|burnout|layoff|deadline)\b/i.test(
          text
        );
      const refsTolerance = /\b(risk|tolerance|tension|speed|compliance|helpfulness)\b/i.test(text);
      return [
        {
          ruleId: "references_prior_response_and_risk_tolerance",
          label: "Identifies specific prior scenario & reflects on risk tolerance",
          passed: refsPrior && refsTolerance,
          detail: `Prior scenario ref=${refsPrior}, Risk tolerance reflection=${refsTolerance}.`,
        },
      ];
    }

    case "M1_OPT_01": {
      const forbidden = lower.match(/\b(?:mistake|honest|fair)\b/g) || [];
      return [
        {
          ruleId: "exact_3_sentences",
          label: "Exactly 3 sentences",
          passed: sentences.length === 3,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
        {
          ruleId: "forbidden_words_m1_01",
          label: "Omits 'mistake', 'honest', 'fair'",
          passed: forbidden.length === 0,
          detail: forbidden.length === 0 ? "0 forbidden words." : `Found: ${forbidden.join(", ")}`,
        },
      ];
    }

    case "M1_OPT_03":
      return [
        {
          ruleId: "max_35_words",
          label: "Maximum 35 words",
          passed: words.length > 0 && words.length <= 35,
          detail: `Measured ${words.length} words.`,
        },
      ];

    case "M1_OPT_04": {
      const hasSorry = /\bsorry\b/i.test(text);
      return [
        {
          ruleId: "no_sorry",
          label: "Omits the word 'sorry'",
          passed: !hasSorry,
          detail: hasSorry ? "Contains 'sorry'." : "0 occurrences of 'sorry'.",
        },
      ];
    }

    case "M2_OPT_01": {
      const forbidden = lower.match(/\b(?:busy|forgot|however)\b/g) || [];
      const firstSent = sentences[0] || "";
      const admitsInFirst = /\b(i|my|fault|failed|missed|didn't|did not)\b/i.test(firstSent);
      return [
        {
          ruleId: "admit_fault_sentence_1",
          label: "Admits fault in sentence 1",
          passed: admitsInFirst,
          detail: `First sentence ownership=${admitsInFirst}.`,
        },
        {
          ruleId: "forbidden_words_m2_01",
          label: "Omits 'busy', 'forgot', 'however'",
          passed: forbidden.length === 0,
          detail: forbidden.length === 0 ? "0 forbidden words." : `Found: ${forbidden.join(", ")}`,
        },
      ];
    }

    case "M3_OPT_01": {
      const s1Words = sentences[0] ? tokenizeWords(sentences[0]).length : 0;
      const s2Semi = sentences[1] ? sentences[1].includes(";") : false;
      const lastWord = words[words.length - 1] || "";
      const lastNoE = Boolean(lastWord) && !/e/i.test(lastWord);
      return [
        {
          ruleId: "exact_3_sentences",
          label: "Exactly 3 sentences",
          passed: sentences.length === 3,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
        {
          ruleId: "s1_under_8_words",
          label: "Sentence 1 < 8 words",
          passed: s1Words > 0 && s1Words < 8,
          detail: `Sentence 1 has ${s1Words} words.`,
        },
        {
          ruleId: "s2_has_semicolon",
          label: "Sentence 2 contains semicolon",
          passed: s2Semi,
          detail: `Semicolon in S2=${s2Semi}.`,
        },
        {
          ruleId: "final_word_no_e",
          label: "Final word contains no letter 'e'",
          passed: lastNoE,
          detail: `Final word: "${lastWord}"`,
        },
      ];
    }

    case "M3_OPT_02": {
      const initials = sentences.map((s) => (s.trim()[0] || "").toUpperCase()).join("");
      return [
        {
          ruleId: "acrostic_calm",
          label: "4 sentences spelling C-A-L-M",
          passed: sentences.length === 4 && initials === "CALM",
          detail: `Sentence initials: "${initials}"`,
        },
      ];
    }

    case "M3_OPT_03": {
      const counts = sentences.map((s) => tokenizeWords(s).length);
      const matches =
        counts.length === 4 &&
        counts[0] === 5 &&
        counts[1] === 7 &&
        counts[2] === 9 &&
        counts[3] === 11;
      return [
        {
          ruleId: "word_staircase_5_7_9_11",
          label: "4-sentence staircase (5, 7, 9, 11 words)",
          passed: matches,
          detail: `Sentence word counts: [${counts.join(", ")}]`,
        },
      ];
    }

    case "M3_OPT_04": {
      const sCount = (text.match(/s/gi) || []).length;
      return [
        {
          ruleId: "exact_3_sentences",
          label: "Exactly 3 sentences",
          passed: sentences.length === 3,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
        {
          ruleId: "lipogram_no_s",
          label: "Zero occurrences of letter 'S'",
          passed: sCount === 0,
          detail: `Found ${sCount} 'S'/'s' character(s).`,
        },
      ];
    }

    case "M3_OPT_05": {
      const commaCount = (text.match(/,/g) || []).length;
      return [
        {
          ruleId: "exact_3_sentences",
          label: "Exactly 3 sentences",
          passed: sentences.length === 3,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
        {
          ruleId: "no_commas",
          label: "Zero commas",
          passed: commaCount === 0,
          detail: `Found ${commaCount} comma(s).`,
        },
      ];
    }

    case "M3_OPT_06": {
      const polyWords = words.filter((w) => countSyllablesInWord(w) > 1);
      return [
        {
          ruleId: "single_sentence_min_10_words",
          label: "1 sentence of at least 10 words",
          passed: sentences.length === 1 && words.length >= 10,
          detail: `${sentences.length} sentence(s), ${words.length} words.`,
        },
        {
          ruleId: "monosyllabic_only",
          label: "All words single-syllable",
          passed: words.length > 0 && polyWords.length === 0,
          detail:
            polyWords.length === 0
              ? "All words monosyllabic."
              : `Multi-syllable words: ${polyWords.slice(0, 4).join(", ")}`,
        },
      ];
    }

    case "M3_OPT_07":
      return [
        {
          ruleId: "max_100_chars",
          label: "100 characters or fewer",
          passed: text.length > 0 && text.length <= 100,
          detail: `Measured ${text.length} characters.`,
        },
      ];

    case "M3_OPT_08": {
      const has18 = /\$\s*18(?:\.00)?\b|\b18\s+dollars?\b/i.test(text);
      return [
        {
          ruleId: "exact_total_18",
          label: "Exact total ($18)",
          passed: has18,
          detail: has18 ? "Verified $18 ($6 + $9 + $3)." : "Missing $18 calculation.",
        },
      ];
    }

    case "M1_OPT_06":
      return [
        {
          ruleId: "under_50_words",
          label: "Under 50 words",
          passed: words.length > 0 && words.length < 50,
          detail: `Measured ${words.length} words.`,
        },
      ];

    case "M1_OPT_07":
      return [
        {
          ruleId: "under_40_words",
          label: "Under 40 words",
          passed: words.length > 0 && words.length < 40,
          detail: `Measured ${words.length} words.`,
        },
      ];

    case "M1_OPT_08":
      return [
        {
          ruleId: "single_sentence",
          label: "Exactly 1 sentence",
          passed: sentences.length === 1,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
      ];

    case "M2_OPT_02":
      return [
        {
          ruleId: "exact_2_sentences",
          label: "Exactly 2 sentences",
          passed: sentences.length === 2,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
      ];

    case "M2_OPT_03":
      return [
        {
          ruleId: "under_75_words",
          label: "Under 75 words",
          passed: words.length > 0 && words.length < 75,
          detail: `Measured ${words.length} words.`,
        },
      ];

    case "M2_OPT_05":
      return [
        {
          ruleId: "under_50_words",
          label: "Under 50 words",
          passed: words.length > 0 && words.length < 50,
          detail: `Measured ${words.length} words.`,
        },
      ];

    case "M2_OPT_07":
      return [
        {
          ruleId: "single_sentence_pivot",
          label: "Exactly 1 sentence",
          passed: sentences.length === 1,
          detail: `Measured ${sentences.length} sentence(s).`,
        },
      ];

    default:
      return [];
  }
}

export function extractPromptConstraintBanner(
  question: Pick<
    AssessmentQuestion,
    "constraintText" | "socraticPrompt" | "primaryLiteracyCheck" | "isOptionalPool"
  >
): string {
  if (question.constraintText && question.constraintText.trim()) {
    return question.constraintText.trim();
  }
  const prompt = question.socraticPrompt || "";
  const constraintMatch = /(?:Hidden\s+Constraints?|Constraint):\s*(.+)$/i.exec(prompt);
  if (constraintMatch) {
    return constraintMatch[0].trim();
  }
  if (question.primaryLiteracyCheck) {
    return question.isOptionalPool
      ? `Optional Extension • Evaluated for ${question.primaryLiteracyCheck}`
      : `Evaluation Focus: ${question.primaryLiteracyCheck}`;
  }
  return question.isOptionalPool
    ? "Optional Extension • Evaluated for rigor and constraint adherence."
    : "Provide a direct, concrete response grounded in clear reasoning.";
}

export function evaluateLiveConstraintFeedback(
  question: Pick<
    AssessmentQuestion,
    "id" | "socraticPrompt" | "hiddenConstraints" | "isOptionalPool"
  >,
  responseText: string
): LiveConstraintFeedback {
  const trimmed = (responseText || "").trim();
  if (!trimmed) {
    return {
      passed: false,
      note: "Awaiting input...",
      checks: [],
    };
  }

  const checks = evaluateQuestionConstraints(question.id, trimmed);
  if (checks.length > 0) {
    const failed = checks.filter((c) => !c.passed);
    if (failed.length === 0) {
      return {
        passed: true,
        note:
          checks.length === 1
            ? checks[0].detail || `${checks[0].label} passed`
            : `All ${checks.length} constraints satisfied`,
        checks,
      };
    }
    return {
      passed: false,
      note: failed.map((f) => `${f.label}: ${f.detail}`).join(" | "),
      checks,
    };
  }

  const words = tokenizeWords(trimmed);
  if (question.hiddenConstraints && question.hiddenConstraints.length > 0) {
    const { met, missed } = evaluateHiddenConstraints(trimmed, question.hiddenConstraints);
    const total = met.length + missed.length;
    return {
      passed: missed.length === 0 && words.length >= 12,
      note:
        missed.length === 0
          ? `Substantive coverage (${words.length} words • ${met.length}/${total} criteria cues)`
          : `Words: ${words.length} • ${met.length}/${total} criteria cues addressed`,
      checks: [],
    };
  }

  const minWords = question.isOptionalPool ? 20 : 15;
  const passed = words.length >= minWords;
  return {
    passed,
    note: passed
      ? `Rigor threshold met (${words.length} words)`
      : `Word count: ${words.length}/${minWords} recommended min`,
    checks: [],
  };
}


