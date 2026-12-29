const {spawn,execFileSync}=require('node:child_process')
const fs=require('fs')
const run=f=>execFileSync(process.execPath,[f],{stdio:'inherit'})
run('test.mjs');run('account-test.mjs');run('signup-test.cjs')
const child=spawn(process.execPath,['serve.mjs'],{stdio:['ignore','pipe','inherit']})
let started=false
child.once('exit',()=>{if(!started)process.exitCode=1})
child.stdout.once('data',async()=>{
started=true
try{
run('browser.cjs');run('switch.cjs')
const {chromium}=require('playwright-core'),b=await chromium.launch({channel:'chrome'})
try{
const p=await b.newPage();p.setDefaultTimeout(4000)
p.on('pageerror',e=>console.log(e.message))
await p.goto('http://127.0.0.1:4992/')
const hit=name=>p.getByRole('button',{name,exact:true}).first().click()
await hit('More');await hit('Products & services');await hit('Import catalogue')
await p.locator('[name=catalogue]').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{name:'Sample workshop',price:50000,duration:'2 months',category:'Courses',unit:'per seat',currency:'USD'}]))})
await hit('Import')
await p.getByText('Sample workshop',{exact:true}).waitFor()
await hit('Create')
await p.selectOption('[name=catalog]',{index:1})
await p.locator('#progress').getByText(/Saved/).waitFor()
await p.reload()
await p.locator('[name=price]').waitFor()
require('node:assert/strict').equal(await p.locator('[name=price]').first().inputValue(),'500')
console.log('PASS course catalogue import and draft reload',await p.locator('[name=price]').first().inputValue())
}finally{await b.close()}
}catch(e){console.error(e.message);process.exitCode=1}finally{child.kill()}
})
