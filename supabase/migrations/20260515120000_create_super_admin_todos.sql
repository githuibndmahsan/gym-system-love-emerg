-- Create table for Super Admin todos
create table if not exists public.super_admin_todos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  completed boolean not null default false,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz null
);

-- Grant access to service role only for write; public select via RLS if needed
