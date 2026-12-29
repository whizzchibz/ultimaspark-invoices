begin;
set local lock_timeout='5s';
do $$
begin
 if (select count(*) from stage.platform)<>1 or
 (select count(*) from stage.platform a join stage.trusted_email t using(person)
 join auth.users u on u.id=a.person and t.email=lower(u.email)
 where u.deleted_at is null and u.email_confirmed_at is not null)<>1
 then raise exception 'Check platform owner'; end if;
end $$;
create schema invoice_internal;
revoke all on schema invoice_internal from public,anon,authenticated;
grant usage on schema invoice_internal to authenticated;

alter function public.workspace(text,uuid,jsonb) set schema invoice_internal;
revoke all on function invoice_internal.workspace(text,uuid,jsonb) from public,anon;
grant execute on function invoice_internal.workspace(text,uuid,jsonb) to authenticated;
create function public.workspace(op text,w uuid default null,p jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
 select invoice_internal.workspace($1,$2,$3)
$$;
revoke all on function public.workspace(text,uuid,jsonb) from public,anon;
grant execute on function public.workspace(text,uuid,jsonb) to authenticated;

alter function public.account_control(text,uuid,text,integer,text) set schema invoice_internal;
revoke all on function invoice_internal.account_control(text,uuid,text,integer,text) from public,anon;
grant execute on function invoice_internal.account_control(text,uuid,text,integer,text) to authenticated;
create function public.account_control(command text,target_id uuid default null,expected_email text default null,page_index integer default 0,query_text text default '') returns jsonb
language sql security invoker set search_path='' as $$
 select invoice_internal.account_control($1,$2,$3,$4,$5)
$$;
revoke all on function public.account_control(text,uuid,text,integer,text) from public,anon;
grant execute on function public.account_control(text,uuid,text,integer,text) to authenticated;

alter function public.stage_access(text,boolean) set schema invoice_internal;
revoke all on function invoice_internal.stage_access(text,boolean) from public,anon;
grant execute on function invoice_internal.stage_access(text,boolean) to authenticated;
create function public.stage_access(workspace text,writing boolean default false) returns boolean
language sql stable security invoker set search_path='' as $$
 select invoice_internal.stage_access($1,$2)
$$;
revoke all on function public.stage_access(text,boolean) from public,anon;
grant execute on function public.stage_access(text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
