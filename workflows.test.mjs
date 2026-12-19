import test from 'node:test'
import assert from 'node:assert/strict'
import {migrate} from './backend/migrate.mjs'
import {randomBytes} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
import {postgres} from './backend/database.mjs'
import {store} from './backend/store.mjs'
import {auth,code,provision,random} from './backend/auth.mjs'
import {scope,view,mutate,list} from './backend/workspace.mjs'
import {apply,ledger,held,report,nowIST,sample} from './web/model.mjs'
import {avatar} from './web/components.mjs'
const key=()=>randomBytes(32).toString('hex')
const {month}=nowIST()
const part={action:'pay',id:'1',amount:'2000',month,method:'Cash',verified:'yes'}
test('partial receipts, balance limits, deposit refunds and reporting',()=>{
 const d=sample()
 apply(d,part)
 assert.equal(ledger(d,month)[0].balance,4500)
 assert.throws(()=>apply(d,{...part,amount:'4501'}))
 assert.throws(()=>apply(d,{...part,verified:'no'}))
 apply(d,{...part,amount:'4500'})
 assert.equal(ledger(d,month)[0].paid.parts.length,2)
 assert.throws(()=>apply(d,part))
 apply(d,{action:'deposit',id:'1',amount:'9000'})
 assert.throws(()=>apply(d,{action:'refund',id:'1',amount:'9001'}))
 apply(d,{action:'refund',id:'1',amount:'2500'})
 apply(d,{action:'expense',amount:'500',category:'Water'})
 assert.equal(held(d,'1'),6500)
 assert.equal(report(d,month).net,99000)
 assert.equal(report(d,month.slice(0,4)).expenses,500)
 assert.match(avatar('Jane Mary Doe'),/>JD</)
 assert.match(avatar('மலர் குமார்'),/>மகு</)
})
test('role isolation, forged scope, revocation, checkout and properties',()=>{
 const d=sample(),owner=scope('alpha')
 const change=(ctx,cmd)=>mutate(d,ctx,d.revision,cmd)
 const shared=name=>scope(name,'alpha/main')
 assert.throws(()=>view(d,shared('bravo')))
 assert.throws(()=>scope('bravo','alpha/../main'))
 for(const [role,user,person] of [['tenant','bravo','1'],['manager','charlie',''],['staff','delta','']])
  change(owner,{action:'grant',user,role,person})
 const tenant=shared('bravo'),manager=shared('charlie'),staff=shared('delta')
 assert.equal(view(d,tenant).people.length,1)
 assert.equal(view(d,tenant).payments.length,0)
 assert.equal(view(d,staff).people[0].phone,undefined)
 assert.equal(view(d,staff).payments.length,0)
 assert.throws(()=>change(tenant,{action:'issue',person:'2',topic:'Food'}))
 change(tenant,{action:'issue',person:'1',topic:'Food'})
 change(staff,{action:'advance',id:d.issues[0].id})
 assert.throws(()=>change(staff,part))
 assert.throws(()=>change(manager,{action:'property',property:'West',upi:''}))
 change(manager,part)
 assert.equal(view(d,tenant).payments.length,1)
 change(owner,{action:'newProperty',property:'West'})
 const second=list(d,'alpha')[1].key
 assert.throws(()=>view(d,scope('charlie',second)))
 assert.equal(view(d,scope('alpha',second)).people.length,0)
 assert.equal(view(d,manager).properties,undefined)
 change(owner,{action:'revoke',user:'delta'})
 assert.throws(()=>view(d,staff))
 change(owner,{action:'checkout',id:'1'})
 assert.throws(()=>view(d,tenant))
})
test('registration requires code and consumes enrollment and OTP',async t=>{
 const repo=store(':memory:',key()),a=auth(repo)
 t.after(()=>repo.close())
 const {id,secret}=a.enroll('local')
 const bits=Array.from(secret,c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('')
 const seed=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2))).toString('hex')
 const data={id,user:'sample',password:random(),otp:code(seed,Math.floor(Date.now()/30000))}
 assert.equal(await a.register('local',{...data,otp:'abc'}),false)
 assert.equal(await a.register('local',data),true)
 assert.equal(await a.register('local',data),false)
 assert.equal(await a.login('local',data),null)
})
test('PostgreSQL transactions, RLS and encrypted snapshots in PGlite',async t=>{
 const db=new PGlite()
 t.after(()=>db.close())
 await migrate(db)
 const client={query:(...args)=>db.query(...args),release(){}}
 const repo=postgres({connect:async()=>client},key())
 const pass=random()
 await provision(repo,'alpha',pass)
 await provision(repo,'bravo',random())
 const otp=code(repo.seed(await repo.account('alpha')),Math.floor(Date.now()/30000))
 assert.ok(await auth(repo).login('local',{user:'alpha',password:pass,otp}))
 await repo.update('alpha',d=>apply(d,{action:'property',property:'Willow',upi:''}))
 await assert.rejects(repo.update('alpha',d=>{d.property='Changed';throw Error('rollback')}))
 assert.equal((await repo.read('alpha')).property,'Willow')
 assert.equal((await repo.read('bravo')).property,'My PG')
 await db.exec("BEGIN; SET LOCAL ROLE staybook_runtime; SET LOCAL staybook.owner='alpha'")
 const rows=(await db.query('SELECT handle,snapshot FROM staybook.accounts')).rows
 assert.deepEqual(rows.map(r=>r.handle),['alpha'])
 assert.ok(!Buffer.from(rows[0].snapshot).includes('Willow'))
 assert.equal((await db.query("UPDATE staybook.accounts SET last_step=0 WHERE handle='bravo' RETURNING handle")).rows.length,0)
 await db.exec('ROLLBACK')
})
import {recordSubscription,subscriptionRevenue} from './backend/subscriptions.mjs'
import {server} from './server.mjs'
test('manual reconciliation cannot be initiated by managers or repeated',()=>{
 const d=sample()
 mutate(d,scope('alpha'),0,{action:'requestPlan',plan:'Portfolio'})
 assert.throws(()=>recordSubscription(d,month,'Pilot','100'))
 recordSubscription(d,month,'Portfolio','100')
 assert.throws(()=>recordSubscription(d,month,'Portfolio','100'))
 assert.equal(subscriptionRevenue(d,month.slice(0,4)),100)
 d.grants=[{user:'bravo',role:'manager',person:''}]
 const ctx=scope('bravo','alpha/main')
 assert.equal(view(d,ctx).subscriptions,undefined)
 assert.throws(()=>mutate(d,ctx,d.revision,{action:'requestPlan',plan:'Pilot'}))
})
test('HTTP shared property grant and revocation, enrollment disabled, site assets',async t=>{
 const repo=store(':memory:',key())
 const origin='http://127.0.0.1:'+(30000+Math.floor(Math.random()*9000))
 const srv=server(repo,origin)
 await new Promise(r=>srv.listen(new URL(origin).port,'127.0.0.1',r))
 t.after(()=>{srv.close();repo.close()})
 const post=(path,body,token='')=>fetch(origin+'/api/'+path,{method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)})
 for(const path of ['/welcome','/site.css','/?demo'])assert.equal((await fetch(origin+path)).status,200)
 assert.equal((await post('enroll',{})).status,401)
 async function login(user){
  const password=random()
  await provision(repo,user,password)
  const otp=code(repo.seed(repo.account(user)),Math.floor(Date.now()/30000))
  return (await (await post('login',{user,password,otp})).json()).token
 }
 const owner=await login('owner'),staff=await login('staff')
 assert.equal((await post('change',{command:{action:'newProperty',property:'West'},revision:0},owner)).status,200)
 const space=(await (await post('properties',{},owner)).json())[1].key
 assert.equal((await post('read',{space},staff)).status,403)
 const update=(token,revision,command)=>post('change',{space,revision,command},token)
 assert.equal((await update(owner,1,{action:'grant',user:'staff',role:'staff',person:''})).status,200)
 const data=await (await post('read',{space},staff)).json()
 assert.equal(data.role,'staff')
 assert.equal(data.grants,undefined)
 assert.equal((await update(staff,2,{action:'room',room:'101',count:'2'})).status,403)
 assert.equal((await update(owner,2,{action:'revoke',user:'staff'})).status,200)
 assert.equal((await post('read',{space},staff)).status,403)
})
test('SQLite persists installment updates, moves and deposit entries across reads',()=>{
 const repo=store(':memory:',key())
 try{
  repo.add('alpha',random(),randomBytes(32),random())
  const change=cmd=>repo.change('alpha',repo.read('alpha').revision,cmd)
  change({action:'room',room:'R',count:'2'})
  const id=change({action:'tenant',name:'Demo Resident',phone:'9000000001',rent:'5000',bed:'R-A',due:'7'}).people[0].id
  change({action:'move',id,bed:'R-B'})
  change({action:'deposit',id,amount:'2500'})
  change({action:'refund',id,amount:'500'})
  change({...part,id})
  change({...part,id,amount:'3000'})
  assert.throws(()=>change({...part,id}))
  const data=repo.read('alpha')
  assert.equal(data.people[0].bed,'R-B')
  assert.equal(held(data,id),2000)
  assert.equal(data.payments.length,1)
  assert.equal(data.payments[0].parts.length,2)
  assert.equal(report(data,month).collected,5000)
 }finally{repo.close()}
})
