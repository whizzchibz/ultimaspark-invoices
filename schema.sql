begin;
create schema stage;
revoke all on schema stage from public, anon, authenticated;
create table stage.org(id uuid primary key default gen_random_uuid(),settings jsonb not null,active boolean not null default true,seq bigint not null default 0,created timestamptz default now());
create table stage.team(org uuid references stage.org,person uuid references auth.users,level text not null check(level in ('owner','admin','accountant','staff','viewer')),primary key(org,person));
create table stage.invite(org uuid references stage.org,email text,level text not null,expires timestamptz not null, primary key(org,email));
create table stage.entry(org uuid references stage.org,kind text,id uuid,data jsonb not null,version int default 1,updated timestamptz default now(),primary key(org,kind,id));
create table stage.payment(org uuid references stage.org,id uuid,invoice uuid not null,receipt text not null,amount bigint check(amount>0),balance bigint check(balance>=0),stamp timestamptz default now(),issuer uuid,method text,reference text,snapshot jsonb,primary key(org,id),unique(org,receipt));
create table stage.events(org uuid,actor uuid,action text,target uuid,stamp timestamptz default now(),note text);
create table stage.platform(person uuid primary key references auth.users);
create index by_invoice on stage.payment(org,invoice);
create index by_person on stage.team(person);
create index by_event on stage.events(org,stamp);
do $$declare n text;begin foreach n in array array['org','team','invite','entry','payment','events','platform'] loop execute format('alter table stage.%I enable row level security',n);end loop;end$$;
create function public.stage_access(workspace text,writing boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from stage.team m join stage.org o on m.org=o.id join auth.users u on m.person=u.id where m.org::text=workspace and m.person=auth.uid() and o.active and u.email_confirmed_at is not null and (not writing or m.level='owner'))
$$;
revoke all on function public.stage_access from public,anon;
grant execute on function public.stage_access to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('brand-v1','brand-v1',false,524288,array['image/png','image/jpeg','image/webp']);
create policy brand_read on storage.objects for select to authenticated using(bucket_id='brand-v1' and public.stage_access(split_part(name,'/',1),false));
create policy brand_add on storage.objects for insert to authenticated with check(bucket_id='brand-v1' and public.stage_access(split_part(name,'/',1),true));
create function public.workspace(op text, w uuid default null, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); mail text; chief boolean; lvl text; orgrow stage.org; kind1 text:=p->>'kind'; eid uuid:=(p->>'id')::uuid; d jsonb:=p->'data'; oldrow stage.entry; x jsonb; gross numeric:=0; total bigint; due bigint; amt bigint; seq1 bigint; payid uuid; targetmail text:=lower(trim(p->>'email')); role1 text:=p->>'role'; output jsonb; isadmin boolean;
begin
 select lower(email) into mail from auth.users where id=uid and email_confirmed_at is not null;
 if mail is null then raise exception 'Verify your email before continuing'; end if;
 chief:=exists(select 1 from stage.platform where person=uid);
 if op='home' then
 return jsonb_build_object('email',mail,'chief',chief,'workspaces',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.settings->>'name','role',m.level,'active',o.active) order by o.created) from stage.org o join stage.team m on m.org=o.id where m.person=uid),'[]'),'invites',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.settings->>'name','role',i.level)) from stage.invite i join stage.org o on o.id=i.org where i.email=mail and i.expires>now() and o.active),'[]'));
 end if;
 if op='create' then
 if coalesce(length(trim(d->>'name')),0) not between 2 and 90 or d?'logo' then raise exception 'Check business name';end if;
 insert into stage.org(settings) values(d) returning id into w;
 insert into stage.team values(w,uid,'owner');
 insert into stage.events values(w,uid,op,w,now(),null);return to_jsonb(w);
 end if;
 if op='platform' and chief then
 return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.settings->>'name','active',o.active,'members',(select count(*) from stage.team where org=o.id),'invoices',(select count(*) from stage.entry where org=o.id and kind='invoice'),'owner',(select u.email from stage.team t join auth.users u on u.id=t.person where org=o.id and level='owner'))) from stage.org o),'[]');
 end if;
 select * into orgrow from stage.org where id=w for update;
 if not found then raise exception 'Workspace unavailable';end if;
 if op='suspend' and chief then
 update stage.org set active=(p->>'active')::boolean where id=w;
 insert into stage.events values(w,uid,op,w,now(),p->>'active');return 'true';
 end if;
 if not orgrow.active then raise exception 'Workspace suspended';end if;
 if op='accept' then
 delete from stage.invite where org=w and email=mail and expires>now() returning level into role1;
 if not found then raise exception 'Invitation unavailable';end if;
 insert into stage.team values(w,uid,role1) on conflict do nothing;
 insert into stage.events values(w,uid,op,uid,now(),role1);return 'true';
 end if;
 select level into lvl from stage.team where org=w and person=uid;
 if lvl is null then
 if chief and op='read' then lvl:='review';insert into stage.events values(w,uid,'platform review',w,now(),null);
 else raise exception 'Access denied';end if;
 end if;
 isadmin:=lvl in ('owner','admin');
 if op='read' then
 return jsonb_build_object('settings',orgrow.settings,'role',lvl,'entries',coalesce((select jsonb_agg(to_jsonb(e) order by updated desc) from stage.entry e where org=w),'[]'),'payments',coalesce((select jsonb_agg(to_jsonb(b) order by stamp desc) from stage.payment b where org=w),'[]'),
 'team',case when isadmin or lvl='review' then (select jsonb_agg(jsonb_build_object('id',person,'email',u.email,'role',level)) from stage.team join auth.users u on u.id=person where org=w) end,
 'pending',case when isadmin then (select jsonb_agg(to_jsonb(i)) from stage.invite i where org=w and expires>now()) end,
 'events',case when isadmin or lvl='review' then (select jsonb_agg(to_jsonb(a)) from (select action,target,note,stamp,u.email from stage.events e left join auth.users u on u.id=e.actor where org=w order by stamp desc limit 100)a) end);
 end if;
 if lvl='viewer' then raise exception 'Read only';end if;
 if op='settings' and lvl='owner' then
 if coalesce(length(trim(d->>'name')),0) not between 2 and 90 or (d->>'logo' is not null and d->>'logo' not like w::text||'/%') then raise exception 'Invalid business settings';end if;
 update stage.org set settings=d where id=w;
 elsif op in ('invite','role','remove','revoke') and isadmin then
 if op in ('invite','role') and (role1 is null or role1 not in ('viewer','staff','accountant','admin') or (role1='admin' and lvl<>'owner')) then raise exception 'Invalid role';end if;
 if op='invite' then
 if targetmail not like '%@%.%' or targetmail=mail then raise exception 'Check email';end if;
 insert into stage.invite values(w,targetmail,role1,now()+interval '7 days') on conflict(org,email) do update set level=excluded.level,expires=excluded.expires where stage.invite.level<>'admin' or lvl='owner';
 elsif op='revoke' then delete from stage.invite where org=w and email=targetmail and (level<>'admin' or lvl='owner');
 elsif op='role' then update stage.team set level=role1 where org=w and person=eid and level<>'owner' and (level<>'admin' or lvl='owner');
 else delete from stage.team where org=w and person=eid and level<>'owner' and (level<>'admin' or lvl='owner');end if;
 if not found then raise exception 'Permission denied';end if;
 else
 if kind1 is null or kind1 not in ('customer','product','invoice') or eid is null then raise exception 'Invalid record';end if;
 select * into oldrow from stage.entry where org=w and kind=kind1 and id=eid;
 if coalesce(oldrow.version,0)<>coalesce((p->>'version')::int,-1) then raise exception 'Record changed. Refresh and try again';end if;
 if op='save' and kind1 in ('customer','product') then
 if coalesce(trim(d->>'name'),'')='' then raise exception 'Name required';end if;
 elsif op in ('draft','issue','final') and kind1='invoice' then
 if oldrow.data->>'state' in ('final','cancelled') then raise exception 'Invoice locked';end if;
 if oldrow.id is null then update stage.org set seq=seq+1 where id=w returning seq into seq1; end if;
 if op<>'draft' then
 if coalesce(trim(d->>'customer'),'')='' or coalesce(d->>'currency','') not in ('USD','NGN','GBP','EUR') or coalesce(jsonb_array_length(d->'items'),0) not between 1 and 100 or nullif(d->>'issued','')::date is null then raise exception 'Customer, date, currency and items required';end if;
 for x in select value from jsonb_array_elements(d->'items') loop
 if coalesce(trim(x->>'name'),'')='' or coalesce((x->>'qty')::numeric,0)<=0 or coalesce((x->>'price')::bigint,-1)<0 then raise exception 'Invalid item';end if;
 gross:=gross+round((x->>'qty')::numeric*(x->>'price')::bigint);
 end loop;
 if coalesce((d->>'discount')::bigint,-1) not between 0 and gross or coalesce((d->>'tax')::numeric,-1) not between 0 and 100 then raise exception 'Check discount and tax';end if;
 total:=round((gross-(d->>'discount')::bigint)*(1+(d->>'tax')::numeric/100));
 if total not between 0 and 9007199254740991 then raise exception 'Invalid total';end if;
 end if;
 d:=d||jsonb_build_object('number',coalesce(oldrow.data->>'number',coalesce(nullif(orgrow.settings->>'prefix',''),'INV')||'-'||to_char(seq1,'FM000000000')),'state',case op when 'draft' then 'draft' when 'issue' then 'saved' else 'final' end,'total',coalesce(total,0),'due',coalesce(total,0),'brand',orgrow.settings,'createdBy',mail,'cancelled',null,'reason',null);
 elsif op='job' and kind1='invoice' and oldrow.id is not null then d:=oldrow.data||jsonb_build_object('job',p->>'job');
 elsif op='pay' and kind1='invoice' and lvl in ('owner','admin','accountant') and oldrow.data->>'state' in ('saved','final') then
 amt:=(p->>'amount')::bigint;due:=(oldrow.data->>'due')::bigint;payid:=(p->>'payment')::uuid;
 if amt is null or amt<=0 or amt>due then raise exception 'Invalid payment amount';end if;
 update stage.org set seq=seq+1 where id=w returning seq into seq1;
 d:=oldrow.data||jsonb_build_object('state','final','due',due-amt);
 insert into stage.payment values(w,payid,eid,'RCT-'||to_char(seq1,'FM000000000'),amt,due-amt,now(),uid,p->>'method',p->>'reference',d||jsonb_build_object('receivedBy',mail));
 elsif op='cancel' and isadmin and kind1='invoice' and oldrow.data->>'state' in ('saved','final') and length(trim(p->>'reason')) between 1 and 300 then
 d:=oldrow.data||jsonb_build_object('state','cancelled','cancelled',now(),'reason',p->>'reason');
 elsif op='delete' and isadmin and (kind1<>'invoice' or oldrow.data->>'state'='cancelled') then
 delete from stage.entry where org=w and id=eid and kind=kind1;
 else raise exception 'Action not permitted';end if;
 if op<>'delete' then
 insert into stage.entry(org,kind,id,data) values(w,kind1,eid,d) on conflict(org,kind,id) do update set data=excluded.data,version=stage.entry.version+1,updated=now() returning to_jsonb(stage.entry.*) into output;
 end if;
 end if;
 insert into stage.events values(w,uid,op,eid,now(),coalesce(p->>'reason',targetmail,role1,kind1));
 return coalesce(output,'true');
end$$;
revoke all on function public.workspace from public,anon;
grant execute on function public.workspace to authenticated;
commit;
