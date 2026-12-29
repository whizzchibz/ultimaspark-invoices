const {chromium}=require('playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:360,height:780},isMobile:true})
 p.setDefaultTimeout(5000)
 const {issue,valid}=await import('./challenge.mjs')
 const secret=crypto.randomUUID()
 let submits=0
 await p.route('**/*',async r=>{
 const path=new URL(r.request().url()).pathname
 if(path==='/api/challenge')return r.fulfill({json:{sitekey:'mock'}})
 if(path.endsWith('/turnstile/v0/api.js'))return r.fulfill({contentType:'application/javascript',body:"window.turnstile={render:()=>1,remove(){},getResponse:()=>'local-response',reset(){}}"})
 if(path==='/api/number')return r.fulfill({json:await issue(secret)})
 if(path==='/api/auth/v1/signup'){
  const d=r.request().postDataJSON()
  assert.ok(await valid(secret,d.data.number));assert.equal(d.gotrue_meta_security.captcha_token,'local-response')
  submits++
  return r.fulfill({json:{user:{id:'example',email:d.email},access_token:'local',token_type:'bearer',refresh_token:'sample',expires_in:3600}})
 }
 if(path==='/api/rest/v1/rpc/workspace')return r.fulfill({json:{trusted:false,chief:false,email:'personal@example.org',workspaces:[],invites:[]}})
 const file='public'+(path==='/'?'/index.html':path)
 if(fs.existsSync(file))return r.fulfill({path:file})
 return r.abort()
 })
 await p.goto('https://local.example/')
 const register=p.getByRole('button',{name:'Create account'})
 await register.click()
 await p.waitForFunction(()=>document.getElementById('digits').textContent.length===6)
 for(const [key,value] of Object.entries({name:'Personal',email:'personal@example.org',password:'example-pass-123',confirm:'example-pass-123',digits:'000000'}))await p.locator('[name='+key+']').fill(value)
 await register.click()
 await p.getByText(/digits do not match/).waitFor()
 assert.equal(submits,0)
 await p.locator('#numberInput').fill(await p.locator('#digits').textContent())
 await register.click()
 await p.getByText('Set up your business').waitFor()
 assert.equal(submits,1)
 assert.ok(await p.evaluate(()=>document.querySelector('main').scrollWidth<=innerWidth))
 console.log('PASS local personal registration and onboarding')
 }finally{await b.close()}
})()
