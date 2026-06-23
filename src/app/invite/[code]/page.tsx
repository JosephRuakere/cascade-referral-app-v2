import InviteClient from "./invite-client";
import { supabase } from "@/lib/supabase";
import { whopJoinUrl, clientIp, userAgent, hashSensitive } from "@/lib/referral";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { data: member } = await supabase.from("members").select("id, display_name, invite_code").eq("invite_code", code).single();
  if (!member) return notFound();

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "unknown";
  const ua = h.get("user-agent") || "unknown";

  await supabase.from("referral_clicks").insert({
    referrer_id: member.id,
    invite_code: code,
    ip_hash: hashSensitive(ip),
    user_agent_hash: hashSensitive(ua)
  });

  return <InviteClient referrerName={member.display_name} inviteCode={member.invite_code} joinUrl={whopJoinUrl(member.invite_code)} />;
}
