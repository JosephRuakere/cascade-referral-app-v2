# Cascade Referral League - Automated Approval System

This is the automated version of the Cascade referral app.

It is designed so referrals do **not** need to be manually checked one by one.

## What it automatically blocks

The system automatically rejects:

- Self-referrals
- Duplicate referred emails
- Existing Cascade members trying to count as referrals
- Disposable / temporary email domains
- Repeated referrals from the same IP/device
- Suspicious high-volume referral bursts
- Cancelled or inactive Whop members if connected through webhook

## How referrals get approved

The safest flow is:

1. Member creates their invite link.
2. New user joins through the invite link.
3. Referral is created as `pending`.
4. Whop webhook confirms the user became an active member.
5. The referral waits the required validation period, default: 7 days.
6. Daily cron checks pending referrals.
7. If it still passes fraud checks, it is automatically approved.
8. If it fails checks, it is automatically rejected.

This avoids manual review while still protecting the leaderboard.

## Important

No automated system can perfectly detect every fake account. The strongest setup is to connect Whop membership events so only real active members can become approved referrals.

## Setup

### 1. Create Supabase project

Open Supabase SQL editor and run:

`supabase/schema.sql`

### 2. Deploy to Vercel

Upload this project to GitHub, then import it into Vercel.

Add all variables from `.env.example` to Vercel.

### 3. Add to Whop

1. Open your Whop seller dashboard.
2. Open your Cascade product.
3. Add a new dashboard section/app/link called `Cascade Referral League`.
4. Embed or link your deployed Vercel app URL.
5. Make it visible to active members.

### 4. Connect Whop webhook

In Whop, create a webhook/event notification for member joined/purchased/active events if available.

Set the webhook URL to:

`https://your-app.vercel.app/api/webhooks/whop`

The endpoint accepts flexible payloads, but the clean payload is:

```json
{
  "email": "newmember@email.com",
  "name": "New Member",
  "referral_code": "CAS-ABC1234",
  "whop_member_id": "optional_whop_member_id",
  "status": "active"
}
```

For cancellation/inactive events, send:

```json
{
  "email": "newmember@email.com",
  "status": "cancelled"
}
```

Exact Whop field names may vary, so map the payload fields inside:

`src/app/api/webhooks/whop/route.ts`

### 5. Automatic daily approvals

Vercel Cron calls this route once daily:

`/api/cron/auto-approve`

It approves eligible referrals automatically and rejects suspicious ones.

## User flow

- `/` = referral dashboard and leaderboard
- `/invite/CODE` = invite landing page
- `/i/CODE` = short redirect to invite page
- `/api/cron/auto-approve` = daily automated approval
- `/api/webhooks/whop` = Whop event handler

## Recommended Cascade rules

Use this in your Whop referral section:

A referral only counts when the invited person joins Cascade through your invite link, becomes an active member, passes automatic fraud checks, and remains active through the validation period. Fake accounts, duplicate accounts, self-referrals, temporary emails, and suspicious referral activity are automatically rejected.
