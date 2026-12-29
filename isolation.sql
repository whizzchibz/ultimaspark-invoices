begin;
set local lock_timeout='5s';
-- Abort if the preflight assumptions changed. No memberships or accounts are removed.
lock table stage.team,stage.platform in share row exclusive mode;
do $check$
declare t text;
begin
 if (select count(*) from stage.platform)<>1 or exists(select 1 from stage.team where level<>'owner')
 or exists(select 1 from stage.org o where (select count(*) from stage.team m where m.org=o.id and m.level='owner')<>1)
 then raise exception 'Ownership review required';end if;
 foreach t in array array['org','team','invite','entry','payment','events','platform','trusted_email'] loop
  execute format('alter table stage.%I enable row level security',t);
  execute format('create policy private_api_only on stage.%I as restrictive for all to anon,authenticated using(false) with check(false)',t);
 end loop;
end $check$;
create unique index one_workspace_owner on stage.team(org) where level='owner';
create unique index one_platform_admin on stage.platform((true));
revoke all on schema stage from public,anon,authenticated;
revoke all on all tables in schema stage from public,anon,authenticated;
alter function public.workspace(text,uuid,jsonb) set schema stage;
revoke all on all functions in schema stage from public,anon,authenticated;

create function public.workspace(op text,w uuid default null,p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); chief boolean; own boolean; data jsonb;
begin
 if who is null or not stage.allowed(who) then raise exception 'Account inactive or session expired';end if;
 select exists(select 1 from stage.platform a join stage.trusted_email t using(person)
  join auth.users u on u.id=a.person where a.person=who and lower(u.email)=t.email and u.email_confirmed_at is not null) into chief;
 if op='home' then
  data:=stage.workspace('home',null,'{}');
  return data||jsonb_build_object('invites','[]'::jsonb,'workspaces',coalesce((select jsonb_agg(x) from jsonb_array_elements(data->'workspaces') x where x->>'role'='owner'),'[]'::jsonb));
 elsif op='create' then
  return stage.workspace('create',null,p);
 elsif chief and op in ('platform','suspend') then
  return stage.workspace(op,w,p);
 end if;
 if op is null or op not in ('read','settings','save','draft','issue','final','job','pay','cancel','delete') then raise exception 'Access denied';end if;
 select exists(select 1 from stage.team where org=w and person=who and level='owner') into own;
 if not own then
  if chief and op='read' then return stage.workspace('read',w,'{"mode":"review"}');end if;
  raise exception 'Access denied';
 end if;
 data:=stage.workspace(op,w,p);
 if op='read' and not chief then
  data:=data||jsonb_build_object('pending','[]'::jsonb,
   'team',coalesce((select jsonb_agg(x) from jsonb_array_elements(nullif(data->'team','null')) x where x->>'id'=who::text),'[]'::jsonb),
   'events',coalesce((select jsonb_agg(x-'email'||jsonb_build_object('email',case when x->>'action'='platform review' then 'Superadmin' else 'Workspace' end)) from jsonb_array_elements(data->'events') x),'[]'::jsonb));
 end if;
 return data;
end $$;
revoke all on function public.workspace(text,uuid,jsonb) from public,anon;
grant execute on function public.workspace(text,uuid,jsonb) to authenticated;

create or replace function public.stage_access(workspace text,writing boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select stage.allowed(auth.uid()) and exists(select 1 from stage.team m join stage.org o on o.id=m.org
 where m.org::text=workspace and m.person=auth.uid() and m.level='owner' and o.active)
$$;
revoke all on function public.stage_access(text,boolean) from public,anon;
grant execute on function public.stage_access(text,boolean) to authenticated;
create policy brand_owner_boundary on storage.objects as restrictive for all to authenticated
 using (bucket_id<>'brand-v1' or public.stage_access(split_part(name,'/',1),false))
 with check (bucket_id<>'brand-v1' or public.stage_access(split_part(name,'/',1),true));
create policy brand_private on storage.objects as restrictive for all to anon
 using (bucket_id<>'brand-v1') with check (bucket_id<>'brand-v1');
notify pgrst,'reload schema';
commit;
