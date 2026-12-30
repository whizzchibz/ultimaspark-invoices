import assert from 'node:assert/strict'
import {onRequest} from './functions/api/[[path]].js'
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+'sample'}
const call=(path,headers={},config=env)=>onRequest({request:new Request('https://example.org/api/'+path,{method:'POST',headers}),env:config})
let hits=0
global.fetch=async(url,options)=>{
 hits++
 assert.equal(url.origin,env.SUPABASE_URL)
 assert.equal(options.headers.get('apikey'),env.SUPABASE_PUBLISHABLE_KEY)
 assert.equal(options.headers.has('cookie'),false)
 assert.equal(options.headers.has('authorization'),url.pathname.includes('workspace'))
 return Response.json({ok:true},{headers:{apikey:'hidden'}})
}
assert.equal((await call('auth/v1/admin/users')).status,404)
assert.equal((await call('auth/v1/signup',{origin:'https://bad.example'})).status,403)
assert.equal((await call('rest/v1/rpc/workspace')).status,401)
assert.equal((await call('auth/v1/signup',{},{})).status,503)
assert.equal((await call('auth/v1/token?grant_type=password',{authorization:'Bearer local',cookie:'test'})).status,200)
const result=await call('rest/v1/rpc/workspace',{authorization:'Bearer aaa.bbb.ccc'})
assert.equal(result.status,200)
assert.equal(result.headers.has('apikey'),false)
assert.match(result.headers.get('cache-control'),/no-store/)
assert.equal(hits,2)

const {issue,valid}=await import('./challenge.mjs')
const secret=crypto.randomUUID(),number=await issue(secret)
assert.ok(await valid(secret,number))
assert.ok(!await valid(secret,{...number,code:'000000'}))
assert.ok(!await valid(secret,{...number,expires:0}))
assert.ok(!await valid(crypto.randomUUID(),number))

const password=crypto.randomUUID()
const digest=(await import('node:crypto')).createHash('sha1').update(password).digest('hex').toUpperCase()
let count=4,forwarded=0
global.fetch=async(url,o)=>{
 if(typeof url==='string'){
  assert.equal(url,'https://api.pwnedpasswords.com/range/'+digest.slice(0,5))
  assert.equal(o.redirect,'manual')
  assert.equal(o.headers['Add-Padding'],'true')
  assert.equal(o.headers.authorization,undefined)
  assert.equal(o.body,undefined)
  if(count===-3)return Response.redirect('https://example.invalid/')
  if(count===-1)throw Error()
  if(count===-2)return new Response('invalid')
  return new Response('A'.repeat(35)+':1\r\n'+digest.slice(5)+':'+count)
 }
 assert.equal(url.pathname,'/functions/v1/account-admin')
 assert.equal(o.method,'POST')
 assert.equal(JSON.parse(o.body).action,forwarded===0?'register':'change')
 forwarded++
 assert.equal(JSON.parse(o.body).password,password)
 return Response.json({})
}
for(const [method,path] of [['POST','signup'],['PUT','user']]){
 for(const [n,status] of [[4,422],[-1,503],[-2,503],[-3,503],[0,200]]){
  count=n
  const request=new Request('https://example.org/api/auth/v1/'+path,{method,headers:{authorization:'Bearer aaa.bbb.ccc'},body:JSON.stringify({password,data:{number}})})
  assert.equal((await onRequest({request,env:{...env,NUMBER_SECRET:secret}})).status,status)
 }
}
assert.equal(forwarded,2)
console.log('PASS leaked password, padding, outages and safe forwarding')

const verify=number=>onRequest({request:new Request('https://example.org/api/verify-number',{method:'POST',body:JSON.stringify(number)}),env:{NUMBER_SECRET:secret}})
assert.equal((await verify(number)).status,204)
assert.equal((await verify({...number,expires:0})).status,400)

const health=()=>onRequest({env,request:new Request('https://example.org/api/health')})
global.fetch=async(url,o)=>{
 assert.equal(url,env.SUPABASE_URL+'/auth/v1/settings')
 assert.deepEqual(o.headers,{apikey:env.SUPABASE_PUBLISHABLE_KEY})
 return Response.json({external:{email:true}})
}
assert.equal((await health()).status,204)
global.fetch=async()=>new Response('private',{status:401})
const unavailable=await health()
assert.equal(unavailable.status,502)
assert.ok(!(await unavailable.text()).includes('private'))
