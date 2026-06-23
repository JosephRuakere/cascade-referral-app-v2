import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { finalApprovalCheck } from "@/lib/fraud";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  const headerSecret = request.headers.get("x-cron-secret");
  return auth === `Bearer ${secret}` || headerSecret === secret;
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const now = new Date().toISOString();

  const { data: referrals, error } = await supabase
    .from("referrals")
    .select("*")
    .eq("status", "pending")
    .lte("eligible_at", now)
    .limit(200);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let approved = 0;
  let rejected = 0;

  for (const referral of referrals || []) {
    const result = await finalApprovalCheck(referral);

    if (result.status === "approved") {
      await supabase.from("referrals").update({
        status: "approved",
        approved_at: new Date().toISOString(),
        auto_decision: "auto_approved_after_validation",
        risk_score: result.riskScore,
        risk_reasons: result.riskReasons
      }).eq("id", referral.id);

      await supabase.from("fraud_events").insert({
        referral_id: referral.id,
        event_type: "auto_approved",
        details: { riskScore: result.riskScore, reasons: result.riskReasons }
      });

      approved += 1;
    } else {
      await supabase.from("referrals").update({
        status: "rejected",
        rejected_at: new Date().toISOString(),
        auto_decision: result.autoDecision,
        risk_score: result.riskScore,
        risk_reasons: result.riskReasons
      }).eq("id", referral.id);

      await supabase.from("fraud_events").insert({
        referral_id: referral.id,
        event_type: "auto_rejected",
        details: { riskScore: result.riskScore, reasons: result.riskReasons }
      });

      rejected += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    checked: referrals?.length || 0,
    approved,
    rejected
  });
}
