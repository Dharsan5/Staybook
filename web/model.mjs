export function nowIST(date=new Date()){
 const iso=new Date(+date+19800000).toISOString()
 return {month:iso.slice(0,7),day:+iso.slice(8,10)}
}
export function blank(){
 return {property:'My PG',upi:'',rooms:[],people:[],payments:[],issues:[],entries:[],revision:0}
}
export function sample(){
 const d=blank(), {month}=nowIST()
 d.property='Green Nest PG'
 const names=['Kavya S','Arjun Kumar','Priya Raj','Sanjay V','Meena R','Hari N','Diya B','Naveen P','Anitha S','Kavin R','Akash G','Varsha P','Dinesh M','Surya N','Keerthi B','Preethi K','Abi R','Vijay S','Devi V','Gokul D']
 for(let i=0;i<8;i++)d.rooms.push({room:String(101+i),count:3})
 names.forEach((name,i)=>{
  const id=String(i+1)
  d.people.push({id,name,phone:'',bed:beds(d)[i],rent:6500+([3,4,5,6,7,8,9].includes(i)?500:0),due:[5,10,21,12,25,28][i]||5,start:month})
  if(i>=6)d.payments.push({id,month,method:'UPI',at:new Date().toISOString()})
 })
 d.issues=[{id:'1',person:'1',topic:'Water',state:0},{id:'2',person:'2',topic:'Wi-Fi',state:1}]
 return d
}
export const beds=d=>d.rooms.flatMap(r=>Array.from({length:r.count},(_,i)=>r.room+'-'+String.fromCharCode(65+i)))
export const active=d=>d.people.filter(p=>!p.end)
export const free=d=>beds(d).filter(b=>!active(d).some(p=>p.bed===b))
export const topics=['Water','Electricity','Wi-Fi','Cleaning','Furniture','Plumbing','Noise','Food','Safety','Other']
export function ledger(d,month,today=nowIST()){
 return d.people.filter(p=>p.start<=month&&(!p.end||p.end>=month)).map(p=>{
  const record=d.payments.find(x=>x.month===month&&x.id===p.id)
  const received=record?.amount??(record?p.rent:0)
  const balance=p.rent-received,paid=balance===0?record:null
  const status=paid?'Paid':month<today.month||month===today.month&&p.due<today.day?'Overdue':'Pending'
  const bed=p.moves?.find(m=>m.month>month)?.from??p.bed
  return {...p,bed,status,paid,received,balance,record}
 })
}
export function totals(rows){
 const sum=k=>rows.reduce((s,p)=>s+p[k],0)
 return {collected:sum('received'),pending:sum('balance'),paid:rows.filter(p=>p.paid).length,late:rows.filter(p=>p.status==='Overdue').length}
}
function check(ok,msg='Invalid details'){if(!ok)throw Error(msg)}
function fields(input,list){
 check(input&&Object.getPrototypeOf(input)===Object.prototype)
 const allowed=['action',...list.split(' ')]
 check(Object.keys(input).length===allowed.length&&allowed.every(k=>Object.hasOwn(input,k)))
 for(const value of Object.values(input))check(typeof value==='string'&&value.length<=80&&value.trim()===value&&!/[\r\n]/.test(value))
}
function title(s){
 check(/^[\p{L}][\p{L}\p{M} .'-]{0,49}$/u.test(s))
}
export function apply(d,a,today=nowIST()){
 const {month}=today
 const unique=()=>crypto.randomUUID()
 const person=id=>active(d).find(p=>p.id===id)
 switch(a.action){
 case 'property':
  fields(a,'property upi')
  title(a.property)
  check(!a.upi||/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,48}@[a-zA-Z]{2,20}$/.test(a.upi)&&!/(?:\D*\d){12}/.test(a.upi),'Invalid UPI ID')
  d.property=a.property;d.upi=a.upi;break
 case 'room':
  fields(a,'room count')
  check(/^[A-Z0-9]{1,8}$/.test(a.room)&&/^(?:[1-9]|1\d|2[0-6])$/.test(a.count))
  check(!d.rooms.some(r=>r.room===a.room),'Room exists')
  d.rooms.push({room:a.room,count:+a.count});break
 case 'tenant':
  fields(a,'name phone bed rent due')
  title(a.name)
  check(/^[6-9]\d{9}$/.test(a.phone),'Invalid mobile')
  check(/^[1-9]\d{0,5}$/.test(a.rent)&&/^([1-9]|1\d|2[0-8])$/.test(a.due))
  check(free(d).includes(a.bed),'Bed unavailable')
  check(!active(d).some(p=>p.phone===a.phone),'Mobile already used')
  d.people.push({id:unique(),name:a.name,phone:a.phone,bed:a.bed,rent:+a.rent,due:+a.due,start:month});break
 case 'checkout':
  fields(a,'id');check(person(a.id));person(a.id).end=month;break
 case 'pay':{
  fields(a,Object.hasOwn(a,'amount')?'id month method verified amount':'id month method verified')
  check(/^20\d\d-(0[1-9]|1[0-2])$/.test(a.month)&&a.month<=month)
  check(a.verified==='yes'&&['UPI','Cash','Bank'].includes(a.method))
  const row=ledger(d,a.month,today).find(p=>p.id===a.id)
  check(row?.balance>0,'Payment unavailable')
  const amount=a.amount??String(row.balance)
  check(/^[1-9]\d{0,5}$/.test(amount)&&+amount<=row.balance,'Invalid amount')
  const at=new Date().toISOString(),part={ref:unique(),amount:+amount,method:a.method,at}
  const record=row.record||{month:a.month,id:a.id,parts:[]}
  if(!row.record)d.payments.push(record)
  record.parts.push(part)
  Object.assign(record,{amount:row.received+part.amount,at,method:a.method})
  break
 }
 case 'expense':case 'deposit':case 'refund':{
  const expense=a.action==='expense'
  fields(a,expense?'category amount':'id amount')
  check(/^[1-9]\d{0,6}$/.test(a.amount),'Invalid amount')
  if(expense)check(costTypes.includes(a.category))
  else if(a.action==='refund')check(+a.amount<=held(d,a.id),'Invalid amount')
  else check(person(a.id))
  d.entries.push({...a,amount:+a.amount,month,at:new Date().toISOString(),ref:unique()})
  break
 }
 case 'move':
  fields(a,'id bed')
  check(person(a.id)&&free(d).includes(a.bed),'Bed unavailable')
  ;(person(a.id).moves??=[]).push({month,from:person(a.id).bed})
  person(a.id).bed=a.bed
  break
 case 'issue':
  fields(a,'person topic');check(person(a.person)&&topics.includes(a.topic))
  d.issues.unshift({id:unique(),person:a.person,topic:a.topic,state:0,at:new Date().toISOString()});break
 case 'advance':{
  fields(a,'id');const issue=d.issues.find(i=>i.id===a.id)
  check(issue&&issue.state<2);issue.state++;break
 }
 default:check(false)
 }
 d.revision++
 return d
}
export const costTypes=['Electricity','Water','Cleaning','Food','Maintenance','Other']
export function held(d,id){
 return d.entries.filter(e=>e.id===id).reduce((sum,e)=>sum+(e.action==='deposit'?e.amount:-e.amount),0)
}
export function report(d,period){
 const months=period.length===7?[period]:Array.from({length:12},(_,i)=>period+'-'+String(i+1).padStart(2,'0')).filter(m=>m<=nowIST().month)
 const rent=totals(months.flatMap(m=>ledger(d,m)))
 const expenses=d.entries.filter(e=>e.action==='expense'&&e.month.startsWith(period)).reduce((s,e)=>s+e.amount,0)
 return {...rent,expenses,net:rent.collected-expenses}
}
