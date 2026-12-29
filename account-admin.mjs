// SHA-1 is used only for the Pwned Passwords range protocol.
export async function passwordCheck(password,send=fetch){
 const reject=(status,message)=>Response.json({message},{status,headers:{'Cache-Control':'no-store'}})
 if(typeof password!=='string'||!password||new TextEncoder().encode(password).length>72)
  return reject(422,'Enter a password of up to 72 bytes.')
 try{
  const bytes=await crypto.subtle.digest('SHA-1',new TextEncoder().encode(password))
  const hex=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()
  const r=await send('https://api.pwnedpasswords.com/range/'+hex.slice(0,5),{
   headers:{'Add-Padding':'true','User-Agent':'Ultinvoice-Password-Check'},redirect:'error',signal:AbortSignal.timeout(6000)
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
export async function handle(req, env, send=fetch) {
 const reply=(status,message)=>Response.json({message},{status,headers:{'Cache-Control':'no-store'}})
 if(req.method!=='POST')return reply(405,'POST required')
 const auth=req.headers.get('authorization')
 if(!auth?.startsWith('Bearer '))return reply(401,'Sign in again')
 const data=await req.json().catch(()=>null)
 if(!data||!['reset','suspend','restore','delete'].includes(data.action)||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.id)||typeof data.email!=='string')return reply(400,'Invalid account request')
 if(data.action==='reset'&&(typeof data.password!=='string'||data.password.length<12||new TextEncoder().encode(data.password).length>72))return reply(400,'Use 12 to 72 bytes for the new password')
 if(data.action==='delete'&&data.confirm!==data.email)return reply(400,'Type the account email to confirm')
 const url=env.get('SUPABASE_URL')
 try{
  const gate=await send(url+'/rest/v1/rpc/account_control',{method:'POST',headers:{'Content-Type':'application/json',apikey:env.get('SUPABASE_ANON_KEY'),authorization:auth},body:JSON.stringify({command:data.action,target_id:data.id,expected_email:data.email}),redirect:'error'})
  if(!gate.ok||(await gate.json()).authorized!==true)return reply(403,'Account protected or access denied')
  const key=env.get('SUPABASE_SERVICE_ROLE_KEY')
  const headers={apikey:key,authorization:'Bearer '+key,'Content-Type':'application/json'}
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
  const response=await send(endpoint,{headers,method:remove?'DELETE':'PUT',body:JSON.stringify(payload),redirect:'error'})
  if(!response.ok)return reply(409,'Account update failed. Refresh and retry.')
  return reply(200,'Account updated')
 }catch{return reply(502,'Could not confirm the update. Refresh the directory.')}
}
if(typeof Deno!=='undefined')Deno.serve(req=>handle(req,Deno.env))
