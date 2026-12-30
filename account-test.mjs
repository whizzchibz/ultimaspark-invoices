import assert from 'node:assert/strict'
import {handle} from './account-admin.mjs'
const id=crypto.randomUUID(),email='member@example.org',password=crypto.randomUUID()
const env={get:key=>key==='SUPABASE_URL'?'https://example.invalid':key}
let allowed=false, last=null, calls=0
const ticket=crypto.randomUUID()
const send=async(url,opts)=>{
 if(url.endsWith('/password_permit'))return Response.json(ticket)
 if(url.startsWith('https://api.pwnedpasswords.com/range/'))return new Response('F'.repeat(35)+':1')
 if(url.endsWith('/account_control')){
  assert.equal(opts.headers.authorization,'Bearer local')
  assert.ok(!opts.body.includes(password))
  return Response.json({authorized:allowed})
 }
 calls++
 assert.ok(url.endsWith('/users/'+id))
 assert.equal(opts.headers.apikey,'SUPABASE_SERVICE_ROLE_KEY')
 if(!opts.method)return Response.json({id,email})
 last={method:opts.method,body:JSON.parse(opts.body)}
 return Response.json({id})
}
const call=async(action,extra={})=>handle(new Request('https://example.invalid',{method:'POST',headers:{authorization:'Bearer local'},body:JSON.stringify({action,email,id,...extra})}),env,send)
assert.equal((await call('delete',{confirm:email})).status,403)
assert.equal((await call('reset',{password})).status,403)
assert.equal((await call('delete')).status,400)
assert.equal(calls,0)
allowed=true
assert.equal((await call('reset',{password})).status,200)
assert.deepEqual(last,{method:'PUT',body:{password,user_metadata:{_invoice_permit:ticket}}})
await call('suspend')
assert.equal(last.body.ban_duration,'876000h')
await call('restore')
assert.equal(last.body.ban_duration,'none')
await call('delete',{confirm:email})
assert.deepEqual(last,{method:'DELETE',body:{should_soft_delete:true}})
console.log('PASS isolated account admin actions')
