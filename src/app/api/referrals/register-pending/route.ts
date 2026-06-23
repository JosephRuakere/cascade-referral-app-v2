import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { normalizeEmail, emailFingerprint, clientIp, userAgent, hashSensitive, eligibleDateFromNow } from "@/lib/referral";
import { evaluateReferral } from "@/lib/fraud";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const inviteCode = String(body?.inviteCode || "").trim();
  const referredName = String(body?.name || "").trim();
  const referredEmail = normalizeEmail(String(body?.email || ""));

  if (!inviteCode || !referredName || !referredEmail.includes("@")) {
    return NextResponse.json({ error: "Missing invite code, name, or valid email." }, { status: 400 });
  }

  const { data: referrer } = await supabase.from("members").select("id,email").eq("invite_code", inviteCode).single();
  if (!referrer) return NextResponse.json({ error: "Invalid invite code." }, { status: 404 });

  const referredIpHash = hashSensitive(clientIp(request));
  const referredUserAgentHash = hashSensitive(userAgent(request));

  const evalResult = await evaluateReferral({
    referrerId: referrer.id,
    referrerEmail: referrer.email,
    referredEmail,
    referredIpHash,
    referredUserAgentHash
  });

  const insert = {
    referrer_id: referrer.id,
    referred_name: referredName,
    referred_email: referredEmail,
    referred_email_fingerprint: emailFingerprint(referredEmail),
    status: evalResult.status,
    risk_score: evalResult.riskScore,
    risk_reasons: evalResult.riskReasons,
    auto_decision: evalResult.autoDecision,
    referred_ip_hash: referredIpHash,
    referred_user_agent_hash: referredUserAgentHash,
    eligible_at: eligibleDateFromNow(),
    rejected_at: evalResult.status === "rejected" ? new Date().toISOString() : null
  };

  const { data, error } = await supabase.from("referrals").insert(insert).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (evalResult.status === "rejected") {
    await supabase.from("fraud_events").insert({
      referral_id: data.id,
      event_type: "auto_rejected_at_signup",
      details: { reasons: evalResult.riskReasons, riskScore: evalResult.riskScore }
    });
    return NextResponse.json({ referral: data, rejected: true });
  }

  return NextResponse.json({ referral: data, pending: true });
}
