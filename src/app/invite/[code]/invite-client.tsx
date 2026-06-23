"use client";
import { useState } from "react";

export default function InviteClient({ referrerName, inviteCode, joinUrl }: { referrerName:string; inviteCode:string; joinUrl:string }) {
  const [name,setName]=useState("");
  const [email,setEmail]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);

  async function join(e:React.FormEvent){
    e.preventDefault();
    setBusy(true); setError("");
    const r=await fetch("/api/referrals/register-pending",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({inviteCode,name,email})});
    const d=await r.json();
    setBusy(false);
    if(!r.ok){ setError(d.error||"Could not register referral."); return; }
    window.location.href=joinUrl;
  }

  return <main className="page"><div className="shell">
    <section className="hero"><div className="brand"><div className="logo-dot"/>CASCADE INVITE</div><h1>You were invited to Cascade.</h1><p>{referrerName} invited you to join Cascade. Enter your details so the referral can be tracked.</p></section>
    <section className="grid grid-2 topspace">
      <div className="card"><h2>Join through this invite</h2><p className="muted">This creates a pending referral. It is only approved after Whop membership and fraud checks pass.</p>
        <form className="form" onSubmit={join}>
          <input className="input" placeholder="Your name" value={name} onChange={e=>setName(e.target.value)} required/>
          <input className="input" type="email" placeholder="Your email" value={email} onChange={e=>setEmail(e.target.value)} required/>
          <button className="button" disabled={busy}>{busy?"Opening...":"Continue to Join Cascade"}</button>
          {error && <div className="error">{error}</div>}
        </form>
      </div>
      <div className="card dark"><h2>Automatic checks</h2><p>The system blocks fake, duplicate, temporary email, self-referral, and suspicious activity before a referral counts.</p><p>Invite code: <strong>{inviteCode}</strong></p></div>
    </section>
  </div></main>
}
