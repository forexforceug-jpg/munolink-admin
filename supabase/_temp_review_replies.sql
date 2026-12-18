-- ============================================================
-- MUNOLINK ADMIN — REVIEW REPLIES & MODERATION — SETUP
-- Paste this into the Supabase SQL editor and run it once.
-- Safe to re-run: columns, function and policies are idempotent.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- Store the latest admin reply / seller message on each review
-- ------------------------------------------------------------
alter table public.reviews
  add column if not exists admin_reply text,
  add column if not exists admin_replied_at timestamptz,
  add column if not exists admin_replied_by text,
  add column if not exists seller_notice text,
  add column if not exists seller_notified_at timestamptz;

-- ------------------------------------------------------------
-- Who can send admin messages and moderate from Reviews?
-- ------------------------------------------------------------
create or replace function public.is_admin_messenger()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where users.id = auth.uid()
      and (
        users.role in ('super_admin', 'manager', 'customer_care', 'content_moderator')
        or lower(users.email) in ('forexforceug@gmail.com', 'munolink2@gmail.com')
      )
  );
$$;

grant execute on function public.is_admin_messenger() to authenticated;

-- ------------------------------------------------------------
-- Admin replies are delivered as notifications to the app inbox
-- ------------------------------------------------------------
grant insert on public.notifications to authenticated;

alter table public.notifications enable row level security;

drop policy if exists notifications_staff_insert on public.notifications;
create policy notifications_staff_insert on public.notifications
  for insert to authenticated
  with check (public.is_admin_messenger());

-- ------------------------------------------------------------
-- Allow admins to read, save and moderate reviews
-- ------------------------------------------------------------
drop policy if exists reviews_admin_messenger_select on public.reviews;
create policy reviews_admin_messenger_select on public.reviews
  for select to authenticated
  using (public.is_admin_messenger());

drop policy if exists reviews_admin_messenger_update on public.reviews;
create policy reviews_admin_messenger_update on public.reviews
  for update to authenticated
  using (public.is_admin_messenger())
  with check (public.is_admin_messenger());

drop policy if exists reviews_admin_messenger_delete on public.reviews;
create policy reviews_admin_messenger_delete on public.reviews
  for delete to authenticated
  using (public.is_admin_messenger());

-- ------------------------------------------------------------
-- Allow admins to moderate feed comments
-- ------------------------------------------------------------
grant select, update, delete on public.comments to authenticated;

alter table public.comments enable row level security;

drop policy if exists comments_admin_messenger_update on public.comments;
create policy comments_admin_messenger_update on public.comments
  for update to authenticated
  using (public.is_admin_messenger())
  with check (public.is_admin_messenger());

drop policy if exists comments_admin_messenger_delete on public.comments;
create policy comments_admin_messenger_delete on public.comments
  for delete to authenticated
  using (public.is_admin_messenger());

commit;
