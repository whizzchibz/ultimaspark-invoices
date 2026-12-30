import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import assert from 'node:assert/strict'
import {handle} from './account-admin.mjs'
const docker=(args,input)=>execFileSync(process.platform==='win32'?'wsl.exe':'docker',[...(process.platform==='win32'?['--exec','docker']:[]),...args],{input,stdio:['pipe','pipe','pipe'],encoding:'utf8',timeout:20000}).trim()
const net='invoice-'+crypto.randomUUID().slice(0,8),pg=net+'-pg',api=net+'-auth',http=net+'-http'
const sql=q=>docker(['exec','-i','-e','PGPASSWORD='+pass,pg,'psql','-h','127.0.0.1','-qAt','-v','ON_ERROR_STOP=1','-U','postgres'],q+'\n')
const secret=crypto.randomUUID(),pass=crypto.randomUUID()
const wait=async fn=>{for(let i=0;i<25;i++){try{if(fn())return}catch{} await new Promise(r=>setTimeout(r,500))}throw Error('local service unavailable')}
const start=(name,args)=>docker(['run','--rm','--network',net,'-d','--name',name,...args])
const jwt=[{alg:'HS256',typ:'JWT'},{role:'service_role',exp:Math.floor(Date.now()/1000)+600}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')
const admin=jwt+'.'+createHmac('sha256',secret).update(jwt).digest('base64url')
function call(path,body,token,method=body?'POST':'GET'){
 const s=docker(['exec','-i',http,'curl','-sS','-w','\\n%{http_code}','-X',method,'-H','Content-Type: application/json',...(token?['-H','Authorization: Bearer '+token]:[]),...(body?['--data-binary','@-']:[]),'http://'+api+':9999/'+path],body?JSON.stringify(body):'')
 return {status:Number(s.slice(-3)),data:JSON.parse(s.slice(0,-3))}
}
let phase='start'
try{
 docker(['network','create','--internal',net])
 start(pg,['-e','POSTGRES_PASSWORD='+pass,'postgres:16-alpine'])
 await wait(()=>sql('select 1;')==='1')
 phase='roles'
 sql("create schema auth;create schema invoice_internal;create role anon;create role authenticated;create role service_role;create role gotrue login password '"+pass+"';alter schema auth owner to gotrue;alter role gotrue set search_path=auth,public;grant usage,create on schema public to gotrue;")
 phase='auth'
 start(api,['-e','GOTRUE_DB_DRIVER=postgres','-e','GOTRUE_DB_DATABASE_URL=postgres://gotrue:'+pass+'@'+pg+':5432/postgres?sslmode=disable','-e','GOTRUE_DB_NAMESPACE=auth','-e','GOTRUE_SITE_URL=http://localhost','-e','API_EXTERNAL_URL=http://localhost','-e','GOTRUE_API_HOST=0.0.0.0','-e','GOTRUE_API_PORT=9999','-e','GOTRUE_JWT_SECRET='+secret,'-e','GOTRUE_JWT_ADMIN_ROLES=service_role','-e','GOTRUE_EXTERNAL_EMAIL_ENABLED=true','-e','GOTRUE_MAILER_AUTOCONFIRM=true','supabase/gotrue:v2.201.0'])
 start(http,['--entrypoint','sleep','curlimages/curl:8.12.1','1200'])
 await wait(()=>call('health').status===200)
 phase='owner'
 const owner=call('signup',{email:'owner@example.org',password:crypto.randomUUID()})
 assert.equal(owner.status,200)
 sql("grant trigger on auth.users to postgres;create schema stage;create table stage.platform(person uuid);create table stage.trusted_email(person uuid,email text);insert into stage.platform select id from auth.users;insert into stage.trusted_email select id,email from auth.users;")
 phase='migration'
 for(const name of ['prepare','enable'])sql(readFileSync('password-'+name+'.sql','utf8'))
 assert.equal(sql("select has_function_privilege('authenticated','public.password_permit(uuid,text,uuid)','execute') or has_function_privilege('anon','public.password_permit(uuid,text,uuid)','execute');"),'f')
 const email='local@example.org',password=crypto.randomUUID()
 const quote=x=>x==null?'null':"'"+x.replaceAll("'","''")+"'"
const secretKey='sb_secret_'+crypto.randomUUID(),clientKey='sb_publishable_'+crypto.randomUUID()
const keyMap={SUPABASE_SECRET_KEYS:JSON.stringify({ultinvoice_admin_v124:secretKey}),SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({ultinvoice_pages_v124:clientKey})}
 const send=async(url,o)=>{
  if(url.includes('pwnedpasswords.com/'))return new Response('F'.repeat(35)+':1')
  if(url.endsWith('/verify-number'))return new Response(null,{status:204})
  if(url.endsWith('/account_control'))return Response.json({authorized:true})
  if(url.endsWith('/password_permit')){
   const b=JSON.parse(o.body)
   return Response.json(sql('set role service_role;select public.password_permit('+[b.person_id,b.registration,b.cancel_id].map(quote).join(',')+');')||null)
  }
  const r=call(url.split('/auth/v1/')[1],o.body?JSON.parse(o.body):null,o.headers.apikey===secretKey?admin:o.headers.authorization?.slice(7),o.method)
  if(r.status>=400)console.log(phase,r.status,r.data.error_code)
  return Response.json(r.data,{status:r.status})
 }
 const env={get:k=>k==='SUPABASE_URL'?'http://local':keyMap[k]}
 const route=async(body,token)=>{
  const r=await handle(new Request('http://local',{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:JSON.stringify(body)}),env,send)
  if(r.status!==200)console.log(phase,r.status,(await r.clone().json()).message?.slice(0,60));assert.equal(r.status,200)
  return r.json()
 }
 phase='direct registration'
 assert.ok(call('signup',{email,password}).status>=400)
 phase='registration'
 const session=await route({action:'register',email,password,captcha:'local'})
 assert.ok(session.access_token&&!JSON.stringify(session).includes('_invoice_permit'))
 const id=session.user.id,changed=crypto.randomUUID(),reset=crypto.randomUUID()
 phase='direct update'
 assert.ok(call('user',{password:changed},session.access_token,'PUT').status>=400)
 phase='wrong account and expired permits'
 const wrong=sql("select public.password_permit('"+owner.data.user.id+"',null,null);")
 const stale=sql("select public.password_permit('"+id+"',null,null);")
 sql("update invoice_internal.password_permit set expires=now()-interval '1 minute' where token='"+stale+"';")
 for(const token of [wrong,stale,crypto.randomUUID()]){
  assert.ok(call('user',{password:changed,data:{_invoice_permit:token}},session.access_token,'PUT').status>=400)
 }
 sql("select public.password_permit(null,null,'"+wrong+"');")
 phase='change'
 await route({action:'change',password:changed},session.access_token)
 phase='login'
 assert.equal(call('token?grant_type=password',{email,password:changed}).status,200)
 phase='admin reset'
 await route({action:'reset',id,email,password:reset},owner.data.access_token)
 assert.equal(call('token?grant_type=password',{email,password:reset}).status,200)
 phase='soft deletion';assert.ok(call('admin/users/'+id,{should_soft_delete:true},admin,'DELETE').status<300);phase='cleanup';assert.equal(sql("select count(*) from invoice_internal.password_permit;"),'0')
 assert.equal(sql("select count(*) from auth.users where raw_user_meta_data ? '_invoice_permit';"),'0')
 console.log('PASS isolated Supabase Auth registration, direct write denials, login, change, admin reset and permit cleanup')
}catch(e){console.error('Failed phase',phase,e.actual,e.expected,e.stack.split('\n').filter(s=>s.includes('auth-integration.mjs:')).map(s=>s.split('.mjs:').pop()),e.code||e.status,(e.stderr||'').split('\n')[0].replaceAll(pass,'[redacted]').replaceAll(secret,'[redacted]').slice(0,160));process.exitCode=1}
finally{
 for(const name of [http,api,pg])try{docker(['rm','-f',name])}catch{}
 try{docker(['network','rm',net])}catch{}
}
