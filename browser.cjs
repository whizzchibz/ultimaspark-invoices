const {chromium}=require('playwright-core')
;(async()=>{
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({viewport:{width:390,height:844},isMobile:true})
p.setDefaultTimeout(6800)
p.on('pageerror',e=>console.log('ERROR',e.message));p.on('dialog',d=>d.accept())
const hit=async name=>p.getByRole('button',{name,exact:true}).first().click()
const set=async (key,val)=>p.locator('[name='+key+']').first().fill(val)
try{
await p.goto('http://127.0.0.1:4992')
await p.waitForSelector('main h1')
if(await p.locator('form[data-submit=createOrg]').count()){
 await set('name','Northwind Design');await set('sector','Studio');await set('country','Nigeria')
 await p.locator('[name=image]').setInputFiles('public/spark-192.png');await hit('Create workspace')
}
await hit('Create');await set('customer','Example buyer');await set('email','buyer@example.org');await set('item','Design');await set('price','1200')
await hit('Save invoice')
await hit('Record payment')
await p.locator('#modal [name=amount]').fill('200')
await hit('Record & issue receipt')
await hit('View')
const save=async (label,file)=>{const dl=p.waitForEvent('download',{timeout:4500});await label.click();await (await dl).saveAs(file)}
await save(p.locator('#modal').getByText('Download PDF'),'sample-receipt.pdf')
await hit('Close')
await save(p.locator('main').getByText('Download PDF'),'sample-invoice.pdf')
await hit('More');await hit('Reports')
const f=p.frameLocator('iframe')
await f.locator('#exportFormat').selectOption('all')
await save(f.locator('#csv'),'sample-report.pdf')
await hit('Home');await p.screenshot({path:'dashboard.png'})
for(const width of [320,390]){
 await p.setViewportSize({width,height:720})
 for(const item of ['Home','Invoices','Receipts','Customers','Products & services','Reports','Team & activity','Profile & branding','Payment accounts']){
  if(!['Home','Invoices','Receipts','Reports'].includes(item))await hit('More')
  await hit(item)
  if(item==='Reports')await p.frameLocator('iframe').locator('#csv').waitFor()
  const fit=await p.evaluate(()=>{const a=document.querySelector('#app'),n=document.querySelector('#nav');return [a.scrollWidth,a.clientWidth,n.scrollWidth,n.clientWidth,Math.round(n.getBoundingClientRect().bottom),innerHeight]})
  if(fit[0]>fit[1]+1||fit[2]>fit[3]+1||fit[4]>fit[5]+1)throw Error(item+' overflow '+fit)
 }
}
console.log('PASS phone flow, payment, PDFs, report')
}catch(e){console.log(e.message.slice(0,800),(await p.locator('body').innerText()).slice(-420));process.exitCode=1}
finally{await b.close()}
})()


