const {chromium}=require('playwright-core')
;(async()=>{
const assert=require('node:assert/strict')
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({viewport:{width:390,height:844},isMobile:true})
p.setDefaultTimeout(6800)
p.on('pageerror',e=>console.log('ERROR',e.message));p.on('dialog',d=>d.accept())
const hit=async name=>p.getByRole('button',{name,exact:true}).first().click()
const set=async (key,val)=>p.locator('[name='+key+']').first().fill(val)
try{
await p.addInitScript(()=>{
 window.shared=[]
 Object.defineProperty(navigator,'canShare',{value:d=>d.files?.length===1&&d.files[0] instanceof File})
 Object.defineProperty(navigator,'share',{value:async({files,text,title,url})=>{
 const file=files[0]
 window.shared.push({name:file.name,type:file.type,start:await file.slice(0,5).text(),size:file.size,text,title,url})
 }})
})
await p.goto('http://127.0.0.1:4992')
await p.waitForSelector('main h1')
if(await p.locator('form[data-submit=createOrg]').count()){
 await set('name','Northwind Design');await set('sector','Studio');await set('country','Nigeria')
 await p.locator('[name=image]').setInputFiles('public/spark-192.png');await hit('Create workspace')
}
await hit('Create');await set('customer','Example buyer');await set('email','buyer@example.org');await set('item','Design');await set('price','1200')
await p.locator('.invoicePage .invTitle').first().waitFor()
assert.equal(await p.locator('.invoicePage .invTitle').first().innerText().then(s=>s.toUpperCase()),'INVOICE')
assert.ok(await p.locator('.invoicePage .invTable').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1))
assert.ok(await p.locator('.invoicePage').first().evaluate(el=>getComputedStyle(el).getPropertyValue('--brand').trim().startsWith('#')))
await hit('Save invoice')
await hit('Record payment')
await p.locator('#modal [name=amount]').fill('200')
await hit('Record & issue receipt')
await hit('View')
const save=async (label,file)=>{const dl=p.waitForEvent('download',{timeout:4500});await label.click();await (await dl).saveAs(file)}
await save(p.locator('#modal').getByText('Download PDF'),'sample-receipt.pdf')
await hit('Close')
await save(p.locator('main').getByText('Download PDF'),'sample-invoice.pdf')
let downloads=0
p.on('download',()=>downloads++)
const share=async (locator,kind)=>{
 await locator.click()
 await p.locator('#modal .shareNow').waitFor()
 await p.locator('#modal [name=email]').fill('')
 const previous=await p.evaluate(()=>window.shared.length)
 await hit('Share PDF via WhatsApp or email')
 await p.waitForFunction(n=>window.shared.length>n,previous)
 const data=await p.evaluate(()=>window.shared.at(-1))
 assert.equal(data.type,'application/pdf')
 assert.equal(data.start,'%PDF-')
 assert.ok(data.size>1000&&data.name.endsWith('.pdf'))
 assert.ok(data.title.startsWith(kind+' ')&&data.title.includes(data.name.slice(0,-4)))
 assert.ok(data.text.includes('Example buyer')&&data.text.includes(kind==='Receipt'?'Thank you for your payment':'Please find attached your invoice'))
 assert.equal(data.url,undefined)
 assert.equal(downloads,0)
 await hit('Close')
}
await share(p.locator('main [data-act=share]').first(),'Invoice')
await hit('Receipts')
await share(p.locator('#rows [data-act=share]').first(),'Receipt')
await hit('View')
await share(p.locator('#modal [data-act=share]'),'Receipt')
await hit('Invoices')
await share(p.locator('#rows [data-act=share]').first(),'Invoice')
await hit('More');await hit('Reports')
const f=p.frameLocator('iframe')
await f.locator('#invoices').click()
await share(f.locator('.shareDocument').first(),'Invoice')
await f.locator('#payments').click()
await share(f.locator('.shareDocument').first(),'Receipt')
console.log('PASS native invoice and receipt attachments on lists, detail and reports')
await f.locator('#exportFormat').selectOption('all')
await save(f.locator('#csv'),'sample-report.pdf')
await hit('Home');await p.screenshot({path:'dashboard.png'})
for(const width of [320,390]){
 await p.setViewportSize({width,height:720})
 for(const item of ['Home','Invoices','Receipts','Customers','Products & services','Reports','Workspace activity','Profile & branding','Payment accounts']){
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


