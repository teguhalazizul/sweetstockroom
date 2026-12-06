alter table public.stock_movements
  add constraint stock_movements_user_id_fkey foreign key (user_id) references public.profiles(id) on delete set null;
create index if not exists stock_movements_variant_idx on public.stock_movements (variant_id, created_at desc);
