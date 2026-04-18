-- Applied on hosted project: add Auth ownership + property_address; normalize user_phone.
create extension if not exists "pgcrypto";

alter table public.loans add column if not exists user_id uuid references auth.users (id) on delete set null;
alter table public.loans add column if not exists property_address text;

alter table public.payments add column if not exists user_id uuid references auth.users (id) on delete set null;

alter table public.borrowers add column if not exists user_id uuid references auth.users (id) on delete set null;

update public.loans set user_phone = replace(user_phone, ' ', '') where user_phone is not null;
update public.payments set user_phone = replace(user_phone, ' ', '') where user_phone is not null;
update public.borrowers set user_phone = replace(user_phone, ' ', '') where user_phone is not null;

alter table public.payments alter column loan_id set not null;
