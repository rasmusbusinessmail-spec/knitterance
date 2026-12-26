-- One knitted voice: the chart itself, who it belongs to, and how far the knitting has come.
create table public.pieces (
  id         bigint generated always as identity primary key,
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  title      text not null check (length(title) between 1 and 80),
  words      text not null default '' check (length(words) <= 200),
  bits       text not null check (length(bits) between 80 and 2400 and length(bits) % 8 = 0 and bits ~ '^[0-9a-f]+$'),
  colour_a   text not null check (colour_a ~ '^#[0-9a-f]{6}$'),
  colour_b   text not null check (colour_b ~ '^#[0-9a-f]{6}$'),
  row_done   int not null default 0 check (row_done between 0 and 302),
  share_id   uuid unique,               -- null = private; a random id = readable by whoever has the link
  created_at timestamptz not null default now()
);
create index pieces_owner_idx on public.pieces (owner_id);

alter table public.pieces enable row level security;
create policy "pieces_select_own" on public.pieces for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "pieces_insert_own" on public.pieces for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "pieces_update_own" on public.pieces for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "pieces_delete_own" on public.pieces for delete
  to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.pieces to authenticated;

-- A shared link must open one piece without making the table listable, so signed-out visitors get
-- no grant at all. They can only call this, and only with an id they were given.
create function public.shared_piece(share uuid)
returns table (title text, words text, bits text, colour_a text, colour_b text)
language sql stable security definer set search_path = ''
as $$ select p.title, p.words, p.bits, p.colour_a, p.colour_b from public.pieces p where p.share_id = share $$;
revoke execute on function public.shared_piece(uuid) from public;
grant execute on function public.shared_piece(uuid) to anon, authenticated;
