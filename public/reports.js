
if(top===window)location.replace('/?view=reports');
const el=id=>document.getElementById(id)
const format=(n,c)=>c+' '+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const zone=parent.reportBrand().zone||'Africa/Lagos';const wat=iso=>new Intl.DateTimeFormat('sv-SE',{dateStyle:'short',timeStyle:'medium',timeZone:zone}).format(new Date(iso))
function shareButton(container,r){
 if(!r.shareId)return
 const button=add(container,'button','Share PDF','shareDocument')
 button.type='button'
 button.addEventListener('keydown',e=>e.stopPropagation())
 button.onclick=async e=>{
  e.stopPropagation()
  button.disabled=true
  try{await parent.shareReportDocument(r.shareId)}catch(err){alert(err.message)}finally{button.disabled=false}
 }
}
const add=(parent,tag,text,cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n);return n}
let cancelled=false,balances=[],overview=true,raw=[],filtered=[],me,ready=false,loaded=''
async function request(path){return parent.reportSource(path)}
function reportUnits(){return [...new Set(['USD','NGN',...balances.map(r=>r.currency),...raw.map(r=>r.currency)])]}
function dualCard(title,key){
 const card=add(el('summary'),'div','','dualCard')
 add(card,'span',title)
 for(const code of reportUnits()){
 const rows=filtered.filter(r=>r.currency===code)
 const total=key?rows.reduce((sum,r)=>sum+BigInt(r[key]),0n):0n
 const value=el('unit').value&&el('unit').value!==code?'—':key?(total/100n).toLocaleString('en-US')+'.'+String(total%100n).padStart(2,'0'):rows.length
 const side=add(card,'strong',code+' '+value)
 side.title=code+' '+value
 }
}
const chosen=new Set()
function selectionTools(root){
 const options=filtered.filter(r=>r.cancelled&&r.owner===me.id)
 if(!options.length)return
 const bar=add(root,'div','','batchTools')
 const label=add(bar,'label',''),all=add(label,'input','')
 all.type='checkbox';label.append('Select all ('+options.length+')')
 const remove=add(bar,'button','Delete selected')
 function update(){
 all.checked=chosen.size===options.length
 all.indeterminate=chosen.size>0&&!all.checked
 remove.disabled=!chosen.size
 remove.textContent='Delete selected ('+chosen.size+')'
 }
 bar.update=update
 all.onchange=()=>{
 chosen.clear()
 for(const input of root.querySelectorAll('.cancelledTools input')){
 input.checked=all.checked
 if(input.checked)chosen.add(input.value)
 }
 update()
 }
 remove.onclick=async()=>{
 const rows=options.filter(r=>chosen.has(r.invoice))
 try{await parent.reportDelete(rows.map(r=>r.invoice));await load()}catch(e){alert(e.message)}
 }
 update()
}

function reset(){
 chosen.clear()
 filtered=[];el('summary').replaceChildren();el('records').replaceChildren();el('caption').textContent=''
 el('csv').disabled=el('printReport').disabled=true
}
function show(){try{drawReport()}finally{exportState()}}
function drawReport(){
 reset();if(!ready)return
 const start=el('from').value,end=el('through').value,c=el('unit').value,q=el('find').value.toLowerCase().trim(),owner=el('scope').value
 el('msg').textContent=''
 if(start&&end&&start>end){el('msg').textContent='Choose an end date on or after the start date.';return}
 filtered=(overview?balances:raw).filter(r=>{
 if(overview&&Boolean(r.cancelled)!==cancelled)return false
 const d=cancelled?wat(r.cancelled).slice(0,10):r.local.slice(0,10)
 return (!start||d>=start)&&(!end||d<=end)&&(!c||r.currency===c)&&(owner==='*'||owner===r.owner)&&[r.payer,r.invoice,r.receipt,r.description].some(x=>x?.toLowerCase().includes(q))
 })
 if(overview){
 const root=el('records')
 dualCard(cancelled?'Cancelled invoice amount':'Amount invoiced','total');dualCard('Amount paid','amount');dualCard(cancelled?'Cancelled balance':'Balance to be paid','balance')
 el('caption').textContent=[(cancelled?'Cancelled · ':'')+filtered.length+(filtered.length===1?' invoice':' invoices'),el('scope').selectedOptions[0].textContent,(start||'Beginning')+' – '+(end||'All dates'),q?'Search: '+q:'','Updated '+loaded+' '+zone+''].filter(Boolean).join(' · ')
 if(!filtered.length){el('msg').textContent='No invoices match these filters.';return}
 el('csv').disabled=el('printReport').disabled=false
 if(cancelled&&parent.reportAdmin())selectionTools(root)
 const head=add(root,'div','','line head invoiceRow')
 for(const x of [cancelled?'Invoice / cancelled '+zone+'':'Invoice / date','Payer / account','Invoiced','Paid',cancelled?'Cancelled balance':'Balance to be paid'])add(head,'span',x)
 for(const r of filtered){
 const row=add(root,'div','','line invoiceRow'),cell=(text,detail)=>add(add(row,'span',text),'small',detail)
 row.tabIndex=0;row.setAttribute('role','button');row.title='View full invoice'
 row.onclick=()=>parent.showDetails(r.invoice,r.owner).catch(e=>alert(e.message))
 row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click()}}
 cell(r.invoice,cancelled?wat(r.cancelled):r.issued);shareButton(row.firstElementChild,r);cell(r.payer,r.account+(cancelled?' · Cancellation reason — '+(r.reason?.trim()||'Not recorded'):''))
 for(const [label,k] of [['Invoiced','total'],['Paid','amount'],[cancelled?'Cancelled balance':'Balance to be paid','balance']]){const n=add(row,'span',format(r[k],r.currency));add(n,'small',label)}
 if(parent.reportAdmin()&&cancelled&&r.cancelled&&r.owner===me.id){
 const bar=add(root,'div','','cancelledTools')
 const label=add(bar,'label',''),input=add(label,'input','')
 input.type='checkbox';input.value=r.invoice;input.setAttribute('aria-label','Select '+r.invoice);label.append('Select')
 input.onchange=()=>{if(input.checked)chosen.add(r.invoice);else chosen.delete(r.invoice);root.querySelector('.batchTools').update()}
 const del=add(bar,'button','Delete invoice')
 del.type='button'
 del.setAttribute('aria-label','Delete invoice '+r.invoice)
 del.onclick=async()=>{
 del.disabled=true
 try{await parent.reportDelete([r.invoice]);await load()}
 catch(e){alert(e.message)}
 finally{del.disabled=false}
 }
 }
 }
 return
 }
 dualCard('Payments');dualCard('Received','amount')
 el('caption').textContent=[el('scope').selectedOptions[0].textContent,(start||'Beginning')+' – '+(end||'Today'),c||'All currencies',q?'Search: '+q:'','Updated '+loaded+' '+zone+''].filter(Boolean).join('  ·  ')
 if(!filtered.length){el('msg').textContent='No payments match these filters.';return}
 el('csv').disabled=el('printReport').disabled=false
 const root=el('records'),head=add(root,'div','','line head')
 for(const x of ['Recorded · '+zone+'','Payer / service','Invoice / receipt','Account / source','Received'])add(head,'span',x)
 for(const r of filtered){
 const row=add(root,'div','','line'),cell=(text,detail,tag='span')=>add(add(row,tag,text),'small',detail)
 cell(r.local,'Event #'+r.event);cell(r.payer,r.category+' · '+r.description)
 cell(r.invoice,r.receipt||'No receipt issued');shareButton(row.lastElementChild,r);cell(r.account,r.source);cell(format(r.amount,r.currency),'Due '+format(r.balance,r.currency),'b')
 }
}
async function load(){
 ready=false;raw=[];reset();el('refresh').disabled=true;el('msg').textContent='Loading payments…'
 try{
 me=await request('/me')
 const admin=me.role!=='user',scope=el('scope'),selected=scope.value
 scope.replaceChildren();el('scopeLabel').hidden=!admin
 if(admin){
 scope.add(new Option('All accounts','*'))
 for(const user of await request('/users'))scope.add(new Option(user.email,user.id))
 if(selected&&Array.from(scope.options).some(o=>o.value===selected))scope.value=selected
 }else scope.add(new Option(me.email,me.id))
 if(previous?.scope&&[...scope.options].some(o=>o.value===previous.scope)){scope.value=previous.scope;previous.scope=null}
 balances=[]
 let before=0
 do{
 const page=await request('/balances',{owner:admin?'*':me.id,before})
 for(const r of page.rows)balances.push({...r,local:r.issued})
 before=page.next
 }while(before)
 balances.sort((a,b)=>b.issued.localeCompare(a.issued)||b.cursor-a.cursor)
 before=0
 do{
 const page=await request('/ledger',{owner:admin?'*':me.id,before})
 for(const r of page.rows)raw.push({...r,local:wat(r.stamp)})
 before=page.next
 }while(before)
 raw.sort((a,b)=>b.stamp.localeCompare(a.stamp)||b.event-a.event)
 loaded=wat(new Date().toISOString());ready=true;show()
 }catch{ready=false;reset();el('msg').textContent='Unable to load the complete report. Please refresh.'}
 finally{el('refresh').disabled=false}
}
function quote(value){
 let s=String(value??'')
 if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s
 return '"'+s.replaceAll('"','""')+'"'
}
function allSections(){
 const get=k=>el(k).value
 const start=get('from'),end=get('through'),unit=get('unit'),owner=get('scope'),query=get('find').trim().toLowerCase()
 return ['Invoice balances','Payment log','Cancelled invoices'].map((name,i)=>{
 const rows=(i===1?raw:balances).filter(r=>{
 if(i!==1&&!!r.cancelled!==(i===2))return false
 const date=(i===2?wat(r.cancelled):r.local).slice(0,10)
 return (!start||date>=start)&&(!end||date<=end)&&(!unit||unit===r.currency)&&(owner==='*'||owner===r.owner)&&[r.invoice,r.receipt,r.payer,r.description].some(v=>v?.toLowerCase().includes(query))
 })
 return {name,rows,i}
 })
}
function exportState(){
 const all=el('exportFormat').value==='all'
 el('csv').disabled=!ready||(all?!allSections().some(s=>s.rows.length):!filtered.length)
}
el('exportFormat').onchange=exportState


const brandImg=new Image();if(parent.reportBrand().logo)brandImg.src=parent.reportBrand().logo
function reportPDF(combined=false){
 if(!ready||(!combined&&!filtered.length))return
 const sections=combined?allSections():null
 const pdf=new parent.jspdf.jsPDF({unit:'pt',format:'a4',compress:true})
 const canvas=document.createElement('canvas')
 canvas.width=1680;canvas.height=2376
 const ctx=canvas.getContext('2d')
 ctx.scale(2,2)
 const ink='#103934',muted='#496865',green='#007963',gold='#bf760e',light='#edf5f2',white='#ffffff'
 const title=combined?'Combined report':cancelled?'Cancelled invoices':overview?'Invoice balances':'Payment log'
 const range=(el('from').value||'Beginning')+'  –  '+(el('through').value||'Today')
 const groups=reportUnits().map(code=>({code,rows:filtered.filter(r=>r.currency===code)})).filter(g=>g.rows.length)
 const cash=n=>{const a=BigInt(n);return (a/100n).toLocaleString('en-US')+'.'+String(a%100n).padStart(2,'0')}
 const sum=(rows,k)=>rows.reduce((a,r)=>a+BigInt(r[k]),0n)
 function rect(x,y,w,h,color,r=0){
 ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
 }
 function text(value,x,y,size=16,color=ink,bold=false,align='left',width=710){
 ctx.font=(bold?'600 ':'400 ')+size+'px Arial, sans-serif'
 ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(String(value??''),x,y,width)
 }
 function wrap(value,width,size=15){
 ctx.font=size+'px Arial, sans-serif'
 const lines=[];let line=''
 for(const ch of String(value||'').replace(/\s+/g,' ')){
 if(ctx.measureText(line+ch).width>width){const cut=line.lastIndexOf(' ');lines.push(cut>0?line.slice(0,cut):line);line=cut>0?line.slice(cut+1):'';if(!line&&ch===' ')continue}
 line+=ch
 }
 if(line)lines.push(line)
 return lines
 }
 let page=0
 function start(section){
 page++;rect(0,0,840,1188,white);rect(0,0,840,9,green)
 const b=parent.reportBrand();if(brandImg.complete&&brandImg.naturalWidth){const scale=Math.min(82/brandImg.naturalWidth,44/brandImg.naturalHeight);ctx.drawImage(brandImg,52,20,brandImg.naturalWidth*scale,brandImg.naturalHeight*scale)}text(b.name,144,51,20,green,true,'left',390)
 text(section,788,54,15,muted,true,'right')
 rect(52,76,736,1,'#d1e1dd')
 }
 function finish(){
 rect(52,1116,736,1,'#d1e1dd')
 text(title+'   /   '+loaded+' '+zone+'',52,1150,14,muted)
 text('Page '+page,788,1150,14,muted,true,'right')
 if(page>1)pdf.addPage()
 pdf.addImage(canvas.toDataURL('image/jpeg',.96),'JPEG',0,0,pdf.internal.pageSize.getWidth(),pdf.internal.pageSize.getHeight())
 }
 if(combined){
 const units=reportUnits().filter(c=>sections.some(s=>s.rows.some(r=>r.currency===c)))
 for(let u=0;u<units.length;u+=2){const coverUnits=units.slice(u,u+2)
 start('FINANCIAL REPORT    /    OVERVIEW')
 rect(0,76,840,114,ink)
 text('Financial overview',52,125,35,white,true)
 text(range,786,124,17,'#acf2d9',true,'right',340)
 text([el('scope').selectedOptions[0].textContent,el('unit').value||'All currencies',el('find').value.trim()].filter(Boolean).join('    /    '),54,164,16,white,false,'left',720)
 for(const {name,rows,i} of sections){
 const y=202+i*287
 text('0'+(i+1),52,y+25,17,green,true)
 text(name,90,y+25,24,ink,true)
 text(['By issue date','By payment date','By cancellation date'][i],786,y+25,15,muted,false,'right')
 for(const [j,code] of coverUnits.entries()){
 const x=52+j*375,top=y+40
 const items=rows.filter(r=>r.currency===code)
 const key=i===1?'amount':'total'
 const cats=[...new Set(rows.map(r=>r.category))],labels=[cats[0]||'—',cats.length>2?'Other':cats[1]||'—'],parts=[items.filter(r=>r.category===cats[0]),items.filter(r=>r.category!==cats[0])]
 const amounts=parts.map(part=>sum(part,key))
 const total=sum(items,key),paid=sum(items,'amount')
 rect(x,top,361,235,'#f0f5f4',15)
 text(code+'   '+['invoiced','received','cancelled invoice amount'][i],x+16,top+25,15,muted,true)
 if(el('unit').value&&el('unit').value!==code){text('Excluded by currency filter',x+16,top+113,17,muted);continue}
 text(cash(total),x+16,top+53,25,ink,true,'left',250)
 text(items.length+(items.length===1?' record':' records'),x+345,top+51,14,muted,false,'right',90)
 const cx=x+71,cy=top+125
 const fraction=total?Number(i===1?amounts[0]:paid)/Number(total):0
 function arc(angle,color){
 ctx.beginPath();ctx.arc(cx,cy,46,-Math.PI/2,-Math.PI/2+angle*2*Math.PI);ctx.strokeStyle=color;ctx.lineWidth=14;ctx.stroke()
 }
 arc(1,total?(i===1?'#5754bb':'#e49a28'):'#d6e2e0')
 if(fraction)arc(fraction,green)
 text(total?(fraction*100).toFixed(1)+'%':'—',cx,cy+1,17,ink,true,'center',73)
 text(i===1?'Group 1':'paid',cx,cy+18,13,muted,false,'center')
 const base=top+161
 for(let k=0;k<4;k++)rect(x+141,base-k*25,205,1,'#cdddda')
 const max=Math.max(1,...amounts.map(Number))
 amounts.forEach((amount,n)=>{
 const bx=x+192+n*103,height=75*Number(amount)/max
 if(height)rect(bx-23,base-height,46,height,n?'#5754bb':green,4)
 text(cash(amount),bx,base-height-8,14,ink,true,'center',98)
 text(labels[n],bx,base+19,14,ink,true,'center',99)
 text(parts[n].length+(parts[n].length===1?' record':' records'),bx,base+34,12,muted,false,'center')
 })
 text(i===1?'Payments recorded in the period':'Paid   '+cash(paid)+'     /     '+(i===2?'Cancelled balance   ':'Due   ')+cash(sum(items,'balance')),x+16,top+220,14,muted,true,'left',328)
 }
 }
 text('Invoice rings show the paid share. Payment rings show the first category’s share of receipts.',52,1080,15,muted)
 text('Columns compare categories within each currency. No conversion is applied.',52,1101,15,muted)

 finish()}
 }else{

 start('01    /    SUMMARY')
 text(title,52,144,41,ink,true)
 text((cancelled?'Cancellation date':overview?'Invoice date':'Payment date')+'    '+range,54,184,19,muted)
 text(el('scope').selectedOptions[0].textContent+'    •    '+(el('unit').value||'All currencies')+'    •    '+filtered.length+(filtered.length===1?' record':' records'),54,218,16,ink,true)
 if(el('find').value.trim())text('Search    '+el('find').value.trim(),54,248,15,muted)
 let top=278
 for(const [ix,{code,rows}] of groups.entries()){
 if(ix&&ix%2===0){finish();start('SUMMARY · CONTINUED');top=122}
 const total=sum(rows,'total'),paid=sum(rows,'amount'),balance=sum(rows,'balance')
 if(!overview){
 rect(52,top,736,339,light,18)
 text(code,78,top+48,27,green,true)
 text(rows.length+(rows.length===1?' payment':' payments'),760,top+46,17,muted,true,'right')
 }
 if(overview){
 const solo=groups.length===1
 const amber='#e49a28',violet='#5754bb'
 const h=solo?692:340
 rect(52,top,736,h,light,18)
 text(code,78,top+44,26,green,true)
 text(rows.length+(rows.length===1?' invoice':' invoices'),758,top+43,17,muted,true,'right')
 const values=[[cancelled?'Cancelled invoice amount':'Invoiced',total],['Paid',paid],[cancelled?'Cancelled balance':'Outstanding',balance]]
 values.forEach(([label,value],i)=>{
 text(label,78+i*231,top+81,16,muted,false,'left',211)
 text(cash(value),78+i*231,top+114,25,ink,true,'left',213)
 })
 const fraction=total?Number(paid)/Number(total):0
 const cx=solo?227:162,cy=top+(solo?364:235),radius=solo?111:62
 const ring=(from,to,color)=>{
 ctx.beginPath();ctx.arc(cx,cy,radius,from,to);ctx.strokeStyle=color;ctx.lineWidth=solo?32:19;ctx.stroke()
 }
 const start=-Math.PI/2
 ring(start,start+Math.PI*2,total?amber:'#d1deda')
 if(paid)ring(start,start+Math.PI*2*fraction,green)
 text(total?(fraction*100).toFixed(1)+'%':'—',cx,cy+2,solo?36:22,ink,true,'center')
 text('paid',cx,cy+(solo?30:21),solo?20:14,muted,false,'center')
 const status=cancelled?'Cancelled balance':'Outstanding'
 if(solo)text('Payment status',cx,top+188,20,ink,true,'center')
 ;['Paid',status].forEach((label,i)=>{
 const x=solo?95:252,y=top+(solo?541:205)+i*(solo?43:55)
 rect(x,y-12,12,12,i?amber:green,3)
 text(label,x+20,y,solo?16:14,muted,true)
 text(total?((i?1-fraction:fraction)*100).toFixed(1)+'%':'—',solo?357:x+20,solo?y:y+19,solo?18:15,ink,true,solo?'right':'left')
 })
 const left=423,right=756,base=top+(solo?530:285),height=solo?275:88
 text('Business categories',left,top+(solo?188:149),solo?20:16,ink,true)
 const cats=[...new Set(rows.map(r=>r.category))],labels=[cats[0],cats.length>2?'Other':cats[1]||'—'],categories=[rows.filter(r=>r.category===cats[0]),rows.filter(r=>r.category!==cats[0])]
 const max=Math.max(1,...categories.map(part=>Number(sum(part,'total'))))
 for(let k=0;k<=4;k++)rect(left,base-height*k/4,right-left,1.2,'#c9dcd8')
 categories.forEach((part,i)=>{
 const x=left+83+i*166
 const value=sum(part,'total'),bar=height*Number(value)/max
 if(bar)rect(x-39,base-bar,78,bar,i?violet:green,Math.min(6,bar/2))
 text(cash(value),x,base-bar-9,solo?18:15,ink,true,'center',155)
 text(labels[i],x,base+23,16,ink,true,'center',148)
 text(part.length+(part.length===1?' invoice':' invoices'),x,base+43,14,muted,false,'center')
 })
 if(solo){
 rect(78,top+615,680,1,'#c9dcd8')
 text(cancelled?'Cancelled invoices are excluded from active balances.':'Columns compare the original invoice amounts for each category.',78,top+654,17,muted)
 }
 }else{
 text('Received   '+cash(paid),78,top+91,25,ink,true)
 text('Largest payments',78,top+130,16,muted,true)
 const rank=[...rows].sort((a,b)=>b.amount-a.amount).slice(0,4)
 rank.forEach((r,i)=>{
 const y=top+165+42*i
 text(r.payer,78,y,16,ink,false,'left',196)
 rect(291,y-14,282,15,'#d5e6e0',4)
 rect(291,y-14,282*r.amount/(rank[0].amount||1),15,green,4)
 text(cash(r.amount),760,y,16,ink,true,'right',172)
 })
 }
 top+=359
 }
 text('Reading this report',52,1030,18,ink,true)
 text('Amounts are grouped by currency without conversion. All times are the workspace time zone.',52,1062,15,muted)
 text('The following pages list the records included in each total.',52,1087,15,muted)
 finish()
 }
 const detailGroups=[]
 if(combined){
 for(const {name,rows,i} of sections){
 if(!rows.length)detailGroups.push({name,i,code:'',rows:[]})
 for(const code of reportUnits()){
 const items=rows.filter(r=>r.currency===code)
 if(items.length)detailGroups.push({name,i,code,rows:items})
 }
 }
 }else detailGroups.push(...groups)
 for(const [index,{code,rows,name,i}] of detailGroups.entries()){
 const isInvoice=combined?i!==1:overview,isCancelled=combined?i===2:cancelled
 let y
 function section(){
 start('0'+(combined?i+1:index+2)+'    /    DETAILS')
 text((code?code+'   /   ':'')+(name||title),52,128,31,ink,true,'left',446)
 text(range,788,127,16,muted,false,'right',285)
 rect(52,159,736,47,ink,7)
 text('Customer and record',67,189,15,white,true)
 ;(isInvoice?[isCancelled?'Invoice amount':'Invoiced','Paid',isCancelled?'Cancelled balance':'Due']:['Invoice total','Received','Due after']).forEach((label,i)=>text(label,461+155*i,189,15,white,true,'right'))
 y=218
 }
 section()
 if(!rows.length)text('No matching records for this section.',66,259,18,muted)
 for(const category of combined?[...new Set(rows.map(r=>r.category))]:[null]){
 const subset=category?rows.filter(r=>r.category===category):rows
 if(!subset.length)continue
 if(category){
 if(y>850){finish();section()}
 rect(52,y,736,43,category==='Work'?light:'#efedff',6)
 text(category+'   /   '+subset.length+(subset.length===1?' record':' records'),67,y+28,18,ink,true,'left',280)
 text((isCancelled?'Cancelled invoices   ':isInvoice?'Invoiced   ':'Received   ')+code+' '+cash(sum(subset,isInvoice?'total':'amount')),771,y+28,17,ink,true,'right',410)
 y+=49
 }
 for(const r of subset){
 const lines=[r.invoice+'    •    '+(isInvoice?r.issued:r.local+' '+zone+''),r.account,r.category+'   /   '+r.description]
 if(isCancelled)lines.push('Cancelled '+wat(r.cancelled)+' '+zone+'')
 if(!isInvoice)lines.push('Event '+r.event+'    /    '+(r.receipt||'No receipt issued')+'    /    '+r.source)
 const notes=lines.flatMap(s=>wrap(s,695))
 const reason=isCancelled?wrap(r.reason?.trim()||'Not recorded',680):[]
 const boxHeight=isCancelled?51+reason.length*21:0
 const h=60+notes.length*21+boxHeight
 if(y+Math.min(h,880)>1090){finish();section()}
 text(r.payer,67,y+27,18,ink,true,'left',246)
 ;[r.total,r.amount,r.balance].forEach((v,i)=>text(cash(v),461+155*i,y+27,16,i===1?green:ink,true,'right',142))
 y+=52
 for(const line of notes){
 if(y>1070){finish();section();text(r.invoice+'  (continued)',67,y+23,16,ink,true);y+=46}
 text(line,67,y,15,muted);y+=21
 }
 if(isCancelled){
 if(y+boxHeight>1090){finish();section();text(r.invoice+'  (continued)',67,y+23,16,ink,true);y+=46}
 rect(52,y,736,boxHeight-8,'#fff3e2',9)
 text('Cancellation reason',68,y+24,16,'#834a0a',true)
 text('Invoice amount    '+code+' '+cash(r.total),770,y+24,16,'#834a0a',true,'right',440)
 reason.forEach((line,n)=>text(line,68,y+48+n*21,15,ink))
 y+=boxHeight
 }
 rect(52,y,736,1,'#ccded9');y+=8
 }
 }
 finish()
 }
 pdf.save('Ultimaspark-'+title.toLowerCase().replaceAll(' ','-')+'-'+loaded.slice(0,10)+'.pdf')
}

el('csv').onclick=()=>{
 if(el('exportFormat').value!=='csv'){try{reportPDF(el('exportFormat').value==='all')}catch(e){el('msg').textContent='PDF export failed. '+e.message}return}
 const rows=overview?[['Invoice date','Account','Account ID','Invoice','Payer','Category','Description','Currency','Amount invoiced','Amount paid',cancelled?'Cancelled balance':'Balance to be paid']]:[['Event ID','Recorded '+zone+'','Recorded UTC','Account','Account ID','Invoice','Receipt','Payer','Category','Description','Currency','Invoice total','Payment','Balance after','Source']]
 if(overview){for(const r of filtered)rows.push([r.issued,r.account,r.owner,r.invoice,r.payer,r.category,r.description,r.currency,...[r.total,r.amount,r.balance].map(n=>(n/100).toFixed(2))])}
 else for(const r of filtered)rows.push([r.event,r.local,r.stamp,r.account,r.owner,r.invoice,r.receipt,r.payer,r.category,r.description,r.currency,...[r.total,r.amount,r.balance].map(n=>(n/100).toFixed(2)),r.source])
 if(cancelled){rows[0].push('Cancelled '+zone+'','Reason');filtered.forEach((r,i)=>rows[i+1].push(wat(r.cancelled),r.reason))}
 const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download=(cancelled?'Ultimaspark-cancelled-':overview?'Ultimaspark-balances-':'Ultimaspark-payments-')+(el('from').value||'start')+'-to-'+(el('through').value||loaded.slice(0,10))+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function changeView(on,voids=false){
 cancelled=voids
 el('voided').setAttribute('aria-pressed',String(voids))
 overview=on;el('summary').classList.toggle('overview',on)
 el('invoices').setAttribute('aria-pressed',String(on&&!voids));el('payments').setAttribute('aria-pressed',String(!on))
 el('basis').hidden=on
 el('note').textContent=voids?'Filtered by cancellation date. Payments remain in the audit log. Cancelled balances are excluded from active totals.':on?'Filter by invoice date. Paid amounts and balances are current.':'Filter by payment date. Each row represents one payment.'
 el('find').placeholder=on?'Payer, invoice or service':'Payer, invoice or receipt'
 show()
}
el('invoices').onclick=()=>changeView(true)
el('payments').onclick=()=>changeView(false)
el('voided').onclick=()=>changeView(true,true)
const keys=['from','through','find','unit','scope','exportFormat']
function reportPosition(){return {overview,cancelled,...Object.fromEntries(keys.map(k=>[k,el(k).value]))}}
addEventListener('pagehide',()=>sessionStorage.setItem('report:'+parent.reportBrand().workspace,JSON.stringify(reportPosition())))
const previous=parent.restoringReport;parent.restoringReport=null
if(previous)for(const k of keys)if(k!=='scope')el(k).value=previous[k]||''
changeView(previous?.overview??true,previous?.cancelled??false)
el('refresh').onclick=load;el('printReport').onclick=()=>window.print()
for(const id of ['find','scope','from','through','unit'])el(id).oninput=show
load()
