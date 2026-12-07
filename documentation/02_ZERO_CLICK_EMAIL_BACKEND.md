# 02 — Zero-Click Email-Anchored Backend Setup (Future Step)

Once the custom domain is live, replace the client-side PDF download + `mailto:` step in `index.html` with a **zero-registration, email-anchored silent POST** so candidates only enter their application email, answer questions, and click **Submit**.

## Architecture Overview
1. **Candidate Intake (No Password / No Registration)**
   - Candidate enters the email they applied with (or arrives via `https://assess.yourdomain.com/?email=applicant@example.com`).
   - Client computes `candidate_key = SHA-256(email.trim().toLowerCase())` using `window.crypto.subtle.digest` and attaches `applicant_email` + `candidate_key` to `buildSessionPayload()`.
2. **Silent Submission on Completion (`finishAssessment()`)**
   - Instead of opening `mailto:` or downloading a file to the candidate's machine, `index.html` sends:
     - The full `assessment_session_v3.4` JSON report
     - Optional: Base64-encoded steganographic Q&A PDF (`buildSteganographicPdfBlob()`)
   - Candidate sees a simple confirmation screen (`"Thank you—your responses have been submitted."`).
3. **Serverless HR Email Dispatcher (Zero Server Maintenance)**
   - Recommended free/low-maintenance options:
     - **Option A — Cloudflare Worker + Resend / Postmark / Mailgun** (best control, attaches PDF + JSON directly to HR inbox, verifies origin CORS).
     - **Option B — Formspree / Make.com / Zapier Webhook** (fastest setup, 5 minutes, forwards JSON summary directly to HR email).

## Ready-to-Use Cloudflare Worker Template (`worker.js`)
Deploy this to Cloudflare Workers with secrets `HR_EMAIL`, `RESEND_API_KEY`, and `ALLOWED_ORIGIN=https://assess.yourdomain.com`:

```js
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const corsHeaders = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const payload = await request.json();
    const email = payload.applicant_email || "unknown@applicant";
    const candidateId = payload.candidate_id || "N/A";
    const summary = payload.high_risk_screening_profile || {};
    const proctoring = payload.screenshot_and_proctoring_log || {};

    const htmlSummary = `
      <h2>Assessment Submission: ${email} (${candidateId})</h2>
      <p><strong>Overlay/Assist Flags:</strong> ${proctoring.suspected_overlay_assist_count ?? 0}</p>
      <p><strong>Blur / Screenshot Signals:</strong> ${proctoring.screenshot_signal_count ?? 0}
         (Total away: ${proctoring.cumulative_away_sec ?? 0}s)</p>
      <pre>${JSON.stringify(summary, null, 2)}</pre>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Assessment Engine <noreply@yourdomain.com>",
        to: [env.HR_EMAIL],
        reply_to: email,
        subject: `Assessment Report: ${email} (${candidateId})`,
        html: htmlSummary,
        attachments: [
          {
            filename: `Assessment_Report_${candidateId}.json`,
            content: btoa(unescape(encodeURIComponent(JSON.stringify(payload, null, 2)))),
          },
          ...(payload.pdf_base64
            ? [{ filename: `Assessment_Responses_${candidateId}.pdf`, content: payload.pdf_base64 }]
            : []),
        ],
      }),
    });

    return new Response(JSON.stringify({ ok: res.ok }), {
      status: res.ok ? 200 : 502,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  },
};
```

## Final Frontend Wiring Checklist (`index.html`)
When ready to activate zero-click delivery:
1. Add a minimal email intake gate (`<input type="email" required />`) before `loadQuestion(0)` (auto-bypassed if `?email=` is in the URL).
2. Hash the email with `SHA-256` to derive `state.candidate_key` and include `applicant_email` in `buildSessionPayload()`.
3. Replace `deliverAssessmentPdfAndEmail()` inside `finishAssessment()` with `await fetch(WEBHOOK_URL, { method: "POST", ... })` (including `pdf_base64` from `buildSteganographicPdfBlob()`).
4. Add a `retrySubmissionBtn` on `#completeCard` only if the network `POST` fails, plus an `integrity_fingerprint` check if the same email starts a second session from a different device.