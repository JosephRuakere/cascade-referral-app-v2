create extension if not exists "pgcrypto";

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  email text unique not null,
  email_fingerprint text unique not null,
  invite_code text unique not null,
  signup_ip_hash text,
  signup_user_agent_hash text,
  created_at timestamptz not null default now()
);

create table if not exists referral_clicks (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid references members(id) on delete cascade,
  invite_code text not null,
  ip_hash text,
  user_agent_hash text,
  created_at timestamptz not null default now()
);

create table if not exists referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid references members(id) on delete cascade,
  referred_name text,
  referred_email text not null,
  referred_email_fingerprint text not null,
  whop_member_id text,
  whop_status text not null default 'unknown',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  source text not null default 'invite_page',
  risk_score integer not null default 0,
  risk_reasons text[] not null default '{}',
  auto_decision text,
  referred_ip_hash text,
  referred_user_agent_hash text,
  created_at timestamptz not null default now(),
  eligible_at timestamptz,
  approved_at timestamptz,
  rejected_at timestamptz
);

create table if not exists blocked_email_domains (
  domain text primary key,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists fraud_events (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid references referrals(id) on delete cascade,
  event_type text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_referrals_unique_email
on referrals(referred_email_fingerprint);

create index if not exists idx_referrals_status on referrals(status);
create index if not exists idx_referrals_referrer on referrals(referrer_id);
create index if not exists idx_referrals_eligible on referrals(eligible_at);
create index if not exists idx_referrals_ip_created on referrals(referred_ip_hash, created_at);

insert into blocked_email_domains(domain, reason) values
('tempmail.com', 'temporary email'),
('10minutemail.com', 'temporary email'),
('guerrillamail.com', 'temporary email'),
('mailinator.com', 'temporary email'),
('yopmail.com', 'temporary email'),
('throwawaymail.com', 'temporary email'),
('sharklasers.com', 'temporary email')
on conflict (domain) do nothing;

create or replace view referral_leaderboard as
select
  m.id,
  m.display_name,
  m.email,
  m.invite_code,
  count(r.id) filter (where r.status = 'approved') as approved_referrals,
  count(r.id) filter (where r.status = 'pending') as pending_referrals,
  count(r.id) filter (where r.status = 'rejected') as rejected_referrals,
  count(rc.id) as clicks
from members m
left join referrals r on r.referrer_id = m.id
left join referral_clicks rc on rc.referrer_id = m.id
group by m.id, m.display_name, m.email, m.invite_code
order by approved_referrals desc, clicks desc, m.created_at asc;
