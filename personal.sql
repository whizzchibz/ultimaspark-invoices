begin;
create table stage.trusted_email(person uuid primary key references auth.users on delete cascade, email text not null);
alter table stage.trusted_email enable row level security;
revoke all on stage.trusted_email from public, anon, authenticated;
-- Run once before switching off confirmation, while all prior signups require verification.
insert into stage.trusted_email select id,lower(email) from auth.users where email_confirmed_at is not null and email is not null;
do $migration$
declare src text:=pg_get_functiondef('public.workspace(text,uuid,jsonb)'::regprocedure);
begin
src:=regexp_replace(src,'chief:=[^;]+;', $guard$chief:=exists(select 1 from stage.platform where person=uid) and exists(select 1 from stage.trusted_email where person=uid and email=mail);
 if op in ('accept','invite') and not exists(select 1 from stage.trusted_email where person=uid and email=mail) then raise exception 'Team invitations require a verified email'; end if;$guard$);
src:=replace(src,'''chief'',chief,','''chief'',chief,''trusted'',exists(select 1 from stage.trusted_email where person=uid and email=mail),');
src:=replace(src,'where i.email=mail','where i.email=mail and exists(select 1 from stage.trusted_email where person=uid and email=mail)');
if src not like '%Team invitations require%' or src not like '%''trusted'',exists%' or src not like '%where i.email=mail and exists%' or src like '%chief:=mail%' then raise exception 'Unexpected workspace definition'; end if;
execute src;
end $migration$;
commit;
