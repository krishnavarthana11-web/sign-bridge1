create table if not exists public.bridge_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  input_text text not null,
  phrase_key text not null,
  created_at timestamptz not null default now()
);

alter table public.bridge_sessions enable row level security;

create policy "Users can read their own practice moments"
  on public.bridge_sessions for select
  using (auth.uid() = user_id);

create policy "Users can create their own practice moments"
  on public.bridge_sessions for insert
  with check (auth.uid() = user_id);

alter publication supabase_realtime add table public.bridge_sessions;
