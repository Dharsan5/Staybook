import {tr} from './locale.mjs'
import {icon,art} from './art.mjs'
import {paymentURI} from './payment.mjs'
import {blank,sample,apply,active,free,beds,nowIST,ledger,totals,topics} from './model.mjs'
const $=s=>document.querySelector(s),root=$('#root'),dialog=$('dialog')
let ta=false,d=null,token='',page=0,month=nowIST().month,filter='All',query='',busy=false,epoch=0
const t=k=>ta?tr[k]||k:k
const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const money=n=>'₹'+n.toLocaleString('en-IN')
const date=(m,day)=>new Date(m+'-'+String(day||1).padStart(2,'0')+'T12:00:00').toLocaleDateString(ta?'ta-IN':'en-GB',day?{day:'numeric',month:'short'}:{month:'long',year:'numeric'})
function btn(action,label,k='',cls='',id=''){
 return `<button type="button" class="${cls}" data-a="${action}" data-id="${esc(id)}">${icon(k)}${esc(t(label))}</button>`
}
const small=(a,l,k)=>`<button type="button" class="plain" aria-label="${t(l)}" data-a="${a}">${icon(k)}</button>`
const logo='<strong class="brand">'+icon('home')+'Staybook</strong>'
const lang=()=>btn('lang',ta?'English':'தமிழ்','','plain')
const nav=['Overview','Rooms & beds','Tenants','Complaints']
function render(){
 document.documentElement.lang=ta?'ta':'en'
 if(!d){
 if(window.DEMO_ONLY||(!window.API&&window.Capacitor?.isNativePlatform())){
  root.innerHTML=`<header><div>${logo}${lang()}</div></header><main class="login"><section><h1>${t('Demo')}</h1><p>${t('Do not enter IDs or real data in the demo.')}</p>${btn('demo','Try demo','right','primary')}</section></main>`
  return
 }
 root.innerHTML=`<header><div>${logo}${lang()}</div></header><main class="login"><section><span class="tag">${t('Owner workspace')}</span><h1>${t('Owner sign in')}</h1><form id="login">${field('Username','user','text','autocomplete="username"')}${field('Passphrase','password','password','autocomplete="current-password"')}${field('Authenticator code','otp','text','inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"')}<button class="primary">${t('Sign in')}</button>${btn('demo','Try demo')}<p>${t('Do not enter IDs or real data in the demo.')}</p></form></section></main>`
 return
 }
 const count=d.issues.filter(x=>x.state<2).length
 root.innerHTML=`<header><div>${logo}<nav>${nav.map((n,i)=>`<button data-a="page" data-id="${i}" class="${i===page?'selected':''}">${icon(['grid','bed','people','chat'][i])}${t(n)}${i===3&&count?'<b>'+count+'</b>':''}</button>`).join('')}</nav><aside>${lang()}${token?small('refresh','Refresh','refresh'):btn('demoInfo','Demo','','tag')}${btn('settings',d.property[0],'','avatar')}</aside></div></header>
 <main><div class="title"><div><h1>${t(page?nav[page]:'Rent overview')}</h1>${btn('settings',d.property+'  ⌄','home','plain property')}</div>
 <div class="tools">${!page?`<div class="month">${small('prev','Previous','left')}${btn('summary',date(month),'calendar','plain')}${small('next','Next','right')}</div>`:''}${btn(['tenant','room','tenant','issue'][page],['Add tenant','Add room','Add tenant','New complaint'][page],'plus','primary')}</div></div>
 ${[dashboard,rooms,people,issues][page]()}<footer>${token?'':t('Demo only · Resets on reload')}${btn('logout',token?'Sign out':'Exit demo','','plain')}</footer></main>`
 if(!page)rows()
}
function dashboard(){
 const all=ledger(d,month),s=totals(all),n=all.length,u=n-s.paid,a=active(d).length,b=beds(d).length
 const detail=ta?[`${n} பேரில் ${s.paid} பேர் செலுத்தினர்`,`${u} நிலுவை · ${s.late} தாமதம்`,`${b} இல் ${a} பயன்பாட்டில்`]:[`${s.paid} of ${n} tenants paid`,`${u} unpaid · ${s.late} overdue`,`${a} of ${b} occupied`]
 return `<div class="cards">${['Collected','Pending rent','Vacant beds'].map((x,i)=>`<button data-a="${i===2?'page':'summary'}" data-id="1"><span>${t(x)}</span><strong>${[money(s.collected),money(s.pending),b-a][i]}</strong><small>${detail[i]}</small>${art(i)}</button>`).join('')}</div>
 <section><div class="bar"><h2>${t('Rent tracker')}</h2><label class="search">${icon('search')}<input id="query" type="search" placeholder="${t('Search tenants')}…" value="${esc(query)}"></label>${btn('qr','UPI QR code','qr','purple')}</div>
 <div class="filters">${['All','Paid','Pending','Overdue'].map((x,i)=>`<button class="${x===filter?'selected':''}" data-a="filter" data-id="${x}">${t(x)}<b>${[n,s.paid,u-s.late,s.late][i]}</b></button>`).join('')}</div><div id="rows"></div></section><div class="summary">${btn('summary','Monthly summary','chart')}</div>`
}
const empty=()=>'<p class="empty">'+t('No matching records')+'</p>'
function rows(){
 const data=ledger(d,month).filter(p=>(filter==='All'||filter===p.status)&&(p.name+' '+p.bed).toLowerCase().includes(query.toLowerCase()))
 $('#rows').innerHTML=data.length?`<div class="row head">${['Tenant','Room / Bed','Rent','Due date','Status','Actions'].map(x=>'<span>'+t(x)+'</span>').join('')}</div>`+data.map((p,i)=>`<div class="row"><strong><i class="avatar c${i%4}">${esc(p.name.split(' ').map(w=>w[0]).join('').slice(0,2))}</i>${esc(p.name)}</strong><span>${p.bed}</span><strong>${money(p.rent)}</strong><span>${date(month,p.due)}</span><span><em class="${p.status}">${t(p.status)}</em></span><aside>${p.paid?t(p.paid.method):btn('remind','Remind','chat','green',p.id)+btn('pay','Mark paid','check','purple',p.id)}</aside></div>`).join(''):empty()
}
function rooms(){
 return '<div class="grid">'+d.rooms.map(r=>`<section><h2>${t('Room')} ${r.room}</h2>${beds(d).filter(b=>b.startsWith(r.room+'-')).map(b=>{
 const p=active(d).find(x=>x.bed===b)
 return `<div class="line">${icon('bed')}${b} ${p?esc(p.name):btn('tenant','Vacant','plus','green',b)}</div>`
 }).join('')}</section>`).join('')+'</div>'+(d.rooms.length?'':empty())
}
function people(){
 return '<section>'+ (d.people.map(p=>`<div class="line"><strong>${esc(p.name)}</strong><span>${p.bed} · ${money(p.rent)}</span>${p.phone}${p.end?t('Checked out')+' · '+p.end:btn('checkout','Check out','','',p.id)}</div>`).join('')||empty())+'</section>'
}
function issues(){
 return '<section>'+ (d.issues.map(x=>`<div class="line"><strong>${t(x.topic)}</strong>${esc(d.people.find(p=>p.id===x.person).name)} <span>${x.at?new Date(x.at).toLocaleDateString(ta?'ta-IN':'en-IN'):''}</span><em class="${['Overdue','Pending','Paid'][x.state]}">${t(['Open','In progress','Resolved'][x.state])}</em>${x.state<2?btn('advance',x.state?'Resolve':'Start work','','',x.id):''}</div>`).join('')||empty())+'</section>'
}
const field=(l,n,type='text',attr='',v='')=>`<label>${t(l)}<input required type="${type}" name="${n}" ${attr} value="${esc(v)}"></label>`
const select=(l,n,arr,chosen)=>`<label>${t(l)}<select required name="${n}">${arr.map(x=>{
 const [id,name]=Array.isArray(x)?x:[x,t(x)]
 return `<option value="${esc(id)}" ${chosen===id?'selected':''}>${esc(name)}</option>`
}).join('')}</select></label>`
function modal(title,html,action,id='',submit='Save'){
 dialog.innerHTML=`<div class="bar"><h2>${t(title)}</h2>${small('close','Close','close')}</div><form data-action="${action||''}" data-id="${esc(id)}">${html}${action?'<button class="primary">'+t(submit)+'</button>':''}</form>`
 if(!dialog.open)dialog.showModal()
}
function qr(p){
 if(!d.upi)return modal('UPI QR code',t('Add a UPI ID in settings')+btn('settings','Property settings'))
 const q=new window.QR(0,0);q.addData(paymentURI(d,p));q.make()
 const size=q.modules.length+8
 modal('Scan to pay',`<strong>${esc(d.property)} · ${esc(d.upi)} ${p?money(p.rent):''}</strong><canvas width="${size*8}" height="${size*8}"></canvas><p>${t('Check the payee in your UPI app. Scanning does not confirm rent.')}</p>${p?btn('pay','Confirm payment','check','',p.id):''}`)
 const c=$('canvas').getContext('2d')
 c.fillStyle='white';c.fillRect(0,0,size*8,size*8);c.fillStyle='black'
 q.modules.forEach((r,y)=>r.forEach((v,x)=>{if(v)c.fillRect((x+4)*8,(y+4)*8,8,8)}))
}
let timer,idle
function toast(message){
 const box=$('#toast')||document.createElement('div');box.id='toast';box.setAttribute('role','status')
 ;(dialog.open?dialog:document.body).append(box)
 box.textContent=t(message);clearTimeout(timer);timer=setTimeout(()=>box.textContent='',3600)
}
function reset(){
 clearTimeout(idle);epoch++;token='';d=null;page=0;query='';filter='All';month=nowIST().month
 dialog.close();dialog.replaceChildren();render()
}
function arm(){clearTimeout(idle);idle=setTimeout(reset,900000)}
async function request(path,body={}){
 const version=epoch
 const res=await fetch(window.API+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(path==='logout')return {}
 if(version!==epoch)throw Error('Session ended')
 if(res.status===401){
  if(token){reset();throw Error('Session ended')}
  throw Error('Sign in failed or limited')
 }
 const result=res.status===204?{}:await res.json()
 if(version!==epoch)throw Error('Session ended')
 if(!res.ok)throw Error(result.error||'Connection failed')
 if(path!=='logout')arm()
 return result
}
async function change(command){
 d=token?await request('change',{revision:d.revision,command}):apply(d,command)
 if(command.action==='tenant'){month=nowIST().month;filter='All';query=''}
 if(command.action==='room')page=1
 dialog.close();render();toast('Saved')
}
async function run(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(e){toast(e.name==='Error'?e.message:'Connection failed')}finally{busy=false}
}
document.addEventListener('submit',e=>{
 e.preventDefault()
 const f=e.target,values=Object.fromEntries(new FormData(f))
 run(async()=>{
  if(f.id==='login'){
   token=(await request('login',values)).token
   try{d=await request('read');render()}catch(e){reset();throw e}
   return
  }
  const {action,id}=f.dataset
  if(!action)return
  if(action==='fresh'){if(token)return;reset();d=blank();render();return}
  for(const k in values)values[k]=values[k].trim()
  if(id)values.id=id
  if(action==='pay')values.month=month
  if(action==='room')values.room=values.room.toUpperCase()
  await change({action,...values})
 })
})
document.addEventListener('input',e=>{if(e.target.id==='query'){query=e.target.value;rows()}})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]')
 if(!b)return
 const {a,id}=b.dataset
 run(async()=>{
  const p=d?.people.find(x=>x.id===id)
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
  case 'refresh':d=await request('read');render();break
  case 'page':page=Number(id);query='';filter='All';render();window.scrollTo(0,0);break
  case 'filter':filter=id;render();break
  case 'prev':case 'next':{
   const m=new Date(month+'-01T00:00:00Z')
   m.setUTCMonth(m.getUTCMonth()+(a==='prev'?-1:1))
   const next=m.toISOString().slice(0,7)
   if(next<=nowIST().month&&next>='2000-01'){month=next;render()}
   else toast('Today')
   break
  }
  case 'summary':{
   const data=ledger(d,month),s=totals(data)
   modal('Monthly summary','<strong>'+date(month)+'</strong>'+[['Total billed',money(s.collected+s.pending)],['Collected',money(s.collected)],['Pending rent',money(s.pending)],['Paid',s.paid],['Pending',data.length-s.paid-s.late],['Overdue',s.late],['Current occupancy',active(d).length+' / '+beds(d).length]].map(([k,v])=>'<div class="line">'+t(k)+'<strong>'+v+'</strong></div>').join(''))
   break
  }
  case 'settings':modal('Property settings',field('Property name','property','text','maxlength="50"',d.property)+field('UPI ID','upi','text','maxlength="70" placeholder="name@bank"',d.upi).replace('required','')+(!token?btn('fresh','Start fresh'):'')+btn('logout',token?'Sign out':'Exit demo'),'property');break
  case 'room':modal('Add room',field('Room','room','text','maxlength="8" pattern="[A-Za-z0-9]{1,8}" placeholder="101"')+field('Beds','count','number','min="1" max="26"',3),'room');break
  case 'tenant':
   if(!free(d).length)return modal('No available beds',btn('room','Add room','plus','primary'))
   modal('Add tenant',field('Full name','name','text','maxlength="50"')+field('Mobile','phone','tel','maxlength="10" pattern="[6-9][0-9]{9}" placeholder="9876543210"')+select('Room / Bed','bed',free(d),id)+field('Monthly rent','rent','number','min="1" max="999999"')+field('Due day (1–28)','due','number','min="1" max="28"',5)+t('First bill is for the full current month.'),'tenant');break
  case 'checkout':modal('Check out',esc(p.name)+' · '+t('This frees the bed. This month remains fully billed.'),'checkout',id,'Check out');break
  case 'pay':modal('Confirm payment','<strong>'+esc(p.name)+' · '+date(month)+' · '+money(p.rent)+'</strong>'+btn('amount','Display QR','qr','',id)+select('Method','method',['UPI','Cash','Bank'])+'<label class="verify"><input required type="checkbox" name="verified" value="yes">'+t('I verified receipt of the full amount')+'</label>','pay',id,'Confirm payment');break
  case 'amount':qr(p);break
  case 'qr':qr();break
  case 'remind':{
   const msg=ta?`வணக்கம் ${p.name}, ${d.property} விடுதியில் ${date(month)} மாத வாடகை ${money(p.rent)}. கடைசி நாள் ${date(month,p.due)}. ஏற்கனவே செலுத்தியிருந்தால் தெரிவிக்கவும். நன்றி.`:`Hi ${p.name}, your ${date(month)} rent of ${money(p.rent)} at ${d.property} is due on ${date(month,p.due)}. Please let me know if already paid. Thank you.`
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
if(window.DEMO_ONLY)d=sample()
dialog.addEventListener('close',()=>{if(!dialog.open)dialog.replaceChildren()})
window.addEventListener('pagehide',()=>{if(token)reset()})
render()
