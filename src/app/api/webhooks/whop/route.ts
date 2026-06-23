import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { normalizeEmail, emailFingerprint, eligibleDateFromNow } from "@/lib/referral";
import { evaluateReferral } from "@/lib/fraud";

function authorized(request: Request) {
  const secret = process.env.WHOP_WEBHOOK_SECRET;
  if (!secret) return true;
  const header = request.headers.get("x-whop-webhook-secret") || request.headers.get("authorization")?.replace("Bearer ", "");
  return header === secret;
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);

  const email = normalizeEmail(String(
    body?.email ||
    body?.user?.email ||
    body?.customer?.email ||
    body?.membership?.email ||
    ""
  ));

  const name = String(
    body?.name ||
    body?.user?.name ||
    body?.customer?.name ||
    body?.membership?.name ||
    "Whop Member"
  ).trim();

  const referralCode = String(
    body?.referral_code ||
    body?.metadata?.referral_code ||
    body?.metadata?.ref ||
    body?.ref ||
    body?.query?.ref ||
    ""
  ).trim();

  const whopStatusRaw = String(
    body?.status ||
    body?.membership?.status ||
    body?.event ||
    "active"
  ).toLowerCase();

  const whopMemberId = String(
    body?.whop_member_id ||
    body?.membership?.id ||
    body?.member_id ||
    ""
  ).trim();

  const inactive = ["cancelled", "canceled", "inactive", "expired", "deleted", "membership.cancelled", "membership.canceled"].some(s => whopStatusRaw.includes(s));
  const active = !inactive;

  if (!email.includes("@")) {
    return NextResponse.json({ ok: true, ignored: true, reason: "no_email" });
  }

  if (!active) {
    await supabase
      .from("referrals")
      .update({ whop_status: "inactive" })
      .eq("referred_email_fingerprint", emailFingerprint(email));
    return NextResponse.json({ ok: true, markedInactive: true });
  }

  if (!referralCode) {
    return NextResponse.json({ ok: true, ignored: true, reason: "no_referral_code" });
  }

  const { data: referrer } = await supabase.from("members").select("id,email").eq("invite_code", referralCode).single();
  if (!referrer) return NextResponse.json({ ok: true, ignored: true, reason: "invalid_referral_code" });

  const referredFp = emailFingerprint(email);

  const { data: existing } = await supabase
    .from("referrals")
    .select("*")
    .eq("referred_email_fingerprint", referredFp)
    .maybeSingle();

  if (existing) {
    if (existing.status === "pending") {
      await supabase.from("referrals").update({
        whop_status: "active",
        whop_member_id: whopMemberId || existing.whop_member_id,
        source: "whop_webhook"
      }).eq("id", existing.id);
    }
    return NextResponse.json({ ok: true, updated: true });
  }

  const evalResult = await evaluateReferral({
    referrerId: referrer.id,
    referrerEmail: referrer.email,
    referredEmail: email
  });

  const { data, error } = await supabase.from("referrals").insert({
    referrer_id: referrer.id,
    referred_name: name,
    referred_email: email,
    referred_email_fingerprint: referredFp,
    whop_member_id: whopMemberId || null,
    whop_status: "active",
    status: evalResult.status,
    source: "whop_webhook",
    risk_score: evalResult.riskScore,
    risk_reasons: evalResult.riskReasons,
    auto_decision: evalResult.autoDecision,
    eligible_at: eligibleDateFromNow(),
    rejected_at: evalResult.status === "rejected" ? new Date().toISOString() : null
  }).select("*").single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (evalResult.status === "rejected") {
    await supabase.from("fraud_events").insert({
      referral_id: data.id,
      event_type: "auto_rejected_from_whop_webhook",
      details: { reasons: evalResult.riskReasons, riskScore: evalResult.riskScore }
    });
  }

  return NextResponse.json({ ok: true, referral: data });
}
