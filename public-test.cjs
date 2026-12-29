const {chromium}=require('playwright-core')
;(async()=>{
const b=await chromium.launch({channel:'chrome'})
try{for(const width of [360,1440]){
const p=await b.newPage({viewport:{width,height:810},isMobile:width===360})
p.setDefaultTimeout(5500);p.on('pageerror',e=>console.log(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,165))})
const url='https://ultinvoice.pages.dev/'
await p.route('**/*',r=>r.request().url().startsWith(url)||r.request().url().startsWith('https://challenges.cloudflare.com/')?r.continue():r.abort())
const result=await p.goto(url)
console.log(result.status(),result.headers()['x-robots-tag'],await p.title())
await p.getByRole('button',{name:'Create account'}).click()
await p.getByText('Confirm password').waitFor()
await p.waitForFunction(()=>/^\d{6}$/.test(document.getElementById('digits').textContent))
if(/staging|test mode/i.test(await p.locator('body').innerText()))throw Error('Unexpected environment label')
console.log('registration visible',width,await p.evaluate(()=>document.documentElement.scrollWidth))
await p.screenshot({path:'login'+width+'.png'})
await p.getByRole('button',{name:'Back to sign in'}).click()
await p.getByRole('button',{name:'Forgot password'}).click()
await p.getByText('Send reset link').first().waitFor()
}}finally{await b.close()}
})()
