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
  const remove=data.action==='delete'
  const payload=remove?{should_soft_delete:true}:data.action==='reset'?{password:data.password}:{ban_duration:data.action==='restore'?'none':'876000h'}
  const response=await send(endpoint,{headers,method:remove?'DELETE':'PUT',body:JSON.stringify(payload),redirect:'error'})
  if(!response.ok)return reply(409,'Account update failed. Refresh and retry.')
  return reply(200,'Account updated')
 }catch{return reply(502,'Could not confirm the update. Refresh the directory.')}
}
if(typeof Deno!=='undefined')Deno.serve(req=>handle(req,Deno.env))
