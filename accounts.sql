begin;
create or replace function stage.allowed(person uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=person and s.id=(auth.jwt()->>'session_id')::uuid and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
$$;
revoke all on function stage.allowed from public,anon,authenticated;
do $guard$
declare src text:=pg_get_functiondef('public.workspace(text,uuid,jsonb)'::regprocedure);
begin
 if position('stage.allowed(uid)' in src)=0 then
 src:=replace(src,'select lower(email) into mail', 'if not stage.allowed(uid) then raise exception ''Account inactive or session expired'';end if; select lower(email) into mail');
 if position('stage.allowed(uid)' in src)=0 then raise exception 'Unexpected workspace';end if;
 src:=replace(src,'if not orgrow.active then','if not orgrow.active and not (chief and op=''read'' and p->>''mode'' is not distinct from ''review'') then');
 src:=replace(src,'if lvl is null then','if chief and op=''read'' and p->>''mode''=''review'' then lvl:=null;end if; if lvl is null then');
 execute src;
 end if;
end $guard$;
create or replace function public.stage_access(workspace text,writing boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select stage.allowed(auth.uid()) and exists(select 1 from stage.team m join stage.org o on m.org=o.id where m.org::text=workspace and m.person=auth.uid() and o.active and (not writing or m.level='owner'))
$$;
create or replace function public.account_control(command text, target_id uuid default null, expected_email text default null, page_index integer default 0, query_text text default '') returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); address text; person_row auth.users; results jsonb;
begin
 if not stage.allowed(actor_id) or not exists(select 1 from stage.platform a join stage.trusted_email t using(person) join auth.users u on a.person=u.id where a.person=actor_id and lower(u.email)=t.email) then raise exception 'Superadmin required';end if;
 if command='list' then
 with people as (select u.id,u.email,u.created_at,u.last_sign_in_at,u.banned_until,u.raw_user_meta_data->>'name' as name
 from auth.users u where u.deleted_at is null and (coalesce(query_text,'')='' or strpos(lower(concat_ws(' ',u.email,u.raw_user_meta_data->>'name')),lower(query_text))>0)),
 batch as (select * from people order by created_at desc,id limit 30 offset (greatest(0,page_index)::bigint*30))
 select jsonb_build_object('total',(select count(*) from people),'users',coalesce(jsonb_agg(jsonb_build_object(
 'id',b.id,'email',b.email,'name',b.name,'created',b.created_at,'last',b.last_sign_in_at,'suspended',coalesce(b.banned_until>now(),false),
 'verified',exists(select 1 from stage.trusted_email where person=b.id and email=lower(b.email)),
 'protected',exists(select 1 from stage.platform where person=b.id),
 'spaces',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.settings->>'name','role',m.level,'active',o.active) order by o.created) from stage.team m join stage.org o on m.org=o.id where m.person=b.id),'[]'::jsonb)
 ) order by b.created_at desc,b.id),'[]'::jsonb)) into results from batch b;
 return results;
 end if;
 if command is null or command not in ('verify','reset','suspend','restore','delete') then raise exception 'Unknown action';end if;
 select * into person_row from auth.users where id=target_id and deleted_at is null for update;
 address:=lower(person_row.email);
 if address is null or address is distinct from lower(expected_email) or target_id=actor_id or exists(select 1 from stage.platform where person=target_id) then raise exception 'Account unavailable or protected';end if;
 if command='verify' then
 if person_row.banned_until>now() then raise exception 'Restore the account first';end if;
 insert into stage.trusted_email values(target_id,address) on conflict(person) do update set email=excluded.email;
 end if;
 insert into stage.events(org,actor,action,target,stamp) values(null,actor_id,case when command='verify' then 'account verified' else 'account request: '||command end,target_id,now());
 return jsonb_build_object('authorized',true);
end $$;
revoke all on function public.account_control from public,anon;
grant execute on function public.account_control to authenticated;
commit;
