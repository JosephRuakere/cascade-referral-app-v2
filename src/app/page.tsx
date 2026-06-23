"use client";

import { useEffect, useState } from "react";

type Member = { id:string; display_name:string; email:string; invite_code:string };
type Row = { id:string; display_name:string; approved_referrals:number; pending_referrals:number; rejected_referrals:number; clicks:number };

export default function HomePage(){
  const [displayName,setDisplayName]=useState("");
  const [email,setEmail]=useState("");
  const [member,setMember]=useState<Member|null>(null);
  const [leaderboard,setLeaderboard]=useState<Row[]>([]);
  const [message,setMessage]=useState("");
  const [copied,setCopied]=useState(false);

  async function loadLeaderboard(){
    const r=await fetch("/api/leaderboard",{cache:"no-store"});
    const d=await r.json();
    setLeaderboard(d.leaderboard||[]);
  }

  useEffect(()=>{
    const saved=localStorage.getItem("cascade_referral_member");
    if(saved) setMember(JSON.parse(saved));
    loadLeaderboard();
  },[]);

  async function createMember(e:React.FormEvent){
    e.preventDefault();
    setMessage("");
    const r=await fetch("/api/members",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({displayName,email})});
    const d=await r.json();
    if(!r.ok){ setMessage(d.error||"Something went wrong."); return; }
    setMember(d.member);
    localStorage.setItem("cascade_referral_member",JSON.stringify(d.member));
    loadLeaderboard();
  }

  const inviteLink=member && typeof window!=="undefined" ? `${window.location.origin}/invite/${member.invite_code}` : "";

  async function copy(){
    if(!inviteLink)return;
    await navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(()=>setCopied(false),1500);
  }

  return <main className="page"><div className="shell">
    <section className="hero">
      <div className="brand"><div className="logo-dot"/>CASCADE REFERRAL LEAGUE</div>
      <h1>Invite members. Climb the leaderboard. Win cash.</h1>
      <p>Generate your personal Cascade invite link. The system automatically blocks fake, duplicate, self, and suspicious referrals before approving winners.</p>
      <div className="row topspace"><a className="button light" href="#get-link">Get invite link</a><a className="button" href="#leaderboard">Leaderboard</a></div>
    </section>

    <section className="grid grid-3 topspace">
      <div className="card"><h3>1st Place</h3><div className="stat"><div className="num">{process.env.NEXT_PUBLIC_PRIZE_FIRST || "$250"}</div></div></div>
      <div className="card"><h3>2nd Place</h3><div className="stat"><div className="num">{process.env.NEXT_PUBLIC_PRIZE_SECOND || "$100"}</div></div></div>
      <div className="card"><h3>3rd Place</h3><div className="stat"><div className="num">{process.env.NEXT_PUBLIC_PRIZE_THIRD || "$50"}</div></div></div>
    </section>

    <section id="get-link" className="grid grid-2 topspace">
      <div className="card">
        <h2>Your invite link</h2>
        {!member ? <form className="form" onSubmit={createMember}>
          <input className="input" placeholder="Your Whop display name" value={displayName} onChange={e=>setDisplayName(e.target.value)} required/>
          <input className="input" type="email" placeholder="Your email" value={email} onChange={e=>setEmail(e.target.value)} required/>
          <button className="button">Generate Invite Link</button>
          {message && <div className="error">{message}</div>}
        </form> : <div>
          <div className="success"><strong>{member.display_name}</strong>, your invite code is <strong>{member.invite_code}</strong></div>
          <div className="linkbox topspace">{inviteLink}</div>
          <div className="row topspace"><button className="button" onClick={copy}>{copied?"Copied":"Copy invite link"}</button></div>
        </div>}
      </div>
      <div className="card dark">
        <h2>Auto-approval rules</h2>
        <p>Referrals are automatically approved only after they pass fraud checks, become active members, and complete the validation period.</p>
        <div className="grid"><span className="badge">No self referrals</span><span className="badge">No duplicate emails</span><span className="badge">No temp emails</span><span className="badge">No IP/device spam</span></div>
      </div>
    </section>

    <section id="leaderboard" className="card topspace">
      <div className="row" style={{justifyContent:"space-between"}}><div><h2>Live leaderboard</h2><p className="muted">Only approved referrals count.</p></div><button className="button secondary" onClick={loadLeaderboard}>Refresh</button></div>
      <table className="table"><thead><tr><th>Rank</th><th>Member</th><th>Approved</th><th>Pending</th><th>Rejected</th><th>Clicks</th></tr></thead><tbody>
        {leaderboard.map((row,i)=><tr key={row.id}><td>#{i+1}</td><td>{row.display_name}</td><td>{row.approved_referrals}</td><td>{row.pending_referrals}</td><td>{row.rejected_referrals}</td><td>{row.clicks}</td></tr>)}
        {leaderboard.length===0 && <tr><td colSpan={6}>No referrals yet.</td></tr>}
      </tbody></table>
    </section>
  </div></main>
}
