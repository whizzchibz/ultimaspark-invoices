const api=Supabase.createClient(location.origin+'/api','local',{auth:{storageKey:'ultimaspark-session'}})
const $=id=>document.getElementById(id),app=$('app'),nav=$('nav'),modal=$('modal')
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const uuid=()=>crypto.randomUUID(),currencies=['USD','NGN','GBP','EUR']
const cash=(n,c)=>String(c).replace(/[^A-Z]/g,'')+' '+(Number(n||0)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const cents=x=>Math.round((Number(x)||0)*100)
let me,w,state,biz={},page='home',id='',role,admin,finance,write,editor,delay,serial=Promise.resolve(),notice,loginMode='login',filters={},activeSession
const records=k=>state.entries.filter(x=>x.kind===k),invoices=()=>records('invoice'),get=i=>state?.entries.find(x=>x.id===i)
function today(value=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:biz.zone||'Africa/Lagos'}).format(new Date(value))}
function toast(msg){const t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(notice);notice=setTimeout(()=>t.hidden=true,5000)}
function fail(e){const msg=e.message||String(e);if($('authMsg')&&!modal.open){$('authMsg').textContent=msg;return}if(modal.open){$('error').textContent=msg}else toast(msg)}
async function rpc(op,p={},org=w){
 const {data,error}=await api.rpc('workspace',{op,p,w:org||null});if(error)throw error;return data
}
function btn(label,action,key='',cls=''){return `<button type="button" data-act="${action}" data-key="${esc(key)}" class="${cls}">${esc(label)}</button>`}
function field(label,name,value='',type='text',extra='',cls=''){return `<label class="${cls}">${esc(label)}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`}
function area(label,name,val=''){return `<label class="wide">${label}<textarea name="${name}">${esc(val)}</textarea></label>`}
function opts(items,v){return items.map(i=>{const [key,label]=Array.isArray(i)?i:[i,i];return `<option value="${esc(key)}" ${String(v)===String(key)?'selected':''}>${esc(label)}</option>`}).join('')}
function select(label,name,items,v='',cls=''){return `<label class="${cls}">${label}<select name="${name}">${opts(items,v)}</select></label>`}
const title=(text,actions='')=>`<div class="row"><h1>${esc(text)}</h1><div class="tools">${actions}</div></div>`
const submit=label=>`<button class="primary" type="submit">${esc(label)}</button>`
const empty=label=>`<p class="hint">${esc(label)}</p>`
function popup(name,body,action='',key='',label='Save'){
 modal.innerHTML=`<div class="row"><h2>${esc(name)}</h2>${btn('Close','close')}</div><form data-submit="${action}" data-key="${esc(key)}">${body}<p id="error" role="alert"></p>${action?submit(label):''}</form>`
 if(!modal.open)modal.showModal()
}
let widget,widgetLoader
async function humanCheck(){
 const el=$('botCheck')
 try{
  widgetLoader??=Promise.all([fetch('/api/challenge').then(r=>r.json()),new Promise((ok,bad)=>{
   const script=document.createElement('script')
   script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
   script.onload=ok;script.onerror=bad;document.head.append(script)
  })])
  const [{sitekey}]=await widgetLoader
  if(!el.isConnected)return
  el.textContent=''
  widget=window.turnstile.render(el,{sitekey,size:el.clientWidth<300?'compact':'flexible',theme:'light',action:loginMode})
 }catch{widgetLoader=null;el.textContent='Security check unavailable. Reload the app to retry.'}
}
modal.addEventListener('close',()=>{if(!modal.open&&modal.querySelector('[data-submit="account-reset"]'))modal.replaceChildren()})
let numberCheck
async function refreshNumber(){
 const output=$('digits')
 if(!output)return
 numberCheck=null
 output.textContent='…'
 $('numberInput').value=''
 try{
  const res=await fetch('/api/number',{cache:'no-store'})
  if(!res.ok)throw Error()
  const value=await res.json()
  if(output!==$('digits'))return
  numberCheck=value
  output.textContent=value.code
 }catch{output.textContent='Retry';if($('authMsg'))$('authMsg').textContent='Could not load your number. Tap New number to retry.'}
}
function auth(mode='login'){
 if(widget!=null){window.turnstile.remove(widget);widget=null}
 app.scrollTop=0;loginMode=mode;nav.innerHTML=$('user').innerHTML=''
 const reg=mode==='register',reset=mode==='reset',recover=mode==='recover'
 const label=reg?'Create account':reset?'Send reset link':recover?'Set new password':'Sign in'
 app.innerHTML=`<section class="hero"><div><img src="/spark-192.png" width="65" alt=""><h1>From invoice <br>to paid.</h1><p>Your brand, your customers and your books in one workspace.</p></div><form data-submit="auth"><h2>${label}</h2>${reg?field('Full name','name','','text','required')+field('Phone','phone','','tel'):''}${recover?'':field('Email','email','','email','required autocomplete="email"')}${reset?'':field('Password','password','','password','required minlength="8"')}${reg||recover?field('Confirm password','confirm','','password','required'):''}${reg?'<div class="numberBox"><div class="row"><output id="digits" aria-live="polite"></output><button type="button" data-act="newNumber">New number</button></div><label>Enter the six digits above<input id="numberInput" name="digits" inputmode="numeric" autocomplete="off" required pattern="[0-9]{6}" maxlength="6"></label><p>This opens a personal workspace. Keep your password safe. Email recovery is unavailable for unverified accounts.</p></div>':""}<div id="botCheck" style="margin-top:16px"></div>${submit(label)}<div class="tools">${btn(mode==='login'?'Create account':'Back to sign in','authMode',mode==='login'?'register':'login')}${mode==='login'?btn('Forgot password','authMode','reset'):''}</div><p id="authMsg" role="status"></p></form></section>`
 if(reg)refreshNumber()
 if(!recover)humanCheck()
}
async function sign(data){
 const {email,password,name,phone,confirm,digits}=data
 if(loginMode==='register'){
  if(!numberCheck||numberCheck.expires<Date.now()){await refreshNumber();throw Error('Enter the new number to continue.')}
  if(digits!==numberCheck.code)throw Error('The digits do not match. Try again.')
 }
 if(confirm!==undefined&&confirm!==password)throw Error('Passwords do not match.')
 const captchaToken=widget==null?'':window.turnstile.getResponse(widget)
 if(loginMode!=='recover'&&!captchaToken)throw Error('Complete the security check to continue.')
 const url=location.origin+'/'
 const result=await (loginMode==='register'?api.auth.signUp({email,password,options:{captchaToken,emailRedirectTo:url,data:{name,phone,number:{...numberCheck,code:digits}}}}):loginMode==='reset'?api.auth.resetPasswordForEmail(email,{captchaToken,redirectTo:url}):loginMode==='recover'?api.auth.updateUser({password}):api.auth.signInWithPassword({email,password,options:{captchaToken}}))
 if(widget!=null)window.turnstile.reset(widget)
 if(result.error)throw result.error
 if(loginMode==='reset'||loginMode==='register'&&!result.data.session){$('authMsg').textContent='Check your inbox for the next step.';return}
 await boot()
}
async function boot(){
 const {data}=await api.auth.getSession()
 if(!data.session)return auth()
 activeSession=data.session.user.id
 me=await rpc('home',{},null)
 const key=sessionStorage.getItem('business')
 w=me.workspaces.find(m=>m.id===key&&m.active)?.id||me.workspaces.find(m=>m.active)?.id
 $('user').innerHTML=`<select aria-label="Business workspace" id="workspace">${opts([...me.workspaces.filter(m=>m.active).map(m=>[m.id,m.name]),['new','+ New workspace']],w||'new')}</select>${btn('Sign out','logout')}`
 if(!w){$('user').innerHTML=btn('Sign out','logout');return onboarding()}
 await refresh()
 const locationData=JSON.parse(sessionStorage.getItem('view:'+w)||'{}')
 if(location.pathname==='/reports'||location.pathname==='/reports.html'||location.search==='?view=reports'){history.replaceState(null,'','/');await go(finance?'reports':'home','',false)}else await go(locationData.page||'home',locationData.id||'',false)
}
function onboarding(){app.scrollTop=0;nav.innerHTML='';app.innerHTML=title('Set up your business',(w?btn('Back','endReview'):'')+(me.chief?btn('Platform admin','platform'):''))+settingsForm({email:me.email,zone:'Africa/Lagos',currency:'NGN'},true)}
let reviewing=false
async function refresh(){
 state=await rpc('read',reviewing?{mode:'review'}:{});role=state.role;admin=['admin','owner'].includes(role);finance=admin||['accountant','review'].includes(role);write=!['viewer','review'].includes(role)
 biz=state.settings;if(biz.logo&&role!=='review')await logo(biz.logo)
}
const paths=['M3 10L12 3l9 7v11H3zM9 21v-8h6v8','M5 3h14v18H5zM8 8h8M8 12h8M8 16h5','M12 4v16M4 12h16','M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6M9 12h5','M4 6h16M4 12h16M4 18h16']
function dock(){
 const items=['Home','Invoices',write?'Create':'Customers','Receipts',...(finance?['Reports']:[]),'More']
 nav.style.setProperty('--tabs',items.length)
 nav.innerHTML=items.map((name,i)=>{
 const target=name.toLowerCase()
 const current=page==='detail'?'invoices':page==='edit'?'create':items.some(item=>item.toLowerCase()===page)?page:'more'
 return `<button data-act="${target}" aria-pressed="${current===target}"><svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path d="${name==='Reports'?'M4 20V10h4v10zm6 0V4h4v16zm6 0V7h4v13z':name==='Customers'?'M4 21v-3a8 6 0 0 1 16 0v3M12 3a4 4 0 1 0 .01 0':paths[name==='More'?4:i]}"/></svg>${name}</button>`
 }).join('')
}
async function go(next,key='',save=true){
 if(save)await flush()
 modal.close();editor=null;$('toast').hidden=true
 if(!w&&next!=='platform')return onboarding()
 page=next;id=key
 if(w&&!reviewing)sessionStorage.setItem('view:'+w,JSON.stringify({page,id}))
 dock();app.scrollTop=0;scrollTo(0,0)
 if(next==='platform'&&me.chief)return platform()
 if(next==='edit'&&write)return edit(key)
 if(next==='detail'&&get(key))return details(get(key))
 if(next==='reports'&&finance){window.restoringReport=JSON.parse(sessionStorage.getItem('report:'+w)||'null');return reports()}
 if(next==='team'&&admin)return team()
 if(next==='settings'&&role==='owner'){app.innerHTML=title('Business profile')+settingsForm(biz,false);return}
 if(next==='more'){app.innerHTML=title('Workspace')+`<p>${esc(me.email)} · ${esc(role)}${me.trusted===false?' · Email unverified':''}</p><div class="more">${btn('Customers','customers')+btn('Products & services','products')+(finance?btn('Reports','reports'):'')+(admin?btn('Workspace activity','team'):'')+(role==='owner'?btn('Profile & branding','settings')+btn('Payment accounts','banks'):'')+btn('New business','newOrg')+(me.chief?btn('Platform admin','platform'):'')+btn('Sign out','logout')}</div>`;return}
 if(next==='invoices')return book()
 if(next==='receipts')return receipts()
 if(next==='banks'&&role==='owner')return banks()
 if(['customers','products'].includes(next))return directory(next.slice(0,-1))
 dashboard()
}
const logos=new Map()
async function logo(path){
 if(!path)return ''
 if(logos.has(path))return logos.get(path)
 const {data,error}=await api.storage.from('brand-v1').download(path)
 if(error)throw Error('Logo unavailable. Check your connection.')
 const url=URL.createObjectURL(data);logos.set(path,url);return url
}
function badge(b){return `<div class="profile">${b.logo?`<img data-logo="${esc(b.logo)}" alt="Business logo">`:`<span class="initial">${esc(b.name.slice(0,1).toUpperCase())}</span>`}<div><h2>${esc(b.name)}</h2><small>${esc(b.email)}</small></div></div>`}
function paint(){document.querySelectorAll('[data-logo]').forEach(async img=>{try{img.src=await logo(img.dataset.logo)}catch{img.alt='Logo unavailable'}})}
function settingsForm(b,fresh){
 return `<form class="card" data-submit="${fresh?'createOrg':'settings'}"><h2>Business identity</h2>${b.name?badge(b):''}<div class="fields">${field('Business name','name',b.name,'text','required minlength=2 maxlength=90','wideMobile')+field('Business category','sector',b.sector,'text','required')+field('Business email','email',b.email,'email','required')+field('WhatsApp','phone',b.phone,'tel')+field('Country','country',b.country,'text','required')+select('Default currency','currency',currencies,b.currency)+select('Time zone','zone',[...new Set(['Africa/Lagos','UTC',...Intl.supportedValuesOf('timeZone')])],b.zone)+field('Invoice prefix','prefix',b.prefix||'INV','text','required maxlength=10 pattern="[A-Za-z0-9]+"')+field('Website','website',b.website)+field('Registration number','reg',b.reg)+field('Tax ID','taxid',b.taxid)+field('Brand colour','color',b.color||'#006c55','color')+area('Address','address',b.address)+area('Payment terms','terms',b.terms)+area('Document footer','footer',b.footer||'Thank you for your business.')+field('Authorized signatory','signature',b.signature)+field('Upload logo','image','','file','accept="image/png,image/jpeg,image/webp"')}<div class="wide" id="logoPreview"></div>${b.logo?'<label><input type="checkbox" name="remove"> Remove current logo</label>':''}</div>${submit(fresh?'Create workspace':'Save profile')}</form>`
}
async function imageFile(file){
 if(!file?.size)return
 if(file.size>8000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP under 8 MB.')
 const img=await createImageBitmap(file),cv=document.createElement('canvas'),scale=Math.min(1,420/Math.max(img.width,img.height))
 cv.width=Math.max(1,img.width*scale);cv.height=Math.max(1,img.height*scale);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);img.close()
 return new Promise(resolve=>cv.toBlob(resolve,'image/png'))
}
async function saveSettings(data,fresh){
 const file=await imageFile(data.image);delete data.image
 const d={...(fresh?{banks:[]}:biz),...data}
 if(d.remove)delete d.logo;delete d.remove
 if(fresh){w=await rpc('create',{data:d},null);sessionStorage.setItem('business',w)}
 if(file){
 const path=w+'/'+uuid()+'.png'
 const upload=await api.storage.from('brand-v1').upload(path,file,{contentType:'image/png'})
 if(upload.error){if(fresh)await boot();throw upload.error}
 d.logo=path
 }
 if(!fresh||file)await rpc('settings',{data:d})
 await boot();await go('home');toast('Business saved')
}


function status(d){return d.state==='cancelled'?'Cancelled':d.state==='draft'?'Drafts':!d.due?'Paid':d.total===d.due?'Unpaid':'Partially paid'}
function overdue(d){return d.due>0&&d.dueDate&&d.dueDate<today()&&d.state!=='cancelled'}
function line(a,b,c){return `<div class="list"><div><b>${esc(a)}</b><small>${esc(b)}</small></div>${c}</div>`}
function billLine(r){
 const d=r.data
 return line(d.customer||'New draft',[d.number,d.issued,d.job].join(' · '),`<span><b>${cash(d.total,d.currency)}</b><small>${status(d)}${overdue(d)?' · Overdue':''}</small></span>${btn('Open','detail',r.id)}${d.state!=='draft'&&(write||d.state!=='saved')?btn('Share PDF','share',r.id):''}`)
}
function dashboard(){
 const invoicesAll=invoices().filter(r=>['saved','final'].includes(r.data.state)),period=filters.period||'All time'
 const date=today(),start=period==='Today'?date:period==='This month'?date.slice(0,7)+'-01':period==='This year'?date.slice(0,4)+'-01':period==='Last 7 days'?today(Date.now()-6*86400000):''
 const rows=invoicesAll.filter(r=>r.data.issued>=start&&(!start||r.data.issued<=date)),payments=state.payments.filter(r=>today(r.stamp)>=start&&(!start||today(r.stamp)<=date))
 const codes=[...new Set([biz.currency,...rows.map(r=>r.data.currency),...payments.map(r=>r.snapshot.currency)])]
 const totals=(c,k)=>k==='received'?payments.filter(r=>r.snapshot.currency===c).reduce((s,r)=>s+r.amount,0):rows.filter(r=>r.data.currency===c&&(k!=='overdue'||overdue(r.data))).reduce((s,r)=>s+r.data[k==='total'?'total':'due'],0)
 app.innerHTML=`<div class="row homeIdentity">${badge(biz)}<div class="tools">${write?btn('＋ New invoice','create','','primary'):''}${btn('Refresh','sync')}</div></div><div class="row homeHeading"><h1>Overview</h1>${select('Period','period',['All time','Today','Last 7 days','This month','This year'],period)}</div>`+(finance?`<div class="metrics homeMetrics">${[['Invoiced','total'],['Received','received'],['Outstanding','due'],['Overdue','overdue']].map(([l,k])=>`<div class="card"><small>${l}</small>${codes.map(c=>`<strong>${cash(totals(c,k),c)}</strong>`).join('')}</div>`).join('')}</div><button class="collectionToggle" data-act="collection" aria-controls="collectionPanel" aria-expanded="false">Invoice collection</button><div id="collectionPanel" class="card"><div class="row"><h2>Invoice collection</h2>${btn('View reports','reports')}</div><div class="metrics">${codes.map(c=>{const amt=totals(c,'total'),pct=amt?Math.round(100*(amt-totals(c,'due'))/amt):0;return `<div class="profile"><div class="ring" style="--p:${pct}%"><b>${pct}%</b></div><div>${c} paid<small>${cash(amt-totals(c,'due'),c)}</small></div></div>`}).join('')}</div><small>Invoices by issue date. Receipts by payment date.</small></div>`:'')+`<div class="grid"><section class="card"><div class="row"><h2>Recent invoices</h2>${btn('See all','invoices')}</div>${invoices().slice(0,5).map(billLine).join('')||empty('Create an invoice or start a draft.')}</section><section class="card"><div class="row"><h2>Recent payments</h2>${btn('Receipts','receipts')}</div>${payments.filter(p=>get(p.invoice)).slice(0,5).map(paymentLine).join('')||empty('Payments will appear here.')}</section></div>`
}
function searchBox(){return '<input id="search" type="search" placeholder="Search by name or number" aria-label="Search">'}
function book(){
 const statusList=['All','Drafts','Unpaid','Partially paid','Paid','Overdue','Cancelled']
 const choice=filters.choice||'All',list=invoices().filter(r=>choice==='All'||(choice==='Overdue'?overdue(r.data):status(r.data)===choice))
 app.innerHTML=title('Invoices',write?btn('＋ New invoice','create','','primary'):'')+searchBox()+`<div class="tools">${statusList.map(l=>btn(l,'filter',l,l===choice?'primary':'')).join('')}</div><section class="card" id="rows">${list.map(billLine).join('')||empty('No matching invoices.')}</section>`
}
function paymentLine(r){return line(r.snapshot.customer,r.receipt+' · '+r.snapshot.number+' · '+today(r.stamp),`<b>${cash(r.amount,r.snapshot.currency)}</b>${btn('View','receipt',r.id)}${btn('Share PDF','share',r.id)}`)}
function receipts(){app.innerHTML=title('Receipts',finance&&write?btn('Record payment','invoices'):'')+searchBox()+`<section class="card" id="rows">${state.payments.filter(p=>get(p.invoice)).map(paymentLine).join('')||empty('Open an invoice to record its first payment.')}</section>`}
function directory(k){
 const customer=k==='customer'
 app.innerHTML=title(customer?'Customers':'Products & services',write?btn('＋ Add '+k,'add',k,'primary')+(!customer&&role==='owner'?btn('Import catalogue','importProducts'):''):'')+searchBox()+`<section class="card" id="rows">${records(k).map(r=>line(r.data.name,customer?[r.data.email,r.data.phone].join(' · '):[r.data.category,r.data.duration,cash(r.data.price,r.data.currency)].join(' · '),(customer?btn('History','customer',r.id):'')+(write?btn('Edit','add',r.id):'')+(admin?btn('Delete','erase',r.id,'danger'):''))).join('')||empty('No records yet.')}</section>`
}
function addRecord(key){
 const r=get(key),k=r?.kind||key,d=r?.data||{}
 popup(k==='customer'?'Customer':'Product or service',`<div class="fields">${field('Name','name',d.name,'text','required maxlength=100','wide')+(k==='customer'?field('Email','email',d.email,'email')+field('WhatsApp','phone',d.phone,'tel')+field('Company','company',d.company)+field('Tax ID','taxid',d.taxid)+area('Address','address',d.address)+area('Notes','notes',d.notes):field('Category','category',d.category||'Services','text','required')+field('Duration','duration',d.duration)+field('Unit price','price',(d.price||0)/100,'number','required min=0 step=.01')+select('Currency','currency',currencies,d.currency||biz.currency)+field('Unit','unit',d.unit||'each')+area('Description','description',d.description))}</div>`,'record',key)
}
function banks(){
 app.innerHTML=title('Payment accounts',btn('＋ Add account','bank','','primary'))+biz.banks.map(b=>`<div class="card">${line(b.name+' · '+b.currency,b.holder+' · '+b.number,btn('Edit','bank',b.id)+btn('Remove','bankRemove',b.id,'danger'))}</div>`).join('')
}
function bank(key){
 const b=biz.banks.find(b=>b.id===key)||{}
 popup('Payment account',`<div class="fields">${field('Bank','name',b.name,'text','required')+select('Currency','currency',currencies,b.currency||biz.currency)+field('Account name','holder',b.holder,'text','required')+field('Account number','number',b.number,'text','required')+field('IBAN','iban',b.iban)+field('SWIFT','swift',b.swift)+field('Payment link','link',b.link,'url')+area('Instructions','notes',b.notes)}</div>`,'bank',key)
}
function team(){
 
 app.innerHTML=title('Workspace activity')+empty('Only you and the platform superadmin can view this workspace.')+`<section class="card"><h2>Activity</h2>${(state.events||[]).map(e=>line(e.action+' · '+(e.note||''),e.email+' · '+new Date(e.stamp).toLocaleString(),'' )).join('')}</section>`
}
let directoryPage=0,directoryQuery='',userRows=[]
async function control(command,extra={}){
 const {data,error}=await api.rpc('account_control',{command,...extra})
 if(error)throw error
 return data
}
async function platform(){
 const [orgs,result]=await Promise.all([rpc('platform',{},null),control('list',{query_text:directoryQuery,page_index:directoryPage})])
 if(page!=='platform')return
 if(directoryPage&&!result.users.length){directoryPage--;return platform()}
 userRows=result.users
 const rows=userRows.map(u=>{
  const status=u.protected?'Superadmin':u.suspended?'Suspended':'Active'
  const spaces=u.spaces.map(o=>line(o.name,o.role+(o.active?'':' · Suspended'),btn('View workspace','review',o.id))).join('')
  const actions=u.protected?'':(u.verified||u.suspended?'':btn('Verify manually','account-verify',u.id))+btn('Reset password','account-reset',u.id)+btn(u.suspended?'Restore account':'Suspend account',u.suspended?'account-restore':'account-suspend',u.id)+btn('Delete account','account-delete',u.id,'danger')
  return '<details class="accountRow"><summary><strong>'+esc(u.name||u.email)+'</strong><small>'+esc(u.email)+' · '+status+' · '+(u.verified?'Verified':'Unverified')+' · '+u.spaces.length+' workspace(s)</small></summary><p>Registered '+esc(new Date(u.created).toLocaleDateString())+' · Last sign-in '+(u.last?esc(new Date(u.last).toLocaleString()):'Never')+'</p><div class="tools">'+actions+'</div><h3>Workspaces</h3>'+(spaces||empty('No workspace yet.'))+'</details>'
 }).join('')
 app.innerHTML=title('Platform administration',btn('My workspace',w?'home':'endReview'))+
 '<section class="card"><h2>Registered users · '+result.total+'</h2><form class="tools" data-submit="searchAccounts">'+field('Search by name or email','query',directoryQuery,'search','maxlength=180')+submit('Search')+btn('Clear','clearAccounts')+'</form>'+
 (rows||empty('No matching users.'))+'<div class="tools">'+(directoryPage?btn('Previous','prevAccounts'):'')+((directoryPage+1)*30<result.total?btn('Next','nextAccounts'):'')+'</div></section>'+
 '<section class="card"><h2>Businesses · '+orgs.length+'</h2>'+orgs.map(o=>line(o.name,o.owner+' · '+o.members+' members · '+o.invoices+' invoices',o.active?btn('Review','review',o.id)+btn('Suspend business','suspend',o.id,'danger'):btn('Activate business','activate',o.id))).join('')+'</section>'
}
const accountLabels={verify:'Verify manually',reset:'Reset password',suspend:'Suspend account',restore:'Restore account',delete:'Delete account'}
function accountDialog(action,key){
 const u=userRows.find(row=>row.id===key)
 if(!me.chief||!u||u.protected)throw Error('Account protected')
 const text={verify:'Confirm that you independently verified ownership of this address. Verification does not grant access to other workspaces.',reset:'Use a unique password. Share it privately with the account owner. It will not be emailed.',suspend:'Block this user across all their businesses. Other members retain access.',restore:'Allow this account to sign in again.',delete:'Permanently remove sign-in access. Business records and audit history remain. Arrange another administrator first if this is the only owner.'}
 let body='<p><strong>'+esc(u.email)+'</strong></p>'+empty(text[action])
 if(action==='reset')body+=field('New password','password','','password','minlength=12 maxlength=72 required autocomplete="new-password"')+field('Repeat new password','repeat','','password','required autocomplete="new-password"')
 if(action==='delete')body+=field('Type the email above to confirm','confirm','','email','required autocomplete="off"')
 popup(accountLabels[action],body,'account-'+action,key,accountLabels[action])
}
async function updateAccount(action,key,d){
 const u=userRows.find(row=>row.id===key)
 if(!me.chief||!u||u.protected)throw Error('Account protected')
 if(action==='verify')await control('verify',{target_id:key,expected_email:u.email})
 else{
  if(action==='reset'&&d.password!==d.repeat)throw Error('Passwords do not match')
  if(action==='delete'&&d.confirm!==u.email)throw Error('Enter the exact email shown above')
  const {data,error}=await api.functions.invoke('account-admin',{body:{id:key,email:u.email,action,password:d.password,confirm:d.confirm}})
  if(error){let message;try{message=(await error.context.json()).message}catch{}throw Error(message||'Update not confirmed. Refresh the directory.')}
  if(data?.message!=='Account updated')throw Error('Update not confirmed')
 }
 modal.close();modal.replaceChildren();await platform();toast('Account updated')
}
function edit(key){
 const r=get(key)
 if(r&&['cancelled','final'].includes(r.data.state))return details(r)
 const d=r?.data||{currency:biz.currency,issued:today(),items:[{name:'',qty:1,price:0}],accounts:biz.banks.map(b=>b.id),category:'Work'}
 editor={id:r?.id||uuid(),version:r?.version||0,dirty:false};sessionStorage.setItem('view:'+w,JSON.stringify({page:'edit',id:editor.id}))
 app.innerHTML=title(d.number||'New invoice',btn('Back to invoices','invoices'))+`<div class="bill"><form id="bill" data-submit="saveInvoice">
 <section class="card"><h2>Customer</h2>${select('Saved customer','customerId',[['','Enter manually'],...records('customer').map(x=>[x.id,x.data.name])],d.customerId)}
 <div class="fields">${field('Customer name','customer',d.customer,'text','required','wide')+field('Email','email',d.email,'email')+field('WhatsApp','phone',d.phone,'tel')+area('Billing address','address',d.address)}</div></section>
 <section class="card"><h2>Invoice details</h2><div class="fields">${field('Issue date','issued',d.issued,'date','required')+field('Due date','dueDate',d.dueDate,'date')+select('Currency','currency',currencies,d.currency)+select('Job status','job',['Not started','In progress','On hold','Completed'],d.job)+field('Category','category',d.category,'text','required maxlength=64')+field('Due now (%)','percent',d.percent||100,'number','min=1 max=100 required')}</div>
 ${select('Add from catalogue','catalog',[['','Choose a product or service'],...records('product').map(x=>[x.id,x.data.name+' · '+cash(x.data.price,x.data.currency)])])}
 <div id="lines">${d.items.map(item).join('')}</div>${btn('＋ Add line','line')}
 <div class="fields">${field('Discount','discount',(d.discount||0)/100,'number','min=0 step=.01')+field('Tax (%)','tax',d.tax||0,'number','min=0 max=100 step=.01')+area('Notes','notes',d.notes)}</div></section>
 <section class="card"><h2>Payment instructions</h2>${biz.banks.map(b=>`<label><input type="checkbox" name="accounts" value="${esc(b.id)}" ${d.accounts?.includes(b.id)?'checked':''}> ${esc(b.name+' · '+b.currency)}</label>`).join('')||empty('Add payment accounts in More → Payment accounts.')}<div class="tools">${submit('Save invoice')}${btn('Finalize & download','finalize')}</div><small id="progress">Drafts save automatically</small></section></form><aside id="preview"></aside></div>`
 preview()
}
function item(x){return `<div class="line">${field('Item','item',x.name,'text','required maxlength=220')+field('Qty','qty',x.qty,'number','min=.01 step=.01 required')+field('Price','price',x.price/100,'number','min=0 step=.01 required')+btn('×','drop')}</div>`}
function collect(){
 const f=new FormData($('bill')),d=Object.fromEntries(f)
 d.items=f.getAll('item').map((name,i)=>({name,qty:+f.getAll('qty')[i],price:cents(f.getAll('price')[i])}))
 d.accounts=f.getAll('accounts');d.discount=cents(d.discount);d.tax=+d.tax
 for(const k of ['item','qty','price','catalog'])delete d[k]
 d.total=Math.round((d.items.reduce((a,x)=>a+Math.round(x.qty*x.price),0)-d.discount)*(1+d.tax/100))
 d.due=d.total;d.brand=biz;d.number=get(editor.id)?.data.number||'Preview';return d
}
function preview(){$('preview').innerHTML=paper(collect());paint()}
function changed(){
 if(!editor)return
 preview();editor.dirty=true;clearTimeout(delay);$('progress').textContent='Saving…'
 delay=setTimeout(()=>flush().catch(fail),650)
}
function flush(op='draft'){
 clearTimeout(delay)
 const current=editor
 if(!current||op==='draft'&&!current.dirty)return serial
 const d=collect()
 if(op!=='draft'&&(!$('bill').reportValidity()||d.total<0||!d.items.length))throw Error('Check invoice items and totals.')
 current.dirty=false
 const target=w;const job=serial.then(async()=>{
 const result=await rpc(op,{kind:'invoice',id:current.id,version:current.version,data:d},target)
 current.version=result.version;state.entries=[result,...state.entries.filter(x=>x.id!==result.id)]
 if(editor===current)$('progress').textContent='Saved · '+result.data.number
 return result
 }).catch(e=>{current.dirty=true;if(editor===current)$('progress').textContent='Unsaved · '+e.message;throw e})
 serial=job.catch(()=>{});return job
}

const bankText=d=>d.brand.banks.filter(b=>d.accounts?.includes(b.id)).map(b=>[b.currency+' payment',b.name,b.holder,b.number,b.iban,b.swift,b.link,b.notes].filter(Boolean).join('\n'))
function amounts(d,p){
 const c=d.currency
 return p?[['Invoice total',d.total],['Payment received',p.amount],['Balance after payment',p.balance]]:[['Subtotal',d.items.reduce((s,i)=>s+Math.round(i.qty*i.price),0)],['Discount',d.discount],['Tax ('+d.tax+'%)',d.total-d.items.reduce((s,i)=>s+Math.round(i.qty*i.price),0)+d.discount],['Invoice total',d.total],['Paid',d.total-d.due],[d.state==='cancelled'?'Cancelled balance':'Balance',d.due],...(d.percent<100&&d.due&&d.state!=='cancelled'?[['Due now',Math.max(0,Math.round(d.total*d.percent/100)-(d.total-d.due))]]:[])]
}
function docName(d,p){return p?'Receipt':d.state==='cancelled'?'Cancelled invoice':'Invoice'}
function businessInfo(b){return [b.address,b.phone,b.website,b.reg&&'Reg. '+b.reg,b.taxid&&'Tax ID '+b.taxid].filter(Boolean).join(' · ')}
function invoiceColor(b){return /^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#006c55'}
function inkOn(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
 return r*.2126+g*.7152+b*.0722>.179?'#101114':'#ffffff'
}
function invoiceFooter(b){
 return /^thank you for your business[.!]?$/i.test((b.footer||'').trim())?'':b.footer
}
function billingSections(d){
 const list=[['Notes',d.notes],['Terms & conditions',d.brand.terms]]
 if(d.cancelled||d.state==='cancelled')list.push(['Cancellation reason',d.reason])
 else if(d.due)for(const a of bankText(d)){
  const [label,...rest]=a.split('\n')
  list.push([label.replace('NGN payment','Naira Payment').replace('USD payment','USD Payment'),rest.join('\n')])
 }
 return list.filter(x=>x[1])
}
function invoicePreview(d){
 const b=d.brand,a=invoiceColor(b),money=v=>esc(cash(v,d.currency)),meta=[['Invoice #',d.number||'Draft'],['Issued',d.issued],['Due',d.dueDate]].filter(x=>x[1])
 return `<article class="paper invoicePage" style="--brand:${a};--onBrand:${inkOn(a)}">
 <div class="invHead">${badge(b)}<div>${esc([b.reg&&'Reg. '+b.reg,b.taxid&&'Tax ID '+b.taxid].filter(Boolean).join('\n'))}</div></div>
 <div class="invTitle${d.state==='cancelled'?' long':''}">${esc(docName(d))}</div>
 <div class="invMeta"><div><strong>Invoice to</strong><b>${esc(d.customer||'Customer')}</b>${esc([d.email,d.phone,d.address].filter(Boolean).join('\n'))}</div>
 <div>${meta.map(([k,v])=>`<div class="invPair"><strong>${k}</strong><span>${esc(v)}</span></div>`).join('')}</div></div>
 <div class="invTable"><table><thead><tr><th>#</th><th>Item description</th><th>Price</th><th>Qty.</th><th>Total</th></tr></thead>
 <tbody>${d.items.map((i,n)=>`<tr><td>${n+1}</td><td>${esc(i.name)}</td><td>${money(i.price)}</td><td>${esc(i.qty)}</td><td>${money(Math.round(i.price*i.qty))}</td></tr>`).join('')}</tbody></table></div>
 <div class="invBottom"><div><strong>Thank you for your business.</strong>${billingSections(d).map(([k,v])=>`<div class="invInfo"><strong>${esc(k)}</strong>${esc(v)}</div>`).join('')}</div>
 <div>${amounts(d).map(([k,v])=>`<div class="invPair"><span>${esc(k)}</span><b>${money(v)}</b></div>`).join('')}</div></div>
 <div class="invFoot"><div>${esc([b.phone,b.website,b.address].filter(Boolean).join('  •  ')||b.email)}<br>${esc(invoiceFooter(b))}</div><div>${esc(b.signature)}<strong>Authorised signature</strong></div></div></article>`
}
function drawInvoice(c,doc,cv,d,img,text){
 const b=d.brand,a=invoiceColor(b),ink='#20232b',muted='#484d59',white='#fff',on=inkOn(a),money=v=>cash(v,d.currency)
 const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
 const lines=(value,width,size=16)=>{
  if(!value)return []
  c.font=size+'px Arial'
  const out=[]
  for(const part of String(value).split('\n')){
   let row=''
   for(const word of part.split(/\s+/)){
    if(row&&c.measureText(row+' '+word).width>width){out.push(row);row=''}
    if(row)row+=' '
    for(const ch of word){
     if(row&&c.measureText(row+ch).width>width){out.push(row);row=''}
     row+=ch
    }
   }
   out.push(row)
  }
  return out
 }
 let page=0,y=0
 const contacts=[b.phone,b.website,b.address].filter(Boolean).join('   •   ')
 function start(){
  page++;rect(0,0,840,1188,white)
  if(img){const k=Math.min(111/img.width,70/img.height);c.drawImage(img,62,65-img.height*k/2,img.width*k,img.height*k)}
  else{rect(62,34,61,61,a);text(b.name.slice(0,1).toUpperCase(),92,77,35,on,53,'center',true)}
  const left=img?187:139
  text(b.name,left,61,28,ink,(b.reg||b.taxid?520:778)-left,'left',true)
  text(b.email,left,85,15,muted,520-left)
  text(b.reg?'Reg. '+b.reg:'',778,56,14,muted,240,'right')
  text(b.taxid?'Tax ID '+b.taxid:'',778,79,14,muted,240,'right')
  const title=docName(d).toUpperCase(),width=title==='INVOICE'?220:468
  rect(0,130,715-width,43,a);rect(754,130,86,43,a)
  text(title,735-width/2,173,59,ink,width,'center')
  y=220
  if(page>1){text(d.number+'   /   Continued',62,y,17,muted);y+=27}
 }
 function finish(){
  rect(0,1098,522,4,a);rect(798,1098,42,4,a)
  rect(557,1099,206,1,'#767b83')
  text(b.signature||'',660,1084,17,ink,217,'center',true)
  text('Authorised signature',660,1123,14,ink,215,'center',true)
  text(contacts||b.email,62,1126,14,ink,465,'left',true)
  text(invoiceFooter(b),62,1154,14,muted,603)
  text('Page '+page,778,1154,13,muted,98,'right')
  if(page>1)doc.addPage()
  doc.addImage(cv.toDataURL('image/jpeg',.96),'JPEG',0,0,595.28,841.89)
 }
 function next(){finish();start()}
 start()
 text('Invoice to',62,y,19,ink,355,'left',true)
 let pos=y
 for(const [key,value] of [['Invoice #',d.number],['Issued',d.issued],['Due',d.dueDate]]){
  if(!value)continue
  text(key,506,pos,16,ink,94,'left',true);text(value,778,pos,16,ink,174,'right');pos+=25
 }
 y+=30
 for(const l of lines(d.customer,398,22)){if(y>1040)next();text(l,62,y,22,ink,398,'left',true);y+=26}
 for(const l of lines([d.email,d.phone,d.address].filter(Boolean).join('\n'),404)){if(y>1040)next();text(l,62,y,16,muted,404);y+=21}
 y=Math.max(y,pos)+24
 function head(){
  rect(62,y,716,45,'#30333b')
  for(const [name,x,align] of [['#',87,'center'],['Item description',116,'left'],['Price',549,'right'],['Qty.',596,'center'],['Total',763,'right']])text(name,x,y+29,16,white,246,align,true)
  y+=45
 }
 if(y>949)next()
 head()
 let top=y
 function closeTable(){
  for(const x of [62,777])rect(x,top,1,y-top,'#bec3cc')
  rect(62,y,716,1,'#bec3cc')
 }
 d.items.forEach((i,index)=>{
  const desc=lines(i.name||' ',282,17)
  let first=true
  while(desc.length){
   const compact=d.items.length>5
   const rowH=compact?51:62
   const reserve=index===d.items.length-1&&desc.length<=3?amounts(d).length*30+76:0
   if(y+Math.max(rowH,Math.min(desc.length,3)*22+28)+reserve>1045){closeTable();next();head();top=y}
   const chunk=desc.splice(0,Math.max(1,Math.floor((1045-y-28)/22))),height=Math.max(rowH,chunk.length*22+28),baseline=y+(compact?31:37)
   rect(62,y,716,height,index%2?'#f2f3f5':white)
   if(first){
    text(index+1,87,baseline,15,muted,39,'center')
    text(money(i.price),549,baseline,16,ink,141,'right')
    text(i.qty,596,baseline,16,ink,58,'center')
    text(money(Math.round(i.qty*i.price)),763,baseline,16,ink,131,'right',true)
   }
   chunk.forEach((l,n)=>text(l,116,baseline+n*22,17,ink,282))
   first=false;y+=height
  }
 })
 const sums=amounts(d),blocks=billingSections(d).map(([k,v])=>[k,lines(v,387,15)])
 const need=Math.max(sums.length*30+40,blocks.reduce((h,[k,l])=>h+46+20*l.length,42))
 if(y<724)y=Math.max(y,Math.min(724,1020-need))
 closeTable();y+=35
 if(y+sums.length*30+35>1047)next()
 pos=y
 sums.forEach(([k,v],i)=>{
  const last=i===sums.length-1
  if(last){pos+=12;rect(476,pos-32,364,52,a)}
  text(k,490,pos,last?19:16,last?on:ink,125,'left',last||k==='Invoice total')
  text(money(v),778,pos,last?19:16,last?on:ink,158,'right',true)
  pos+=30
 })
 text('Thank you for your business.',62,y,17,ink,385,'left',true);y+=42
 for(const [k,rows] of blocks){
  if(y+Math.min(20*rows.length+25,170)>1050)next()
  text(k,62,y,16,ink,390,'left',true);y+=23
  for(const row of rows){if(y>1048)next();text(row,62,y,15,muted,390);y+=20}
  y+=23
 }
 finish()
}
function paper(d,p){
 if(!p)return invoicePreview(d)
 const b=d.brand
 return `<article class="paper" style="border-top:6px solid ${/^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#006c55'}">${badge(b)}<small>${esc(businessInfo(b))}</small><br><h2>${docName(d,p)} · ${esc(p?.receipt||d.number)}</h2><p>${esc(p?today(p.stamp)+' · '+p.method+' · '+d.number:d.issued+(d.dueDate?' · Due '+d.dueDate:''))}</p><small>BILL TO</small><b>${esc(d.customer||'Customer')}</b><p>${esc([d.email,d.address].filter(Boolean).join('\n'))}</p>
 ${d.items.map(i=>line(i.name,i.qty+' × '+cash(i.price,d.currency),esc(cash(Math.round(i.qty*i.price),d.currency)))).join('')}
 <section class="accent">${amounts(d,p).map(([l,v])=>`<div class="row">${esc(l)}<b>${esc(cash(v,d.currency))}</b></div>`).join('')}</section><br>
 ${p?empty('Reference · '+(p.reference||p.receipt)):d.cancelled?empty('Cancellation reason · '+d.reason):bankText(d).map(a=>`<p>${esc(a)}</p>`).join('<br>')}
 <p>${esc([d.notes,!p&&b.terms,b.signature,b.footer].filter(Boolean).join('\n'))}</p></article>`
}
function details(r){
 const d=r.data,payments=state.payments.filter(p=>p.invoice===r.id),draft=d.state==='draft',active=!draft&&!d.cancelled
 app.innerHTML=title(d.number,btn('Invoices','invoices'))+`<div class="grid"><div>${paper(d)}</div><div><section class="card"><span class="tag">${status(d)}</span><h2>${esc(d.customer)}</h2>${empty([d.phone,d.job,d.category].filter(Boolean).join(' · '))}
 <div class="tools">${write&&['saved','draft'].includes(d.state)?btn('Edit','edit',r.id):''}${write?btn('Job status','job',r.id):''}${finance&&active&&d.due&&write?btn('Record payment','pay',r.id,'primary'):''}${!draft&&(write||d.state!=='saved')?btn('Download PDF','pdf',r.id)+btn('Share PDF','share',r.id):''}${admin&&active?btn('Cancel invoice','cancel',r.id,'danger'):''}${admin&&d.cancelled?btn('Delete invoice','erase',r.id,'danger'):''}</div>${d.state==='saved'?empty('Downloading, sharing or recording a payment finalizes this invoice.'):''}</section><div class="card"><h2>Payment history</h2>${payments.map(paymentLine).join('')||empty('No payments recorded.')}</div></div></div>`
}
async function documentFile(d,p){
 const b=d.brand,doc=new jspdf.jsPDF({unit:'pt',format:'a4'}),cv=document.createElement('canvas')
 cv.width=1680;cv.height=2376
 const c=cv.getContext('2d'),accent=/^#[0-9a-f]{6}$/i.test(b.color)?b.color:'#006c55'
 c.scale(2,2)
 let y=0,num=0,img
 if(b.logo){img=new Image();img.src=await logo(b.logo);await img.decode()}
 function text(t,x,v,size=18,color='#102e32',width=720,align='left',bold=false){
 c.font=(bold?'bold ':'')+size+'px Arial';c.textAlign=align;c.fillStyle=color;c.fillText(t??'',x,v,width)
 }
 if(!p){
  drawInvoice(c,doc,cv,d,img,text)
  return new File([doc.output("arraybuffer")],d.number.replace(/[^\w.-]/g,"_")+".pdf",{type:"application/pdf"})
 }
 function open(){
 num++;c.fillStyle='#fff';c.fillRect(0,0,840,1188);c.fillStyle=accent;c.fillRect(0,0,840,13)
 if(img){const ratio=Math.min(157/img.width,78/img.height);c.drawImage(img,54,46,img.width*ratio,img.height*ratio)}
 else{c.fillStyle=accent;c.fillRect(54,45,70,70);text(b.name.slice(0,1),89,94,39,'white',65,'center',true)}
 text(b.name,227,75,26,accent,550,'left',true);text(b.email,227,106)
 text(businessInfo(b),54,149,16,'#395551',730)
 text(docName(d,p),54,211,32,accent,440,'left',true);text(p?.receipt||d.number,785,211,22,accent,290,'right',true)
 y=258
 }
 function finish(){
 text(b.footer||'',54,1143,15,accent,610);text('Page '+num,784,1143,15,accent,130,'right')
 if(num>1)doc.addPage()
 doc.addImage(cv.toDataURL('image/jpeg',.95),'JPEG',0,0,595.28,841.89)
 }
 function room(n){if(y+n>1095){finish();open()}}
 function wrap(str,width=720){
 c.font='18px Arial';const out=[]
 for(const part of String(str||'').split('\n')){let line=''
 for(const ch of part){if(c.measureText(line+ch).width>width){out.push(line);line=''}line+=ch}
 out.push(line)}return out
 }
 function block(str){if(!str)return;for(const l of wrap(str)){room(26);text(l,54,y);y+=25}y+=12}
 open()
 block(p?today(p.stamp)+'   /   '+p.method+'   /   '+d.number+'   /   '+(p.reference||p.receipt):'Issued '+d.issued+(d.dueDate?'     Due '+d.dueDate:''))
 block([p?'Received from':'Bill to',d.customer,d.email,d.phone,d.address].filter(Boolean).join('\n'))
 for(const x of d.items){
 const lines=wrap(x.name,402);room(lines.length*25+28)
 text(x.qty+' × '+cash(x.price,d.currency),610,y,16,'#385850',150,'right');text(cash(Math.round(x.qty*x.price),d.currency),785,y,17,accent,163,'right',true)
 for(const l of lines){text(l,54,y,18,'#102e32',405);y+=25}c.fillStyle='#e0ece9';c.fillRect(54,y,730,1);y+=29
 }
 const sums=amounts(d,p);room(sums.length*33+40)
 c.fillStyle='#edf5f2';c.fillRect(54,y-21,730,sums.length*33+16)
 for(const [k,v] of sums){text(k,71,y+5);text(cash(v,d.currency),765,y+5,19,accent,390,'right',true);y+=33}
 y+=40
 if(!p&&!d.cancelled&&d.due)for(const bank of bankText(d)){room(125);block(bank)}
 if(d.cancelled&&!p)block('Cancellation reason · '+d.reason)
 block(d.notes);if(!p)block(b.terms);block(b.signature)
 finish()
 return new File([doc.output('arraybuffer')],(p?.receipt||d.number).replace(/[^\w.-]/g,'_')+'.pdf',{type:'application/pdf'})
}
function download(file,name=file.name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
let sharing
function supportsPDF(file){
 try{return typeof navigator.share==='function'&&navigator.canShare?.({files:[file]})===true}catch{return false}
}
async function sendAttachment(){
 const {file,subject}=sharing
 const form=modal.querySelector('form'),message=form.elements.message.value.trim()
 if(!form.elements.msgRate.reportValidity())return
 if(!message)throw Error('Enter a message before sharing.')
 const payload={files:[file],title:subject,text:message}
 if(!supportsPDF(file))throw Error('File sharing is unavailable. Use the email draft or save the PDF.')
 const withMessage=navigator.canShare(payload)
 if(!withMessage&&!confirm('This device can share only the PDF. Continue without the message?'))return
 try{await navigator.share(withMessage?payload:{files:[file]})}
 catch(e){
  if(e.name==='AbortError')return
  throw Error('Your device could not share this PDF. Try the email draft or download the PDF.')
 }
}
function attachmentPanel(file,d,p){
 const subject=docName(d,p)+' '+(p?.receipt||d.number)+' · '+d.brand.name
 sharing={file,subject,d,p}
 const native=supportsPDF(file)
 const contact=[d.customer,d.phone,d.email].filter(Boolean).join(' · ')
 const attachment='<div class="attachment"><span>PDF</span><div><strong>'+esc(file.name)+'</strong><small>'+Math.ceil(file.size/1024)+' KB · '+esc(contact)+'</small></div></div>'
 const send=native?btn('Share PDF via WhatsApp or email','native','','primary shareNow')+empty('Choose the app and recipient in the share menu. Some apps omit the message. You can copy it below.') : empty('This browser cannot share files directly. Use the addressed email draft below, or save the PDF to attach in WhatsApp.')
 popup('Share '+docName(d,p),attachment+send+
  '<div class="fields">'+select('Message currency','msgCurrency',currencies,d.currency)+field('Units per 1 '+d.currency,'msgRate','','number','min=0.00000001 step=any')+'</div>'+
  area('Message','message','')+'<div class="tools">'+btn('Copy message','copytext')+btn('Download PDF','copyfile')+'</div>'+
  '<div class="draftOption"><h3>Addressed email draft</h3>'+empty('Open the .eml file in a compatible mail app to send the message with the PDF attached.')+
  field('Customer email','email',d.email,'email','required')+'</div>','mail','','Save email draft')
 modal.scrollTop=0
 shareText()
}
async function exportDoc(key,share){
 const p=state.payments.find(x=>x.id===key),r=get(key)
 let d=p?.snapshot||r?.data
 if(!d||d.state==='draft')return
 if(!p&&d.state==='saved'){
 if(!write)throw Error('An editor must finalize the invoice before sharing.')
 if(!confirm('Finalize and lock this invoice?'))return
 const result=await rpc('final',{id:key,version:r.version,data:d,kind:'invoice'});d=result.data;await refresh();await go('detail',key)
 }
 const file=await documentFile(d,p)
 if(!share)return download(file)
 attachmentPanel(file,d,p)
}
function reports(){
 app.innerHTML=title('Reports')+'<iframe title="Reports" src="/reports"></iframe>'
 const frame=app.querySelector("iframe")
 frame.addEventListener("load",()=>{if(frame.contentDocument)bindMobilePull(frame.contentDocument)})
}
window.reportAdmin=()=>admin;window.reportBrand=()=>({name:biz.name,logo:logos.get(biz.logo),workspace:w});window.reportSource=async path=>{
 if(!finance)throw Error('Access denied')
 const account=biz.name
 const common=d=>({invoice:d.number,category:d.category||'Services',description:d.items.map(x=>x.name).join(', '),payer:d.customer,currency:d.currency,total:d.total,issued:d.issued,account,owner:w})
 if(path==='/me')return {role:'user',email:account,id:w}
 if(path==='/balances'){await refresh();return {rows:invoices().filter(r=>r.data.state!=='draft').map(({data:d,id})=>({...common(d),shareId:write||d.state!=='saved'?id:null,amount:d.total-d.due,balance:d.due,cancelled:d.cancelled,reason:d.reason}))}}
 return {rows:state.payments.map(p=>({...common(p.snapshot),shareId:p.id,amount:p.amount,balance:p.balance,stamp:p.stamp,event:p.receipt,source:p.method,receipt:p.receipt}))}
}
window.shareReportDocument=async key=>{
 if(!finance||!key)throw Error('Document unavailable')
 await exportDoc(key,true)
}
window.showDetails=async num=>go('detail',invoices().find(r=>r.data.number===num)?.id)
window.reportDelete=async ids=>{
 if(!admin||!confirm('Delete '+ids.length+' cancelled invoices? Audit entries remain.'))return
 for(const num of ids){
 const r=invoices().find(r=>r.data.number===num&&r.data.cancelled)
 if(!r)throw Error('Refresh before deleting.')
 await rpc('delete',{id:r.id,kind:'invoice',version:r.version})
 }
}


async function run(a,k,button){
 if(a==='collection'){button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));return}
 const r=get(k)
 if(a==='close'){modal.close();return}
 if(a.startsWith('account-'))return accountDialog(a.slice(8),k)
 if(['clearAccounts','prevAccounts','nextAccounts'].includes(a)){
  if(a==='clearAccounts'){directoryQuery='';directoryPage=0}else directoryPage+=a==='nextAccounts'?1:-1
  app.scrollTop=0;return platform()
 }
 if(a==='newNumber')return refreshNumber()
 if(a==='authMode')return auth(k)
 if(a==='logout'){await flush();activeSession=null;await api.auth.signOut({scope:'local'});sessionStorage.clear();location.replace('/');return}
 if(a==='sync'){await refresh();return go(page,id)}
 if(a==='create')return go('edit')
 if(a==='newOrg'){await flush();editor=null;return onboarding()}
 if(a==='review'){const previous=w;try{await flush();reviewing=true;w=k;await refresh();await go('home','',false);$('user').innerHTML=btn('End review','endReview')}catch(e){reviewing=false;w=previous;throw e}return}
 if(a==='endReview'){if(reviewing&&!me.workspaces.some(m=>m.active)){reviewing=false;w=null;state=null;biz={};$('user').innerHTML=btn('Sign out','logout');return go('platform','',false)}return location.reload()}
 if(['activate','suspend'].includes(a)){if(confirm(a+' this business?')){await rpc('suspend',{active:a==='activate'},k);await platform()}return}
 if(a==='filter'){filters.choice=k;return book()}
 if(a==='customer')return customerProfile(r)
 if(a==='statement'&&finance)return statement(r)
 if(a==='forCustomer'){await go('edit');const field=$('bill').elements.customerId;field.value=k;field.dispatchEvent(new Event('change',{bubbles:true}));return}
 if(a==='importProducts')return popup('Import catalogue',field('Products JSON','catalogue','','file','required accept="application/json"')+empty('Choose a JSON array with name, category, price in cents, currency, duration and unit. Matching names will be skipped.'),'uploadProducts','','Import')
 if(a==='add')return addRecord(k)
 if(a==='bank')return bank(k)
 if(a==='line'){$('lines').insertAdjacentHTML('beforeend',item({name:'',qty:1,price:0}));return changed()}
 if(a==='drop'){if($('lines').children.length>1)button.closest('.line').remove();return changed()}
 if(a==='finalize'){
 if(!confirm('Finalize and lock the invoice before downloading?'))return
 const result=await flush('final')
 await go('detail',result.id,false);return exportDoc(result.id,false)
 }
 if(a==='bankRemove'){
 if(!confirm('Remove this payment account from future invoices?'))return
 await rpc('settings',{data:{...biz,banks:biz.banks.filter(b=>b.id!==k)}})
 }else if(a==='erase'){
 if(!confirm('Permanently delete '+(r.data.number||r.data.name)+'? Payment audit records will remain.'))return
 await rpc('delete',{id:k,kind:r.kind,version:r.version})
 await refresh();return go(r.kind==='invoice'?'invoices':page)
 }else if(a==='job')return popup('Job status',select('Status','job',['Not started','In progress','On hold','Completed'],r.data.job),'job',k)
 else if(a==='cancel')return popup('Cancel invoice',area('Reason for cancellation','reason')+empty('Payment history is retained.'),'cancel',k,'Confirm cancellation')
 else if(a==='receipt'){
 const p=state.payments.find(x=>x.id===k)
 return popup(p.receipt,paper(p.snapshot,p)+'<div class="tools">'+btn('Download PDF','pdf',k)+btn('Share PDF','share',k)+'</div>')
 }else if(a==='pay')return popup('Record payment',empty('Balance · '+cash(r.data.due,r.data.currency))+`<div class="fields">${field('Amount','amount',r.data.due/100,'number','required min=.01 step=.01 max='+r.data.due/100)+select('Method','method',['Bank transfer','Cash','Card','Other'])+field('Reference','reference','','text','maxlength=90','wide')}</div>`,'pay',k,'Record & issue receipt')
 else if(a==='pdf'||a==='share')return exportDoc(k,a==='share')
 else if(a==='copyfile')return download(sharing.file)
 else if(a==='copytext'){await navigator.clipboard.writeText(modal.querySelector('textarea').value);$('error').textContent='Message copied';return}
 else if(a==='native')return sendAttachment()
 else return go(a,k)
 await refresh();await go(page,id)
}
async function submitForm(form){
 const a=form.dataset.submit,k=form.dataset.key,r=get(k),d=Object.fromEntries(new FormData(form))
 if(a==='searchAccounts'){directoryQuery=d.query.trim();directoryPage=0;return platform()}
 if(a.startsWith('account-'))return updateAccount(a.slice(8),k,d)
 if(a==='auth')return sign(d)
 if(a==='settings'||a==='createOrg')return saveSettings(d,a==='createOrg')
 if(a==='uploadProducts'){if(d.catalogue.size>100000)throw Error('Maximum 100 KB');const items=JSON.parse(await d.catalogue.text());if(!Array.isArray(items)||!items.length||items.length>100||items.some(x=>typeof x.name!=='string'||!x.name.trim()||!currencies.includes(x.currency)||!Number.isSafeInteger(x.price)||x.price<0))throw Error('Invalid catalogue');const seen=new Set(records('product').map(x=>x.data.name));for(const x of items){if(seen.has(x.name))continue;await rpc('save',{kind:'product',version:0,id:uuid(),data:{name:x.name,category:String(x.category||'Services'),currency:x.currency,price:x.price,unit:String(x.unit||'each'),duration:String(x.duration||''),description:String(x.description||'')}});seen.add(x.name)}modal.close();await refresh();return go('products')}
 if(a==='mail'){
 if(!d.message.trim())throw Error('Enter a message.')
 const bytes=await sharing.file.arrayBuffer()
 return download(makeDraft(d.email,sharing.subject,d.message,sharing.file.name,bytes),sharing.file.name.replace('.pdf','.eml'))
 }
 if(a==='saveInvoice'){const result=await flush('issue');return go('detail',result.id,false)}
 if(a==='bank'){
 const banks=biz.banks.filter(b=>b.id!==k);banks.push({...d,id:k||uuid()})
 await rpc('settings',{data:{...biz,banks}})
 }else if(a==='record'){
 const kind=r?.kind||k
 if(kind==='product')d.price=cents(d.price)
 await rpc('save',{data:d,id:r?.id||uuid(),version:r?.version||0,kind})
 }
 else if(['pay','job','cancel'].includes(a)){
 const data={...d,id:k,kind:'invoice',version:r.version}
 if(a==='pay'){data.payment=uuid();data.amount=cents(d.amount)}
 if(a==='cancel'&&!d.reason.trim())throw Error('A cancellation reason is required.')
 await rpc(a,data)
 }
 modal.close();await refresh();await go(page,id)
 if(a==='pay')toast('Payment recorded. Receipt available in payment history.')
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b)return
 b.disabled=true
 try{await run(b.dataset.act,b.dataset.key,b);paint()}catch(e){if(e.name!=='AbortError')fail(e)}finally{b.disabled=false}
})
document.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target
 if(!form.dataset.submit||form.inert)return
 form.inert=true
 try{await submitForm(form);paint()}catch(err){if($('authMsg'))$('authMsg').textContent=err.message;else fail(err)}finally{form.inert=false}
})
document.addEventListener('input',e=>{
 if(e.target.name==='msgRate')shareText()
 if(e.target.closest('#bill'))changed()
 if(e.target.id==='search')for(const row of document.querySelectorAll('#rows .list'))row.style.display=row.textContent.toLowerCase().includes(e.target.value.toLowerCase())?'':'none'
})
document.addEventListener('change',async e=>{
 const t=e.target
 try{
 if(t.name==='msgCurrency'){shareText();return}
 if(t.id==='workspace'){
 await flush()
 if(t.value==='new'){editor=null;return onboarding()}
 sessionStorage.setItem('business',t.value);return location.reload()
 }
 if(t.name==='period'){filters.period=t.value;dashboard();paint()}
 if(t.name==='image'){
 const blob=await imageFile(t.files[0]);$('logoPreview').replaceChildren()
 if(blob){const image=new Image();image.src=URL.createObjectURL(blob);image.style.maxWidth='180px';image.style.maxHeight='100px';$('logoPreview').append(image)}
 }
 if(!t.closest('#bill')||!t.value)return
 const d=get(t.value)?.data,f=$('bill').elements
 if(t.name==='customerId'&&d){for(const [n,v] of Object.entries({customer:d.name,email:d.email,phone:d.phone,address:d.address}))f[n].value=v||'';changed()}
 if(t.name==='catalog'&&d){
 t.value=''
 if(f.currency.value!==d.currency&&[...document.querySelectorAll('[name=item]')].some(n=>n.value))throw Error('Choose products in the same currency.')
 f.currency.value=d.currency;f.category.value=d.category
 if(!$('lines').querySelector('[name=item]').value)$('lines').firstElementChild.remove()
 $('lines').insertAdjacentHTML('beforeend',item({name:[d.name,d.duration,d.unit,d.description].filter(Boolean).join(' · '),price:d.price,qty:1}));changed()
 }
 }catch(err){fail(err)}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&editor?.dirty)flush().catch(fail)})
window.addEventListener('beforeunload',e=>{if(editor?.dirty){e.preventDefault();e.returnValue=''}})
api.auth.onAuthStateChange((event,session)=>{
 if(event==='PASSWORD_RECOVERY')auth('recover')
 if(activeSession&&(event==='SIGNED_OUT'||session&&session.user.id!==activeSession)){activeSession=null;location.replace('/')}
})
if(location.hash.includes('type=recovery'))auth('recover')
else boot().then(paint).catch(e=>{auth();fail(e)})

function makeDraft(email,subject,text,filename,bytes){
 if(!/^[^\s@,;<>]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))throw Error('Enter a valid email address.')
 const encode=array=>{
 let raw=''
 for(let i=0;i<array.length;i+=8192)raw+=String.fromCharCode(...array.subarray(i,i+8192))
 return btoa(raw).match(/.{1,76}/g).join('\r\n')
 }
 const boundary='ultima_'+crypto.randomUUID()
 const safe=filename.replace(/[^\w.-]/g,'_')
 return new Blob([['X-Unsent: 1','To: '+email,'Subject: '+subject.replace(/[^\x20-\x7e]/g,' '),'MIME-Version: 1.0','Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=utf-8','Content-Transfer-Encoding: base64','',encode(new TextEncoder().encode(text)),'--'+boundary,'Content-Type: application/pdf','Content-Disposition: attachment; filename="'+safe+'"','Content-Transfer-Encoding: base64','',encode(new Uint8Array(bytes)),'--'+boundary+'--',''].join('\r\n')],{type:'message/rfc822'})
}

function customerProfile(r){
 const list=invoices().filter(i=>i.data.customerId===r.id),payments=state.payments.filter(p=>p.snapshot.customerId===r.id&&get(p.invoice))
 const rows=list.filter(i=>['final','saved'].includes(i.data.state))
 const codes=[...new Set(rows.map(i=>i.data.currency))]
 const summary=codes.map(c=>{
 const items=rows.filter(i=>i.data.currency===c)
 const sum=k=>items.reduce((s,i)=>s+i.data[k],0)
 return line(c,'Invoiced '+cash(sum('total'),c)+' · Paid '+cash(sum('total')-sum('due'),c),'<b>Due '+cash(sum('due'),c)+'</b>')
 }).join('')
 popup(r.data.name,empty([r.data.company,r.data.email,r.data.phone,r.data.address].filter(Boolean).join(' · '))+summary+'<div class="tools">'+(write?btn('Create invoice','forCustomer',r.id):'')+(finance?btn('Export statement','statement',r.id):'')+'</div><h3>Invoices</h3>'+list.map(billLine).join('')+'<h3>Payment history</h3>'+payments.map(paymentLine).join(''))
}
function statement(r){
 const rows=[['Invoice','Customer','Date','Status','Currency','Invoice total','Paid','Balance','Cancellation reason']]
 for(const {data:d} of invoices().filter(x=>x.data.customerId===r.id&&x.data.state!=='draft'))rows.push([d.number,d.customer,d.issued,status(d),d.currency,...[d.total,d.total-d.due,d.due].map(n=>(n/100).toFixed(2)),d.reason])
 const csv=rows.map(row=>row.map(val=>'"'+String(val??'').replace(/^\s*(?=[=@+\-])/,"'").replaceAll('"','""')+'"').join(',')).join('\r\n')
 download(new Blob(['\uFEFF'+csv],{type:'text/csv'}),'Customer-statement.csv')
}
function shareText(){
 const {d,p}=sharing,form=modal.querySelector('form').elements,unit=form.msgCurrency.value,convert=unit!==d.currency,rate=Number(form.msgRate.value)
 form.msgRate.parentNode.hidden=!convert
 form.msgRate.required=convert
 const val=n=>cash(Math.round(n*(convert?rate:1)),unit)
 form.message.value=convert&&!rate?'':'Dear '+d.customer+',\n\n'+(p?'Thank you for your payment of '+val(p.amount)+'. Your receipt is attached. The balance after payment was '+val(p.balance)+'.':d.cancelled?'Please disregard the cancelled invoice '+d.number+'.':'Please find attached your invoice '+d.number+' for '+val(d.total)+'. The balance is '+val(d.due)+'.')+(convert?'\n\nExchange rate · 1 '+d.currency+' = '+rate+' '+unit+'. The original billing currency remains '+d.currency+'.':'')+'\n\nKind regards,\n'+d.brand.name
}


// Mobile layouts scroll inside #app. Reports has its own scroll document.
const pullIndicator=document.createElement('div')
pullIndicator.id='pullRefresh'
pullIndicator.setAttribute('role','status')
pullIndicator.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></svg><span></span>'
document.body.append(pullIndicator)
let refreshing=false
const editedForms=new WeakSet()
document.addEventListener('input',e=>{if(e.target.form)editedForms.add(e.target.form)})
async function reloadMobile(){
 if(refreshing||modal.open||document.querySelector('form[inert]'))return
 const form=app.querySelector('form')
 if(form&&form.id!=='bill'&&editedForms.has(form)&&!confirm('Reload this page and discard unsaved changes?'))return
 refreshing=true
 pullIndicator.className='visible busy'
 pullIndicator.lastElementChild.textContent='Refreshing…'
 const current=editor
 try{
  await flush()
  if(current?.dirty||editor!==current)throw Error('Finish saving the invoice before refreshing.')
  if(reviewing){
   await refresh()
   await go(page,id,false)
   paint()
  }else if(form?.dataset.submit==='auth'&&loginMode!=='login'){
   auth(loginMode)
  }else if(form?.dataset.submit==='createOrg'&&w){
   onboarding()
  }else{
   location.reload()
   return
  }
 }catch(error){fail(error)}
 refreshing=false
 pullIndicator.className=''
}
function bindMobilePull(root){
 const inner=root!==document
 const top=()=>app.scrollTop<=0&&(!inner||root.scrollingElement.scrollTop<=0)
 let start,ready=false
 function reset(){
  start=null
  ready=false
  if(!refreshing)pullIndicator.className=''
 }
 root.addEventListener('touchstart',e=>{
  reset()
  if(refreshing||!matchMedia('(max-width:760px)').matches||e.touches.length!==1||!top()||modal.open)return
  if(e.target.closest('input,textarea,select:not(#workspace),[contenteditable],dialog,#nav')||root.getSelection()?.toString())return
  for(let n=e.target;n&&n!==root.body;n=n.parentElement)if(n.scrollTop>0)return
  const t=e.touches[0]
  start={x:t.clientX,y:t.clientY}
 },{passive:true})
 root.addEventListener('touchmove',e=>{
  if(!start)return
  if(e.touches.length!==1||!top()||modal.open)return reset()
  const t=e.touches[0],dy=t.clientY-start.y,dx=Math.abs(t.clientX-start.x)
  if(dy<0||dx>Math.max(9,dy*.75))return reset()
  if(e.cancelable&&dy>0)e.preventDefault()
  ready=dy>=84
  if(dy<10){pullIndicator.className='';return}
  pullIndicator.style.top=(app.getBoundingClientRect().top+Math.min(26,dy*.28))+'px'
  pullIndicator.firstElementChild.style.transform='rotate('+Math.min(310,dy*3)+'deg)'
  if(!pullIndicator.className||ready!==pullIndicator.classList.contains('ready')){
   pullIndicator.className=ready?'visible ready':'visible'
   pullIndicator.lastElementChild.textContent=ready?'Release to refresh':'Pull to refresh'
  }
 },{passive:false})
 root.addEventListener('touchcancel',reset,{passive:true})
 root.addEventListener('touchend',e=>{
  const release=start&&ready&&!e.touches.length&&top()&&!modal.open
  reset()
  if(release){if(e.cancelable)e.preventDefault();void reloadMobile()}
 },{passive:false})
}
bindMobilePull(document)
