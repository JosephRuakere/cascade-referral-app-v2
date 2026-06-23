import { supabase } from "./supabase";
import { emailFingerprint, getEmailDomain } from "./referral";

type EvaluationInput = {
  referrerId: string;
  referrerEmail: string;
  referredEmail: string;
  referredIpHash?: string | null;
  referredUserAgentHash?: string | null;
};

export type FraudEvaluation = {
  status: "pending" | "approved" | "rejected";
  riskScore: number;
  riskReasons: string[];
  autoDecision: string;
};

function envNumber(key: string, fallback: number): number {
  const n = Number(process.env[key] || String(fallback));
  return Number.isFinite(n) ? n : fallback;
}

export async function evaluateReferral(input: EvaluationInput): Promise<FraudEvaluation> {
  let riskScore = 0;
  const riskReasons: string[] = [];
  const referredFp = emailFingerprint(input.referredEmail);
  const referrerFp = emailFingerprint(input.referrerEmail);
  const domain = getEmailDomain(input.referredEmail);

  function add(score: number, reason: string) {
    riskScore += score;
    riskReasons.push(reason);
  }

  if (referredFp === referrerFp) {
    add(100, "self_referral");
  }

  const { data: blockedDomain } = await supabase
    .from("blocked_email_domains")
    .select("domain")
    .eq("domain", domain)
    .maybeSingle();

  if (blockedDomain) {
    add(100, "blocked_or_temporary_email_domain");
  }

  const { data: existingMember } = await supabase
    .from("members")
    .select("id")
    .eq("email_fingerprint", referredFp)
    .maybeSingle();

  if (existingMember) {
    add(85, "referred_email_already_existing_member");
  }

  const { data: duplicateReferral } = await supabase
    .from("referrals")
    .select("id,status")
    .eq("referred_email_fingerprint", referredFp)
    .maybeSingle();

  if (duplicateReferral) {
    add(100, "duplicate_referred_email");
  }

  const { data: referrer } = await supabase
    .from("members")
    .select("signup_ip_hash, signup_user_agent_hash")
    .eq("id", input.referrerId)
    .single();

  if (
    input.referredIpHash &&
    referrer?.signup_ip_hash &&
    input.referredIpHash === referrer.signup_ip_hash
  ) {
    add(60, "same_ip_as_referrer");
  }

  if (
    input.referredUserAgentHash &&
    referrer?.signup_user_agent_hash &&
    input.referredUserAgentHash === referrer.signup_user_agent_hash
  ) {
    add(40, "same_device_as_referrer");
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  if (input.referredIpHash) {
    const { count: ipCount } = await supabase
      .from("referrals")
      .select("id", { count: "exact", head: true })
      .eq("referred_ip_hash", input.referredIpHash)
      .gte("created_at", since);

    const maxIp = envNumber("MAX_REFERRALS_PER_IP_PER_DAY", 3);
    if ((ipCount || 0) >= maxIp) {
      add(80, "too_many_referrals_from_same_ip_24h");
    }
  }

  const { count: referrerCount } = await supabase
    .from("referrals")
    .select("id", { count: "exact", head: true })
    .eq("referrer_id", input.referrerId)
    .gte("created_at", since);

  const maxReferrer = envNumber("MAX_REFERRALS_PER_REFERRER_PER_DAY", 20);
  if ((referrerCount || 0) >= maxReferrer) {
    add(55, "unusually_high_referrer_volume_24h");
  }

  const rejectAt = envNumber("AUTO_REJECT_RISK_SCORE", 75);

  if (riskScore >= rejectAt) {
    return {
      status: "rejected",
      riskScore,
      riskReasons,
      autoDecision: "auto_rejected"
    };
  }

  return {
    status: "pending",
    riskScore,
    riskReasons,
    autoDecision: "pending_whop_and_age_verification"
  };
}

export async function finalApprovalCheck(referral: any): Promise<FraudEvaluation> {
  if (referral.whop_status !== "active") {
    return {
      status: "rejected",
      riskScore: Math.max(referral.risk_score || 0, 80),
      riskReasons: [...(referral.risk_reasons || []), "whop_member_not_active"],
      autoDecision: "auto_rejected"
    };
  }

  const rejectAt = envNumber("AUTO_REJECT_RISK_SCORE", 75);
  const riskScore = referral.risk_score || 0;

  if (riskScore >= rejectAt) {
    return {
      status: "rejected",
      riskScore,
      riskReasons: referral.risk_reasons || [],
      autoDecision: "auto_rejected"
    };
  }

  return {
    status: "approved",
    riskScore,
    riskReasons: referral.risk_reasons || [],
    autoDecision: "auto_approved"
  };
}
