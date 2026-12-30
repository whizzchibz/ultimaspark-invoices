begin;
set local lock_timeout='5s';
create table invoice_internal.password_permit(
 token uuid primary key default gen_random_uuid(),
 person uuid, signup_email text,
 expires timestamptz not null default clock_timestamp()+interval '45 seconds',
 used_in bigint,
 check((person is null) <> (signup_email is null))
);
create index password_permit_expiry on invoice_internal.password_permit(expires);
alter table invoice_internal.password_permit enable row level security;
revoke all on invoice_internal.password_permit from public,anon,authenticated;

create function public.password_permit(person_id uuid, registration text, cancel_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 delete from invoice_internal.password_permit where expires<=clock_timestamp() or token=cancel_id;
 if cancel_id is null then
  insert into invoice_internal.password_permit(person,signup_email)
  values(person_id,lower(trim(registration))) returning token into result;
 end if;
 return result;
end $$;
revoke all on function public.password_permit(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.password_permit(uuid,text,uuid) to service_role;

create function invoice_internal.take_permit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.raw_user_meta_data ? '_invoice_permit' then
  update invoice_internal.password_permit set used_in=txid_current()
   where token=(new.raw_user_meta_data->>'_invoice_permit')::uuid
   and used_in is null and expires>clock_timestamp()
   and ((tg_op='INSERT' and signup_email=lower(new.email))
     or (tg_op='UPDATE' and person=new.id));
  new.raw_user_meta_data:=new.raw_user_meta_data-'_invoice_permit';
 end if;
 return new;
end $$;

-- Auth can update the hash and metadata in separate statements of one transaction.
create function invoice_internal.require_permit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.encrypted_password is not distinct from new.encrypted_password then return null; end if;
 if coalesce(new.encrypted_password,'')='' then return null; end if;
 delete from invoice_internal.password_permit where used_in=txid_current()
  and ((tg_op='INSERT' and signup_email=lower(new.email))
   or (tg_op='UPDATE' and person=new.id));
 if not found then raise exception 'Password approval required'; end if;
 return null;
end $$;
revoke all on function invoice_internal.take_permit(),invoice_internal.require_permit() from public,anon,authenticated;
create trigger invoice_take_permit before insert or update of raw_user_meta_data on auth.users
 for each row execute function invoice_internal.take_permit();
notify pgrst,'reload schema';
commit;
