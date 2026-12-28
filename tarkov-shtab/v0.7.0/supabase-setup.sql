-- =====================================================================
--  Tarkov Quest Tracker v0.3.2 — instalação no Supabase
--  Cole TUDO no SQL Editor do projeto (Supabase → SQL Editor → New query) e clique em RUN.
--  Pode rodar de novo sem problema (o script é idempotente).
-- =====================================================================

-- 1) PERFIS (apelido de cada jogador) ---------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  nick       text not null unique,
  created_at timestamptz not null default now()
);

-- 2) PROGRESSO (um registro por jogador e por modo de jogo) -----------
create table if not exists public.progress (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  mode       text not null check (mode in ('pve', 'pvp', 'season')),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, mode)
);

-- 3) SQUADS e MEMBROS ---------------------------------------------------
create table if not exists public.squads (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code       text not null unique,
  owner      uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.squad_members (
  squad_id  uuid not null references public.squads(id) on delete cascade,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (squad_id, user_id)
);
create index if not exists squad_members_user_idx on public.squad_members(user_id);

-- 4) PERFIL CRIADO AUTOMATICAMENTE NO CADASTRO --------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nick)
  values (new.id, coalesce(new.raw_user_meta_data->>'nick', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5) FUNÇÕES AUXILIARES DE PERMISSÃO ------------------------------------
create or replace function public.is_squad_member(p_squad uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.squad_members where squad_id = p_squad and user_id = auth.uid());
$$;

create or replace function public.shares_squad(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.squad_members a
    join public.squad_members b on a.squad_id = b.squad_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

-- 6) REGRAS DE SEGURANÇA (RLS) ------------------------------------------
alter table public.profiles      enable row level security;
alter table public.progress      enable row level security;
alter table public.squads        enable row level security;
alter table public.squad_members enable row level security;

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- cada um lê o próprio progresso e o de quem está no mesmo squad; só grava o próprio
drop policy if exists progress_select on public.progress;
drop policy if exists progress_insert on public.progress;
drop policy if exists progress_update on public.progress;
drop policy if exists progress_delete on public.progress;
create policy progress_select on public.progress for select to authenticated using (user_id = auth.uid() or public.shares_squad(user_id));
create policy progress_insert on public.progress for insert to authenticated with check (user_id = auth.uid());
create policy progress_update on public.progress for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy progress_delete on public.progress for delete to authenticated using (user_id = auth.uid());

-- squads: visíveis só para os membros; criar/entrar/sair é feito pelas funções abaixo
drop policy if exists squads_select on public.squads;
drop policy if exists squads_update on public.squads;
drop policy if exists squads_delete on public.squads;
create policy squads_select on public.squads for select to authenticated using (public.is_squad_member(id));
create policy squads_update on public.squads for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy squads_delete on public.squads for delete to authenticated using (owner = auth.uid());

drop policy if exists members_select on public.squad_members;
create policy members_select on public.squad_members for select to authenticated using (public.is_squad_member(squad_id));

-- 7) FUNÇÕES DO SQUAD (chamadas pelo sistema) ---------------------------
create or replace function public.create_squad(p_name text)
returns public.squads language plpgsql security definer set search_path = public as $$
declare s public.squads; c text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.squads where code = c);
  end loop;
  insert into public.squads (name, code, owner)
  values (coalesce(nullif(trim(p_name), ''), 'Squad'), c, auth.uid())
  returning * into s;
  insert into public.squad_members (squad_id, user_id) values (s.id, auth.uid());
  return s;
end $$;

create or replace function public.join_squad(p_code text)
returns public.squads language plpgsql security definer set search_path = public as $$
declare s public.squads;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into s from public.squads where code = upper(trim(p_code));
  if not found then raise exception 'squad_not_found'; end if;
  insert into public.squad_members (squad_id, user_id) values (s.id, auth.uid()) on conflict do nothing;
  return s;
end $$;

create or replace function public.leave_squad(p_squad uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.squad_members where squad_id = p_squad and user_id = auth.uid();
  -- squad sem ninguém é apagado; se o dono saiu, o membro mais antigo vira dono
  if not exists (select 1 from public.squad_members where squad_id = p_squad) then
    delete from public.squads where id = p_squad;
  elsif exists (select 1 from public.squads where id = p_squad and owner = auth.uid()) then
    update public.squads set owner = (select user_id from public.squad_members where squad_id = p_squad order by joined_at limit 1)
    where id = p_squad;
  end if;
end $$;

create or replace function public.kick_member(p_squad uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.squads where id = p_squad and owner = auth.uid()) then
    raise exception 'only_owner';
  end if;
  delete from public.squad_members where squad_id = p_squad and user_id = p_user and user_id <> auth.uid();
end $$;

revoke execute on function public.create_squad(text), public.join_squad(text), public.leave_squad(uuid), public.kick_member(uuid, uuid) from public, anon;
grant  execute on function public.create_squad(text), public.join_squad(text), public.leave_squad(uuid), public.kick_member(uuid, uuid) to authenticated;
grant  execute on function public.is_squad_member(uuid), public.shares_squad(uuid) to authenticated;

-- 8) CÓPIA DE RESERVA DOS DADOS DO JOGO (v0.2.0) -----------------------
--  Guarda uma cópia compactada das quests do tarkov.dev, usada quando a API estiver fora do ar.
create table if not exists public.game_data (
  key        text primary key,          -- ex.: pt_regular, en_pve
  payload    text not null,             -- dados compactados pelo sistema
  updated_at timestamptz not null default now()
);
alter table public.game_data enable row level security;
drop policy if exists game_data_select on public.game_data;
drop policy if exists game_data_insert on public.game_data;
drop policy if exists game_data_update on public.game_data;
create policy game_data_select on public.game_data for select to anon, authenticated using (true);
create policy game_data_insert on public.game_data for insert to authenticated with check (true);
create policy game_data_update on public.game_data for update to authenticated using (true) with check (true);
grant select on public.game_data to anon;
grant select, insert, update on public.game_data to authenticated;

-- 9) CORREÇÕES DE LL FEITAS PELO ADMINISTRADOR (v0.3.2) ---------------
--  Valem para todos os usuários; só contas marcadas como administradoras podem gravar.
alter table public.profiles add column if not exists is_admin boolean not null default false;

-- impede que alguém se promova a administrador pelo próprio sistema
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and is_admin = (select p.is_admin from public.profiles p where p.id = auth.uid()));

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
grant execute on function public.is_admin() to anon, authenticated;

create table if not exists public.ll_corrections (
  task_id    text primary key,
  ll         int  not null check (ll between 1 and 4),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.ll_corrections enable row level security;
drop policy if exists corr_select on public.ll_corrections;
drop policy if exists corr_insert on public.ll_corrections;
drop policy if exists corr_update on public.ll_corrections;
drop policy if exists corr_delete on public.ll_corrections;
create policy corr_select on public.ll_corrections for select to anon, authenticated using (true);
create policy corr_insert on public.ll_corrections for insert to authenticated with check (public.is_admin());
create policy corr_update on public.ll_corrections for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy corr_delete on public.ll_corrections for delete to authenticated using (public.is_admin());
grant select on public.ll_corrections to anon;
grant select, insert, update, delete on public.ll_corrections to authenticated;

-- 10) TEMPO REAL (progresso dos amigos atualiza sozinho) -----------------
do $$
begin
  alter publication supabase_realtime add table public.progress;
exception when duplicate_object then null;
end $$;

-- =====================================================================
--  ADMINISTRAÇÃO (NÃO rode junto — use quando precisar)
-- ---------------------------------------------------------------------
--  Redefinir a senha de um jogador que esqueceu (troque APELIDO e NOVASENHA;
--  o domínio deve ser igual ao LOGIN_DOMAIN do .html):
--
--  update auth.users
--     set encrypted_password = extensions.crypt('NOVASENHA', extensions.gen_salt('bf'))
--   where email = lower('APELIDO') || '@jogadores.tarkov.local';
--
--  Tornar sua conta ADMINISTRADORA (troque APELIDO pelo seu apelido; rode uma vez):
--
--  update public.profiles set is_admin = true where nick = 'APELIDO';
--
--  Ver todos os jogadores cadastrados:
--  select nick, created_at from public.profiles order by created_at;
-- =====================================================================
