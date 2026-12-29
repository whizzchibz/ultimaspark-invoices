import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite(),a=crypto.randomUUID(),b=crypto.randomUUID(),id=crypto.randomUUID()
try{
await db.exec("create role authenticated; create role anon;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql as 'select current_setting(''stage.person'')::uuid';create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);insert into auth.users values('"+a+"','a@example.org',now()),('"+b+"','b@example.org',now());")
await db.exec(fs.readFileSync('schema.sql','utf8').replace(/^\uFEFF/,''))
await db.exec(fs.readFileSync('personal.sql','utf8'))
const personal=crypto.randomUUID()
await db.query("insert into auth.users values($1,'personal@example.org',now())",[personal])
await db.query("insert into stage.platform values($1)",[a])
await db.exec('set role authenticated')
async function act(user,op,w=null,p={}){
await db.query("select set_config('stage.person',$1,false)",[user])
return (await db.query('select public.workspace($1,$2,$3) as result',[op,w,JSON.stringify(p)])).rows[0].result}
const w=await act(a,'create',null,{data:{name:'Fresh'}})
assert.equal((await act(a,'home')).chief,true)
assert.equal((await act(personal,'home')).chief,false)
const personalOrg=await act(personal,'create',null,{data:{name:'Personal'}})
await assert.rejects(act(personal,'invite',personalOrg,{role:'viewer',email:'a@example.org'}),/verified email/)
await act(a,'invite',w,{role:'viewer',email:'personal@example.org'})
assert.deepEqual((await act(personal,'home')).invites,[])
await assert.rejects(act(personal,'accept',w),/verified email/)
await assert.rejects(act(personal,'read',w),/Access denied/)
await assert.rejects(act(b,'read',w),/Access denied/)
await assert.rejects(db.query('select * from stage.org'))
const invoice={kind:'invoice',id,version:0,data:{customer:'Sample',currency:'USD',issued:'2026-01-01',items:[{name:'Project',qty:2,price:2500}],discount:0,tax:0}}
let issued=await act(a,'issue',w,invoice)
assert.equal(issued.data.total,5000)
await act(a,'invite',w,{role:'viewer',email:'b@example.org'})
await act(b,'accept',w)
const pay={...invoice,version:1,amount:2000,payment:crypto.randomUUID()}
await assert.rejects(act(b,'pay',w,pay))
await assert.rejects(act(a,'delete',w,pay))
await act(a,'pay',w,pay)
await assert.rejects(act(a,'pay',w,pay))
await assert.rejects(act(a,'pay',w,{...pay,version:2,amount:4000}))
assert.equal((await act(b,'read',w)).payments[0].balance,3000)
await act(a,'cancel',w,{...invoice,version:2,reason:'duplicate'})
await act(a,'delete',w,{...invoice,version:3})
assert.equal((await act(a,'read',w)).entries.length,0)
assert.equal((await act(a,'read',w)).payments.length,1)
await act(a,'remove',w,{id:b})
await assert.rejects(act(b,'read',w))
console.log('PASS isolation, access revoke, invitation, versions, duplicate payment, cancellation, ledger')
}catch(e){console.log(e.message,e.where,e.position);process.exitCode=1}finally{await db.close()}
