// Managed by Supabase. Preserve the caller JWT only on user-scoped requests.
function projectKey(env,privileged=false){
 const group=privileged?'SUPABASE_SECRET_KEYS':'SUPABASE_PUBLISHABLE_KEYS'
 const name=privileged?'ultinvoice_admin_v124':'ultinvoice_pages_v124'
 const value=JSON.parse(env.get(group)||'{}')[name]
 if(typeof value!=='string'||!value.startsWith(privileged?'sb_secret_':'sb_publishable_'))throw Error('Missing project key')
 return value
}
// SHA-1 is used only for the Pwned Passwords range protocol.
export async function passwordCheck(password,send=fetch){
 const reject=(status,message)=>Response.json({message},{status,headers:{'Cache-Control':'no-store'}})
 if(typeof password!=='string'||!password||new TextEncoder().encode(password).length>72)
  return reject(422,'Enter a password of up to 72 bytes.')
 try{
  const bytes=await crypto.subtle.digest('SHA-1',new TextEncoder().encode(password))
  const hex=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()
  const r=await send('https://api.pwnedpasswords.com/range/'+hex.slice(0,5),{
   headers:{'Add-Padding':'true','User-Agent':'Ultinvoice-Password-Check'},redirect:'manual',signal:AbortSignal.timeout(6000)
  })
  if(!r.ok)throw Error()
  const rows=(await r.text()).trim().split(/\r?\n/)
  if(!rows.every(row=>/^[A-F0-9]{35}:\d+$/.test(row))||!rows.some(row=>Number(row.slice(36))>0))throw Error()
  if(rows.some(row=>row.startsWith(hex.slice(5)+':')&&Number(row.slice(36))>0))
   return reject(422,'This password appeared in a data breach. Choose a different, unique password.')
  return null
 }catch{return reject(503,'Password safety check unavailable. Please try again shortly.')}
}
// Supabase Edge Function: account-admin. Privileged credentials stay in Supabase.
// A permit stays inside the backend. Auth must consume it in the password transaction.
async function approved(env,send,person_id,registration,write){
 const key=projectKey(env,true)
 async function rpc(cancel_id){
  const r=await send(env.get('SUPABASE_URL')+'/rest/v1/rpc/password_permit',{
   method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
   body:JSON.stringify({person_id,registration,cancel_id}),redirect:'error'
  })
  if(!r.ok)throw Error()
  return cancel_id?null:await r.json()
 }
 const token=await rpc(null)
 if(typeof token!=='string'||!/^[0-9a-f-]{36}$/.test(token))throw Error()
 try{return await write(token)}finally{await rpc(token)}
}

async function passwordRoute(data,auth,env,send,reply){
 const signup=data.action==='register'
 const url=env.get('SUPABASE_URL')
 const headers={'Content-Type':'application/json',apikey:projectKey(env),'X-Supabase-Api-Version':'2024-01-01'}
 let id=null
 if(signup){
  if(typeof data.email!=='string'||!data.email.trim()||typeof data.captcha!=='string'||!data.captcha)return reply(400,'Complete verification')
  const verified=await send('https://ultinvoice.pages.dev/api/verify-number',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data.number||{}),redirect:'error'
  })
  if(verified.status!==204)return reply(400,'Refresh the number and try again.')
 }else{
  if(!auth?.startsWith('Bearer '))return reply(401,'Sign in again')
  headers.authorization=auth
  const who=await send(url+'/auth/v1/user',{headers,redirect:'error'})
  if(!who.ok||!(id=(await who.json()).id))return reply(401,'Sign in again')
 }
 const denied=await passwordCheck(data.password,send)
 if(denied)return denied
 return approved(env,send,id,signup?data.email:null,async token=>{
  const payload={password:data.password,data:{_invoice_permit:token}}
  if(signup){
   payload.email=data.email
   payload.gotrue_meta_security={captcha_token:data.captcha}
   for(const k of ['name','phone'])if(typeof data[k]==='string')payload.data[k]=data[k]
  }
  const r=await send(url+'/auth/v1/'+(signup?'signup':'user'),{
   method:signup?'POST':'PUT',headers,body:JSON.stringify(payload),redirect:'error'
  })
  const out=await r.json()
  return new Response(JSON.stringify(out,(k,v)=>k==='_invoice_permit'||v===token?undefined:v),{
   status:r.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Supabase-Api-Version':'2024-01-01'}
  })
 })
}
export async function handle(req, env, send=fetch) {
 const reply=(status,message)=>Response.json({message},{status,headers:{'Cache-Control':'no-store'}})
 if(req.method!=='POST')return reply(405,'POST required')
 const auth=req.headers.get('authorization')
 const data=await req.json().catch(()=>null)
 if(['register','change'].includes(data?.action)){
  try{return await passwordRoute(data,auth,env,send,reply)}
  catch{return reply(503,'Password update unavailable. Please retry.')}
 }
 if(!auth?.startsWith('Bearer '))return reply(401,'Sign in again')
 if(!data||!['reset','suspend','restore','delete'].includes(data.action)||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.id)||typeof data.email!=='string')return reply(400,'Invalid account request')
 if(data.action==='reset'&&(typeof data.password!=='string'||data.password.length<12||new TextEncoder().encode(data.password).length>72))return reply(400,'Use 12 to 72 bytes for the new password')
 if(data.action==='delete'&&data.confirm!==data.email)return reply(400,'Type the account email to confirm')
 const url=env.get('SUPABASE_URL')
 try{
  const gate=await send(url+'/rest/v1/rpc/account_control',{method:'POST',headers:{'Content-Type':'application/json',apikey:projectKey(env),authorization:auth},body:JSON.stringify({command:data.action,target_id:data.id,expected_email:data.email}),redirect:'error'})
  if(!gate.ok||(await gate.json()).authorized!==true)return reply(403,'Account protected or access denied')
  const key=projectKey(env,true)
  const headers={apikey:key,'Content-Type':'application/json'}
  const endpoint=url+'/auth/v1/admin/users/'+data.id
  const check=await send(endpoint,{headers,redirect:'error'})
  if(!check.ok)return reply(409,'Refresh the directory and try again')
  const current=await check.json()
  if(current.id!==data.id||current.email!==data.email)return reply(409,'Account changed. Refresh the directory.')
  if(data.action==='reset'){
   const denied=await passwordCheck(data.password,send)
   if(denied)return denied
  }
  const remove=data.action==='delete'
  const payload=remove?{should_soft_delete:true}:data.action==='reset'?{password:data.password}:{ban_duration:data.action==='restore'?'none':'876000h'}
  const write=body=>send(endpoint,{headers,method:remove?'DELETE':'PUT',body:JSON.stringify(body),redirect:'error'})
  const response=data.action==='reset'?await approved(env,send,data.id,null,token=>write({...payload,user_metadata:{_invoice_permit:token}})):await write(payload)
  if(!response.ok)return reply(409,'Account update failed. Refresh and retry.')
  return reply(200,'Account updated')
 }catch{return reply(502,'Could not confirm the update. Refresh the directory.')}
}
if(typeof Deno!=='undefined')Deno.serve(req=>handle(req,Deno.env))
