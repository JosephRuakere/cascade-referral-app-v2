import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { makeInviteCode, normalizeEmail, emailFingerprint, clientIp, userAgent, hashSensitive } from "@/lib/referral";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const displayName = String(body?.displayName || "").trim();
  const email = normalizeEmail(String(body?.email || ""));

  if (!displayName || !email.includes("@")) {
    return NextResponse.json({ error: "Enter a valid display name and email." }, { status: 400 });
  }

  const fingerprint = emailFingerprint(email);

  const { data: existing } = await supabase.from("members").select("*").eq("email_fingerprint", fingerprint).maybeSingle();
  if (existing) return NextResponse.json({ member: existing });

  let member = null;
  let lastError: any = null;

  for (let i = 0; i < 5; i++) {
    const { data, error } = await supabase.from("members").insert({
      display_name: displayName,
      email,
      email_fingerprint: fingerprint,
      invite_code: makeInviteCode(),
      signup_ip_hash: hashSensitive(clientIp(request)),
      signup_user_agent_hash: hashSensitive(userAgent(request))
    }).select("*").single();

    if (!error && data) { member = data; break; }
    lastError = error;
  }

  if (!member) return NextResponse.json({ error: lastError?.message || "Could not create member." }, { status: 500 });
  return NextResponse.json({ member });
}
