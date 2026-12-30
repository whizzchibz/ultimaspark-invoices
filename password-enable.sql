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
create constraint trigger invoice_require_permit after insert or update of encrypted_password on auth.users
 deferrable initially deferred for each row execute function invoice_internal.require_permit();
commit;
