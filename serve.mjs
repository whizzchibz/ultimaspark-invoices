import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite(),a=crypto.randomUUID(),b=crypto.randomUUID(),id=crypto.randomUUID()
try{
await db.exec("create role authenticated; create role anon;create schema auth;create schema storage;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql as 'select current_setting(''stage.person'')::uuid';create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);insert into auth.users values('"+a+"','a@example.org',now()),('"+b+"','b@example.org',now());")
await db.exec(fs.readFileSync('schema.sql','utf8').replace(/^\uFEFF/,''))
await db.exec(fs.readFileSync('personal.sql','utf8'))
await db.exec("alter table auth.users add column last_sign_in_at timestamptz,add column deleted_at timestamptz,add column banned_until timestamptz,add column created_at timestamptz default now(),add column raw_user_meta_data jsonb;create table auth.sessions(id uuid,user_id uuid);insert into auth.sessions select id,id from auth.users;create function auth.jwt() returns jsonb language sql as 'select jsonb_build_object(''session_id'',auth.uid())';")
await db.exec(fs.readFileSync('accounts.sql','utf8'))
await db.query('insert into stage.platform values($1)',[b])
await db.exec(fs.readFileSync('isolation.sql','utf8'))
await db.exec(fs.readFileSync('security.sql','utf8'))
await db.exec('set role authenticated')
async function act(user,op,w=null,p={}){
await db.query("select set_config('stage.person',$1,false)",[user])
return (await db.query('select public.workspace($1,$2,$3) as result',[op,w,JSON.stringify(p)])).rows[0].result}

const {default:http}=await import('node:http')
const pics=new Map()
http.createServer(async(q,r)=>{
 try{
 const name=q.url.split('?')[0].slice(1)||'index.html'
 if(name==='rpc'){
 let s='';for await(const v of q)s+=v
 const {op,w,p}=JSON.parse(s);const result=await act(a,op,w,p);return r.end(JSON.stringify({data:result}))
 }
 if(name.startsWith('img/')){
 if(q.method==='POST'){const chunks=[];for await(const x of q)chunks.push(x);pics.set(name,Buffer.concat(chunks));return r.end('ok')}
 r.setHeader('Content-Type','image/png');return r.end(pics.get(name))
 }
 if(!/^[\w.-]+$/.test(name))throw Error('invalid')
 const file=name==='reports'?'reports.html':name
 r.setHeader('Content-Type',file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':file.endsWith('png')?'image/png':'text/html; charset=utf-8')
 if(name==='supabase.js')return r.end("const Supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:'demo'}}}}),onAuthStateChange(){}},rpc:async(n,p)=>fetch('/rpc',{method:'POST',body:JSON.stringify(p)}).then(r=>r.json()),storage:{from:()=>({upload:async(path,file)=>{await fetch('/img/'+path,{method:'POST',body:file});return {}},download:async path=>({data:await fetch('/img/'+path).then(r=>r.blob())})})}})}")
 r.end(fs.readFileSync('public/'+file))
 }catch(e){console.log(e.message);r.end(JSON.stringify({error:{message:e.message}}))}
}).listen(4992,'127.0.0.1',()=>console.log('Ready'))
setTimeout(()=>process.exit(),900000)
}catch(e){console.error(e.message);process.exitCode=1}
