const {chromium}=require('playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:360,height:780},isMobile:true})
 p.setDefaultTimeout(5000)
 const {issue,valid}=await import('./challenge.mjs')
 const secret=crypto.randomUUID()
 let submits=0,adminTest=false
 const actions=[]
 const row={id:crypto.randomUUID(),email:'person@example.org',name:'Example user',created:new Date().toISOString(),spaces:[{id:crypto.randomUUID(),name:'Design',role:'owner',active:true}]}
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
 if(adminTest&&path==='/api/auth/v1/token')return r.fulfill({json:{user:{id:'admin',email:'chief@example.org'},access_token:'admin-example',token_type:'bearer',refresh_token:'mock',expires_in:3600}})
 if(adminTest&&path==='/api/rest/v1/rpc/workspace'){
  const op=r.request().postDataJSON().op
  return r.fulfill({json:op==='home'?{trusted:true,chief:true,email:'chief@example.org',workspaces:[],invites:[]}:op==='read'?{entries:[],payments:[],team:[],events:[],role:'review',settings:{name:'Design',currency:'USD',zone:'UTC'}}:[]})
 }
 if(path==='/api/rest/v1/rpc/account_control'){
  if(r.request().postDataJSON().command==='verify'){actions.push('verify');row.verified=true}
  return r.fulfill({json:{total:1,users:[row]}})
 }
 if(path==='/api/functions/v1/account-admin'){
  const d=r.request().postDataJSON();actions.push(d.action);row.suspended=d.action==='suspend'
  return r.fulfill({json:{message:'Account updated'}})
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
 adminTest=true
 await p.evaluate(()=>localStorage.clear())
 await p.reload()
 await p.locator('[name=email]').fill('chief@example.org')
 await p.locator('[name=password]').fill(crypto.randomUUID())
 await p.waitForFunction(()=>window.turnstile)
 const hit=name=>p.getByRole('button',{name,exact:true}).click()
 await hit('Sign in')
 await hit('Platform admin')
 for(const name of ['Verify manually','Reset password','Suspend account','Restore account','Delete account']){
  await p.locator('.accountRow summary').click()
  await hit(name)
  if(name==='Reset password'){
   const pass=crypto.randomUUID()
   for(const k of ['password','repeat'])await p.locator('#modal [name='+k+']').fill(pass)
  }
  if(name==='Delete account')await p.locator('#modal [name=confirm]').fill(row.email)
  await p.locator('#modal button[type=submit]').click()
  await p.waitForSelector('details:not([open])')
 }
 assert.deepEqual(actions,['verify','reset','suspend','restore','delete'])
 await p.locator('summary').click()
 await hit('View workspace')
 await p.getByRole('button',{name:'End review'}).waitFor()
 assert.equal(await p.getByRole('button',{name:'Create',exact:true}).count(),0)
 console.log('PASS admin controls and workspace review')
 console.log('PASS local personal registration and onboarding')
 }finally{await b.close()}
})()
