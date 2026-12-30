import {passwordCheck} from '../../account-admin.mjs'
import {issue,valid} from '../../challenge.mjs'
export async function onRequest({request:r,env}) {
 const u=new URL(r.url), path=u.pathname.slice(4), method=r.method
 const fail=status=>Response.json({message:'Request unavailable'},{status,headers:{'cache-control':'no-store'}})
 if(r.headers.has('origin')&&r.headers.get('origin')!==u.origin)return fail(403)
 if(path==='/challenge'&&method==='GET'){
  if(!env.TURNSTILE_SITE_KEY)return fail(503)
  return Response.json({sitekey:env.TURNSTILE_SITE_KEY},{headers:{'cache-control':'no-store'}})
 }
 if(Number(r.headers.get('content-length'))>(path.startsWith('/auth/')||path.startsWith('/functions/')?16384:2097152))return fail(413)
 if(path==='/verify-number'&&method==='POST'){
  const n=await r.json().catch(()=>null)
  return n&&await valid(env.NUMBER_SECRET,n)?new Response(null,{status:204}):fail(400)
 }
 if(path==='/health'&&method==='GET'){
  const headers={'cache-control':'no-store'}
  try{
   if(!env.SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_')||!env.SUPABASE_URL)return fail(503)
   const probe=await fetch(env.SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY},redirect:'manual'})
   if(!probe.ok)return fail(502)
   return new Response(null,{status:204,headers})
  }catch{return fail(504)}
 }
 let body=r.body
 if(path==='/number'&&method==='GET'){
  if(!env.NUMBER_SECRET)return fail(503)
  return Response.json(await issue(env.NUMBER_SECRET),{headers:{'cache-control':'private, no-store'}})
 }
 if(path==='/auth/v1/signup'&&method==='POST'){
  if(!env.NUMBER_SECRET)return fail(503)
  const data=await r.json().catch(()=>null)
  if(!await valid(env.NUMBER_SECRET,data?.data?.number||{}))return Response.json({message:'Enter the current six digits. Refresh the number if it expired.'},{status:400})
  const denied=await passwordCheck(data.password)
  if(denied)return denied
  body=JSON.stringify({action:'register',email:data.email,password:data.password,captcha:data.gotrue_meta_security?.captcha_token,name:data.data.name,phone:data.data.phone,number:data.data.number})
 }
 const auth=method==='POST'&&/^\/auth\/v1\/(signup|recover|token|logout)$/.test(path)
 const user=['GET','PUT'].includes(method)&&path==='/auth/v1/user'
 const rpc=method==='POST'&&['/rest/v1/rpc/workspace','/rest/v1/rpc/account_control','/functions/v1/account-admin'].includes(path)
 const logo=['GET','POST'].includes(method)&&/^\/storage\/v1\/object\/(?:authenticated\/)?brand-v1\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.png$/i.test(path)
 if(!auth&&!user&&!rpc&&!logo)return fail(404)
 const bearer=r.headers.get('authorization')||''
 const signed=/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(bearer)
 if(!signed&&(!auth||path.endsWith('/logout')))return fail(401)
 const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key}=env
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!key?.startsWith('sb_publishable_'))return fail(503)
 if(user&&method==='PUT'){
  const data=await r.json().catch(()=>null)
  const denied=await passwordCheck(data?.password)
  if(denied)return denied
  body=JSON.stringify({action:'change',password:data.password})
 }
 const protectedWrite=(user&&method==="PUT")||path==="/auth/v1/signup"
 const dest=new URL(protectedWrite?"/functions/v1/account-admin":path,url)
 if(auth&&!protectedWrite){
  if(path.endsWith('/token')){
   const grant=u.searchParams.get('grant_type')
   if(!['password','refresh_token','pkce'].includes(grant))return fail(400)
   dest.searchParams.set('grant_type',grant)
  }else if(path.endsWith('/logout'))dest.searchParams.set('scope','local')
  else dest.searchParams.set('redirect_to',u.origin+'/')
 }
 const headers=new Headers({apikey:key})
 if(signed)headers.set('authorization',bearer)
 for(const h of ['content-type','x-supabase-api-version','x-upsert'])if(r.headers.has(h))headers.set(h,r.headers.get(h))
 try{
  const upstream=await fetch(dest,{method:protectedWrite?"POST":method,headers,body,redirect:'manual'})
  if(upstream.status>=300&&upstream.status<400)return fail(502)
  const out=new Headers({'cache-control':'private, no-store','x-content-type-options':'nosniff'})
  for(const h of ['content-type','retry-after','x-sb-error-code'])if(upstream.headers.has(h))out.set(h,upstream.headers.get(h))
  return new Response(upstream.body,{status:upstream.status,headers:out})
 }catch{return fail(502)}
}
