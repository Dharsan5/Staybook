import {tr} from './locale.mjs'
import {icon,art} from './art.mjs'
import {paymentURI} from './payment.mjs'
import {post} from './api.mjs'
import {esc,money,avatar,capacity,matches} from './components.mjs'
import {held,report,costTypes,blank,sample,apply,active,free,beds,nowIST,ledger,totals,topics} from './model.mjs'
const $=s=>document.querySelector(s),root=$('#root'),dialog=$('dialog')
let ta=false,d=null,token='',page=0,month=nowIST().month,filter='All',query='',busy=false,epoch=0
const t=k=>ta&&Object.hasOwn(tr,k)?tr[k]:k
const date=(m,day)=>new Date(m+'-'+String(day||1).padStart(2,'0')+'T12:00:00').toLocaleDateString(ta?'ta-IN':'en-GB',day?{day:'numeric',month:'short'}:{month:'long',year:'numeric'})
function btn(action,label,k='',cls='',id=''){
 return `<button type="button" class="${cls}" data-a="${action}" data-id="${esc(id)}">${icon(k)}${esc(t(label))}</button>`
}
const small=(a,l,k)=>`<button type="button" class="plain" aria-label="${t(l)}" data-a="${a}">${icon(k)}</button>`
const logo='<strong class="brand">'+icon('home')+'Staybook</strong>'
const lang=()=>btn('lang',ta?'English':'தமிழ்','','plain')
let account='',space='',demos=[]
async function switchSpace(key){
 const next=token?await request('read',{space:key}):demos[Number(key)]
 if(!next)throw Error('Access denied')
 space=key;d=next;page=role()==='staff'?3:0;month=nowIST().month;filter='All';query=''
 dialog.close();render()
}
async function properties(){
 if(!token&&!demos.length)demos.push(d)
 const items=token?await request('properties'):demos.map((x,i)=>({key:String(i),name:x.property}))
 modal('Properties',items.map(x=>btn('switch',x.name,'home','purple',x.key)).join('')+
  (!token||space===account+'/main'?btn('newProperty','Add property','plus'):'')+
  (token?btn('shared','Open shared property'):''))
}
const role=()=>d?.role||'owner'
const operator=()=>['owner','manager'].includes(role())
const nav=['Overview','Rooms & beds','Tenants','Complaints']
function render(){
 document.documentElement.lang=ta?'ta':'en'
 if(!d){
 if(window.DEMO_ONLY||(!window.API&&window.Capacitor?.isNativePlatform())){
  root.innerHTML=`<header><div>${logo}${lang()}</div></header><main class="login"><section><h1>${t('Demo')}</h1><p>${t('Do not enter IDs or real data in the demo.')}</p>${btn('demo','Try demo','right','primary')}</section></main>`
  return
 }
 root.innerHTML=`<header><div>${logo}${lang()}</div></header><main class="login"><section><span class="tag">${t('Owner workspace')}</span><h1>${t('Owner sign in')}</h1><form id="login">${field('Username','user','text','autocomplete="username"')}${field('Passphrase','password','password','autocomplete="current-password"')}${field('Authenticator code','otp','text','inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"')}<button class="primary">${t('Sign in')}</button>${window.REGISTRATION||window.API?btn('enroll','Create account'):''}${btn('demo','Try demo')}<p>${t('Do not enter IDs or real data in the demo.')}</p></form></section></main>`
 return
 }
 const count=d.issues.filter(x=>x.state<2).length
 root.innerHTML=`<header><div>${logo}<nav>${nav.map((n,i)=>!operator()&&i!==3&&!(i===0&&role()==='tenant')?'':`<button aria-current="${i===page?'page':'false'}" data-a="page" data-id="${i}" class="${i===page?'selected':''}">${icon(['grid','bed','people','chat'][i])}${t(n)}${i===3&&count?'<b>'+count+'</b>':''}</button>`).join('')}</nav><aside>${lang()}${token?small('refresh','Refresh','refresh'):btn('demoInfo','Demo','','tag')}${btn('settings',Array.from(d.property)[0],'','avatar').replace('<button',`<button aria-label="${t('Property settings')}"`)}</aside></div></header>
 <main><div class="title"><div><h1 tabindex="-1">${t(page?nav[page]:'Rent overview')}</h1>${btn('properties',d.property+'  ⌄','home','plain property')}</div>
 <div class="tools">${!page?`<div class="month">${small('prev','Previous','left')}${btn('summary',date(month),'calendar','plain')}${small('next','Next','right')}</div>`:''}${operator()||page===3&&role()==='tenant'?btn(['tenant','room','tenant','issue'][page],['Add tenant','Add room','Add tenant','New complaint'][page],'plus','primary'):''}</div></div>
 ${page?directory():dashboard()}<footer>${token?'':t('Demo only · Resets on reload')}${btn('logout',token?'Sign out':'Exit demo','','plain')}</footer></main>`
 if(!page)rows()
}
function dashboard(){
 const all=ledger(d,month),s=totals(all),n=all.length,u=n-s.paid,a=active(d).length,b=beds(d).length
 const detail=ta?[`${n} பேரில் ${s.paid} பேர் செலுத்தினர்`,`${u} நிலுவை · ${s.late} தாமதம்`,`${b} இல் ${a} பயன்பாட்டில்`]:[`${s.paid} of ${n} tenants paid`,`${u} outstanding · ${s.late} overdue`,`${a} of ${b} occupied`]
 return `<div class="cards">${['Collected','Pending rent','Vacant beds'].slice(0,operator()?3:2).map((x,i)=>`<button data-a="${i===2?'page':'summary'}" data-id="1"><span>${t(x)}</span><strong>${[money(s.collected),money(s.pending),b-a][i]}</strong><small>${detail[i]}</small>${art(i)}</button>`).join('')}</div>
 <div class="insights">${operator()?capacity(a,b,t('Current occupancy')+' · '+(b-a)+' '+t('Vacant')):''}<div class="tools">${btn('summary','Reports','chart','purple')}${operator()?btn('expense','Add expense','plus'):''}</div></div>
 <section><div class="bar"><h2>${t('Rent tracker')}</h2><label class="search">${icon('search')}<input id="query" aria-label="${t('Search tenants')}" type="search" placeholder="${t('Search tenants')}…" value="${esc(query)}"></label>${btn('qr','UPI QR code','qr','purple')}</div>
 <div class="filters">${['All','Paid','Pending','Overdue'].map((x,i)=>`<button class="${x===filter?'selected':''}" aria-pressed="${x===filter}" data-a="filter" data-id="${x}">${t(x)}<b>${[n,s.paid,u-s.late,s.late][i]}</b></button>`).join('')}</div><div id="rows"></div></section><div class="summary">${btn('summary','Monthly summary','chart')}</div>`
}
const empty=(key='No matching records')=>`<div class="empty">${icon('search')}<p>${t(key)}</p>${query||filter!=='All'?btn('clear','Clear filters','','plain'):''}</div>`
function rows(){
 const data=ledger(d,month).filter(p=>(filter==='All'||filter===p.status)&&(p.name+' '+p.bed).toLowerCase().includes(query.toLowerCase()))
 $('#rows').innerHTML=data.length?`<div class="row head">${['Tenant','Room / Bed','Rent','Due date','Status','Actions'].map(x=>'<span>'+t(x)+'</span>').join('')}</div>`+data.map((p,i)=>`<div class="row"><strong>${avatar(p.name,i)}${esc(p.name)}</strong><span>${p.bed}</span><strong class="amount">${money(p.balance||p.rent)}${p.received&&!p.paid?`<small>${t('Of')} ${money(p.rent)}</small>`:''}</strong><span>${date(month,p.due)}</span><span><em class="${p.status}">${t(p.status)}</em></span><aside>${p.record?btn('receipt','Receipt','','',p.id):''}${p.paid?'':operator()?btn('remind','Remind','chat','green',p.id)+btn('pay','Record payment','check','purple',p.id):btn('amount','Display QR','qr','purple',p.id)}</aside></div>`).join(''):empty(d.people.length?'No matching records':'Add a tenant to start tracking rent')
}
function directory(){
 const choices=[[],['All','Vacant','Full'],['All','Active','Checked out'],['All','Open','In progress','Resolved']][page]
 const hint=t(['','Find room or tenant','Find tenant or bed','Find complaint'][page])
 return `<section class="directory"><label class="search">${icon('search')}<input type="search" id="query" aria-label="${hint}" placeholder="${hint}" value="${esc(query)}"></label>
 <div class="filters">${choices.map(x=>`<button aria-pressed="${x===filter}" class="${x===filter?'selected':''}" data-a="filter" data-id="${x}">${t(x)}</button>`).join('')}</div></section><div id="results">${results()}</div>`
}
function results(){return [null,rooms,people,issues][page]()}
function rooms(){
 const occupied=new Map(active(d).map(p=>[p.bed,p]))
 const cards=d.rooms.map(r=>{
  const slots=beds({rooms:[r]}),used=slots.filter(b=>occupied.has(b)).length
  if(filter==='Vacant'&&used===slots.length||filter==='Full'&&used!==slots.length||
   !slots.some(b=>matches(query,b,occupied.get(b)?.name)))return ''
  return `<section><h2>${t('Room')} ${r.room}</h2>${capacity(used,r.count,t('Occupied'))}${slots.map(b=>{
   const p=occupied.get(b)
   return `<div class="line slot"><span>${icon('bed')} ${b}</span>${p?`<strong>${esc(p.name)}</strong>${btn('move','Move','','plain',p.id)}`:btn('tenant','Assign bed','plus','green',b)}</div>`
  }).join('')}</section>`
 }).join('')
 return cards?`<div class="grid">${cards}</div>`:empty(d.rooms.length?'No matching records':'Add a room to create beds')
}
function people(){
 const list=d.people.filter(p=>(filter==='All'||filter===(p.end?'Checked out':'Active'))&&matches(query,p.name,p.bed,p.phone))
 return '<section>'+ (list.map((p,i)=>`<div class="line"><div class="person">${avatar(p.name,i)}<div><strong>${esc(p.name)}</strong><p>${p.bed} · ${money(p.rent)} · ${p.phone}</p></div></div>
 <aside>${btn('security',t('Deposit')+' · '+money(held(d,p.id)),'','purple',p.id)}${p.end?t('Checked out')+' · '+p.end:btn('checkout','Check out','','',p.id)}</aside></div>`).join('')||empty(d.people.length?'No matching records':'No tenants yet'))+'</section>'
}
function issues(){
 const list=d.issues.map(x=>{
  const p=d.people.find(p=>p.id===x.person),status=['Open','In progress','Resolved'][x.state]
  if(filter!=='All'&&filter!==status||!matches(query,t(x.topic),p.name,p.bed))return ''
  return `<div class="line"><div class="person">${icon('chat')}<div><strong>${t(x.topic)}</strong><p>${esc(p.name)} · ${p.bed} ${x.at?' · '+new Date(x.at).toLocaleDateString(ta?'ta-IN':'en-IN'):''}</p></div></div>
  <aside><em class="${['Overdue','Pending','Paid'][x.state]}">${t(status)}</em>${x.state<2&&role()!=='tenant'?btn('advance',x.state?'Resolve':'Start work','right','purple',x.id):''}</aside></div>`
 }).join('')
 return '<section>'+(list||empty(d.issues.length?'No matching records':'No complaints yet'))+'</section>'
}
const field=(l,n,type='text',attr='',v='')=>`<label>${t(l)}<input required type="${type}" name="${n}" ${attr} value="${esc(v)}"></label>`
const select=(l,n,arr,chosen)=>`<label>${t(l)}<select required name="${n}">${arr.map(x=>{
 const [id,name]=Array.isArray(x)?x:[x,t(x)]
 return `<option value="${esc(id)}" ${chosen===id?'selected':''}>${esc(name)}</option>`
}).join('')}</select></label>`
function modal(title,html,action,id='',submit='Save'){
 clearTimeout(enrollmentTimer)
 dialog.setAttribute?.('aria-label',t(title))
 dialog.innerHTML=`<div class="bar"><h2>${t(title)}</h2>${small('close','Close','close')}</div><form data-action="${action||''}" data-id="${esc(id)}">${html}${action?'<button class="primary">'+t(submit)+'</button>':''}</form>`
 if(!dialog.open)dialog.showModal()
}
function qr(p){
 if(!d.upi)return modal('UPI QR code',t('Add a UPI ID in settings')+btn('settings','Property settings'))
 const q=new window.QR(0,0);q.addData(paymentURI(d,p));q.make()
 const size=q.modules.length+8
 modal('Scan to pay',`<strong>${esc(d.property)} · ${esc(d.upi)} ${p?money(p.rent):''}</strong><canvas width="${size*8}" height="${size*8}"></canvas><p>${t('Check the payee in your UPI app. Scanning does not confirm rent.')}</p>${p?operator()?btn('pay','Confirm payment','check','',p.id).replace('<button',`<button data-amount="${p.rent}"`):'':''}`)
 const c=$('canvas').getContext('2d')
 c.fillStyle='white';c.fillRect(0,0,size*8,size*8);c.fillStyle='black'
 q.modules.forEach((r,y)=>r.forEach((v,x)=>{if(v)c.fillRect((x+4)*8,(y+4)*8,8,8)}))
}
let timer,idle,enrollmentTimer
function toast(message){
 const box=$('#toast')||document.createElement('div');box.id='toast';box.setAttribute('role','status')
 ;(dialog.open?dialog:document.body).append(box)
 box.textContent=t(message);clearTimeout(timer);timer=setTimeout(()=>box.textContent='',3600)
}
function reset(){
 account='';space='';demos=[]
 clearTimeout(idle);epoch++;token='';d=null;page=0;query='';filter='All';month=nowIST().month
 dialog.close();dialog.replaceChildren();render()
}
function arm(){clearTimeout(idle);idle=setTimeout(reset,900000)}
async function request(path,body={}){
 const version=epoch
 const res=await post(path,body,token)
 if(path==='logout')return {}
 if(version!==epoch)throw Error('Session ended')
 if(res.status===401){
  if(token){reset();throw Error('Session ended')}
  throw Error('Sign in failed or limited')
 }
 const result=res.status===204?{}:await res.json()
 if(version!==epoch)throw Error('Session ended')
 if(res.status===403&&token&&['read','change'].includes(path)&&body.space!==account+'/main'&&space!==account+'/main'){
  await switchSpace(account+'/main')
 }
 if(!res.ok)throw Error(result.error||(path==='enroll'?'Registration unavailable':'Connection failed'))
 if(token||path==='login')arm()
 return result
}
async function change(command){
 d=token?await request('change',{space,revision:d.revision,command}):apply(d,command)
 if(command.action==='tenant'){month=nowIST().month;filter='All';query=''}
 if(command.action==='room')page=1
 if(['room','tenant','issue'].includes(command.action)){filter='All';query=''}
 dialog.close();render();toast('Saved')
}
async function run(fn){
 if(busy)return
 busy=true
 root.setAttribute?.('aria-busy','true')
 dialog.setAttribute?.('aria-busy','true')
 try{await fn()}catch(e){toast(e.name==='Error'&&Object.hasOwn(tr,e.message)?e.message:'Connection failed')}finally{busy=false;root.setAttribute?.('aria-busy','false');dialog.setAttribute?.('aria-busy','false')}
}
document.addEventListener('submit',e=>{
 e.preventDefault()
 const f=e.target,values=Object.fromEntries(new FormData(f))
 run(async()=>{
  if(f.id==='login'){
   const login=await request('login',values)
   token=login.token;account=login.user
   try{await switchSpace(account+'/main')}catch(e){reset();throw e}
   return
  }
  const {action,id}=f.dataset
  if(!action)return
  if(action==='register'){
   await request('register',{...values,id});dialog.close();dialog.replaceChildren();toast('Use the next authenticator code to sign in');return
  }
  if(action==='shared')return switchSpace(values.key.trim())
  if(action==='newProperty'){
   if(!token){
    const next=apply(blank(),{action:'property',property:values.property.trim(),upi:''})
    demos.push(next);return switchSpace(String(demos.length-1))
   }
   await change({action,property:values.property.trim()});return properties()
  }
  if(action==='grant'&&values.role!=='tenant')values.person=''
  if(action==='fresh'){if(token)return;reset();d=blank();render();return}
  for(const k in values)values[k]=values[k].trim()
  if(id)values.id=id
  if(action==='pay')values.month=month
  if(action==='room')values.room=values.room.toUpperCase()
  await change({action,...values})
 })
})
document.addEventListener('input',e=>{if(e.target.id==='query'){query=e.target.value;if(page)$('#results').innerHTML=results();else rows()}})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]')
 if(!b)return
 const {a,id}=b.dataset
 run(async()=>{
  const p=d?.people.find(x=>x.id===id)
  const bill=()=>ledger(d,month).find(x=>x.id===id)
  const amountField=(max=9999999,v='')=>field('Amount','amount','number',`min="1" max="${max}" step="1"`,v)
  switch(a){
  case 'lang':ta=!ta;render();break
  case 'close':dialog.close();break
  case 'demo':d=sample();render();break
  case 'demoInfo':modal('Demo',t('Demo only · Resets on reload')+btn('fresh','Start fresh'));break
  case 'fresh':if(token)return;modal('Start fresh',t('Start with an empty demo?'),'fresh','','Start fresh');break
  case 'logout':{
   const logout=token?request('logout'):null;reset()
   if(logout)await logout.catch(()=>{})
   break
  }
  case 'refresh':d=await request('read',{space});if(!operator())page=role()==='staff'?3:0;render();break
  case 'enroll':{
   const setup=await request('enroll')
   modal('Create account',`<p>${t('Enter this setup key in your authenticator. Keep it private.')}</p><code>${esc(setup.secret)}</code>`+
    `<p>${t('Start with a lowercase letter. Use 3–32 lowercase letters, digits, underscores or hyphens.')}</p>`+field('Username','user','text','pattern="[a-z][a-z0-9_\\x2d]{2,31}" autocomplete="username"')+
    field('Passphrase (16–128 characters)','password','password','minlength="16" maxlength="128" autocomplete="new-password"')+
    field('Authenticator code','otp','text','inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"'),'register',setup.id,'Create account')
   enrollmentTimer=setTimeout(()=>{if(dialog.open){dialog.close();dialog.replaceChildren();toast('Session ended')}},300000)
   break
  }
  case 'properties':await properties();break
  case 'switch':await switchSpace(id);break
  case 'shared':modal('Open shared property',field('Property key','key'),'shared','','Open property');break
  case 'newProperty':modal('Add property',field('Property name','property','text','maxlength="50"'),'newProperty');break
  case 'access':
   modal('Team access',`<p>${t('Property key')} · ${esc(space)}</p>`+
    (d.grants||[]).map(g=>`<div class="line">${esc(g.user)} · ${t(g.role)}${btn('revoke','Revoke','','',g.user)}</div>`).join('')+
    field('Username','user','text','maxlength="32"')+select('Role','role',['staff','manager','tenant'])+
    select('Tenant account only','person',[['',t('None')],...active(d).map(p=>[p.id,p.name+' · '+p.bed])]).replace('required','')+
    `<p>${t('Verify the username and role before granting access.')}</p>`,'grant','','Grant access');break
  case 'revoke':await change({action:'revoke',user:id});break
  case 'plans':
   modal('Plans',(d.subscriptions||[]).map(x=>esc(x.month+' · '+x.plan+' · '+money(x.amount))).join('<br>')+`<p>${t('Record a plan preference. No charge or subscription starts.')}</p>`+select('Plan','plan',['Pilot','Portfolio'],d.planRequest?.plan),'requestPlan');break
  case 'page':page=Number(id);query='';filter='All';render();window.scrollTo(0,0);$('h1')?.focus?.({preventScroll:true});break
  case 'clear':query='';filter='All';render();break
  case 'filter':filter=id;render();$('.filters button.selected')?.focus?.({preventScroll:true});break
  case 'prev':case 'next':{
   const m=new Date(month+'-01T00:00:00Z')
   m.setUTCMonth(m.getUTCMonth()+(a==='prev'?-1:1))
   const next=m.toISOString().slice(0,7)
   if(next<=nowIST().month&&next>='2000-01'){month=next;render()}
   else toast('Today')
   break
  }
  case 'expense':
   modal('Add expense',date(nowIST().month)+select('Category','category',costTypes)+amountField(),'expense');break
  case 'move':
   if(!free(d).length)return modal('No available beds',btn('room','Add room'))
   modal('Move',esc(p.name)+' · '+p.bed+select('Room / Bed','bed',free(d)),'move',id);break
  case 'security':{
   const balance=held(d,id)
   modal('Deposit',esc(p.name)+' · '+money(balance)+d.entries.filter(e=>e.id===id).map(e=>`<div class="line">${t(e.action==='deposit'?'Deposit':'Refund')} · ${e.month}<strong>${money(e.amount)}</strong></div>`).join('')+(!p.end?btn('deposit','Receive deposit','plus','purple',id):'')+(balance?btn('refund','Refund','','',id):''));break
  }
  case 'deposit':case 'refund':
   modal(a==='deposit'?'Receive deposit':'Refund',esc(p.name)+amountField(a==='refund'?held(d,id):undefined),a,id);break
  case 'summary':case 'year':{
   const annual=a==='year',period=annual?month.slice(0,4):month,s=report(d,period)
   const metrics=[['Total billed',money(s.collected+s.pending)],['Collected',money(s.collected)],['Pending rent',money(s.pending)],['Paid',s.paid],['Overdue',s.late]]
   if(operator())metrics.push(['Expenses',money(s.expenses)],['Net rent',money(s.net)],['Current occupancy',active(d).length+' / '+beds(d).length])
   modal(annual?'Yearly report':'Monthly summary','<strong>'+(annual?period:date(month))+'</strong>'+metrics.map(([k,v])=>'<div class="line">'+t(k)+'<strong>'+v+'</strong></div>').join('')+
    d.entries.filter(e=>e.action==='expense'&&e.month.startsWith(period)).map(e=>`<p>${e.month} · ${t(e.category)} · ${money(e.amount)}</p>`).join('')+
    btn(annual?'summary':'year',annual?'Monthly summary':'Yearly report','chart','purple'));break
  }
  case 'settings':
   if(role()!=='owner'){modal('Properties',t(role())+btn('properties','Properties')+btn('logout','Sign out'));break}
   modal('Property settings',btn('properties','Properties','home')+(token?btn('access','Team access')+(space===account+'/main'?btn('plans','Plans'):''):'')+field('Property name','property','text','maxlength="50"',d.property)+field('UPI ID','upi','text','maxlength="70" placeholder="name@bank"',d.upi).replace('required','')+(!token?btn('fresh','Start fresh'):'')+btn('logout',token?'Sign out':'Exit demo'),'property');break
  case 'room':modal('Add room',field('Room','room','text','maxlength="8" pattern="[A-Za-z0-9]{1,8}" placeholder="101"')+field('Beds','count','number','min="1" max="26"',3),'room');break
  case 'tenant':
   if(!free(d).length)return modal('No available beds',btn('room','Add room','plus','primary'))
   modal('Add tenant',field('Full name','name','text','maxlength="50"')+field('Mobile','phone','tel','maxlength="10" pattern="[6-9][0-9]{9}" placeholder="9876543210"')+select('Room / Bed','bed',free(d),id)+field('Monthly rent','rent','number','min="1" max="999999"')+field('Due day (1–28)','due','number','min="1" max="28"',5)+t('First bill is for the full current month.'),'tenant');break
  case 'checkout':modal('Check out',esc(p.name)+(held(d,id)?' · '+t('Deposit')+' '+money(held(d,id)):'')+' · '+t('This frees the bed. This month remains fully billed.'),'checkout',id,'Check out');break
  case 'pay':{
   const {balance}=bill()
   modal('Confirm payment',`<strong>${esc(p.name)} · ${date(month)}</strong><p>${t('Balance')} · ${money(balance)}</p>`+amountField(balance,b.dataset.amount||balance)+btn('amount','Display QR','qr','',id)+select('Method','method',['UPI','Cash','Bank'])+'<label class="verify"><input required type="checkbox" name="verified" value="yes">'+t('I verified this payment')+'</label>','pay',id,'Confirm payment');break
  }
  case 'receipt':{
   const r=bill(),parts=r.record.parts||[{...r.record,amount:r.rent}]
   modal('Rent receipt',`<article class="receipt"><h2>${esc(d.property)}</h2><p>${esc(p.name)} · ${r.bed} · ${date(month)}</p>
    ${parts.map(x=>`<div class="line">${new Date(x.at).toLocaleDateString(ta?'ta-IN':'en-IN',{timeZone:'Asia/Kolkata'})} · ${t(x.method)}<strong>${money(x.amount)}</strong></div><small>${esc(x.ref||x.at)}</small>`).join('')}
    <div class="line">${t('Collected')}<strong>${money(r.received)}</strong></div>${t('Balance')} · ${money(r.balance)}<p>${token?'Staybook':t('Demo data only')}</p></article>`+btn('print','Print / Save PDF','','primary'));break
  }
  case 'print':if(window.Capacitor?.isNativePlatform()){
   await window.Capacitor.nativePromise('StaybookPrint','receipt',{text:t('Rent receipt')+'\n'+$('.receipt').innerText})
  }else window.print();break
  case 'amount':{
   const amount=dialog.open?$('input[name="amount"]'):null,value=amount?+amount.value:bill().balance
   if(amount&&!amount.reportValidity())break
   qr({...p,rent:value});break
  }
  case 'qr':qr();break
  case 'remind':{
   const balance=bill().balance
   const msg=ta?`வணக்கம் ${p.name}, ${d.property} விடுதியில் ${date(month)} மாத வாடகை ${money(balance)}. கடைசி நாள் ${date(month,p.due)}. ஏற்கனவே செலுத்தியிருந்தால் தெரிவிக்கவும். நன்றி.`:`Hi ${p.name}, your ${date(month)} rent balance of ${money(balance)} at ${d.property} is due on ${date(month,p.due)}. Please let me know if already paid. Thank you.`
   modal('Remind',esc(msg)+(token?`<a target="_blank" rel="noopener noreferrer" href="https://wa.me/91${p.phone}?text=${encodeURIComponent(msg)}">${t('Open WhatsApp')} ↗</a>`:t('Demo data only')))
   break
  }
  case 'issue':
   if(!active(d).length)return modal('New complaint',btn('tenant','Add tenant'))
   modal('New complaint',select('Tenant','person',active(d).map(x=>[x.id,x.name+' · '+x.bed]))+select('Category','topic',topics),'issue');break
  case 'advance':await change({action:'advance',id});break
  }
 })
})
if(window.DEMO_ONLY||window.location?.search==='?demo')d=sample()
dialog.addEventListener('close',()=>{if(!dialog.open){clearTimeout(enrollmentTimer);dialog.replaceChildren()}})
window.addEventListener('pagehide',()=>{if(token)reset();else if(dialog.open){dialog.close();dialog.replaceChildren()}})
render()
