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
