export async function onRequest({request:r,env}) {
 const u=new URL(r.url), path=u.pathname.slice(4), method=r.method
 const fail=status=>Response.json({message:'Request unavailable'},{status,headers:{'cache-control':'no-store'}})
 if(r.headers.has('origin')&&r.headers.get('origin')!==u.origin)return fail(403)
 const auth=method==='POST'&&/^\/auth\/v1\/(signup|recover|token|logout)$/.test(path)
 const user=['GET','PUT'].includes(method)&&path==='/auth/v1/user'
 const rpc=method==='POST'&&path==='/rest/v1/rpc/workspace'
 const logo=['GET','POST'].includes(method)&&/^\/storage\/v1\/object\/(?:authenticated\/)?brand-v1\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.png$/i.test(path)
 if(!auth&&!user&&!rpc&&!logo)return fail(404)
 const bearer=r.headers.get('authorization')||''
 const signed=/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(bearer)
 if(!signed&&(!auth||path.endsWith('/logout')))return fail(401)
 const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key}=env
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!key?.startsWith('sb_publishable_'))return fail(503)
 const dest=new URL(path,url)
 if(auth){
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
  const upstream=await fetch(dest,{method,headers,body:r.body,redirect:'manual'})
  if(upstream.status>=300&&upstream.status<400)return fail(502)
  const out=new Headers({'cache-control':'private, no-store','x-content-type-options':'nosniff'})
  for(const h of ['content-type','retry-after','x-sb-error-code'])if(upstream.headers.has(h))out.set(h,upstream.headers.get(h))
  return new Response(upstream.body,{status:upstream.status,headers:out})
 }catch{return fail(502)}
}
