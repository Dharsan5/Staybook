import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {store} from './backend/store.mjs'
import {auth,provision,random,code} from './backend/auth.mjs'
import {server} from './server.mjs'
import {sample,apply,ledger,totals,free,nowIST,blank} from './web/model.mjs'
const room={action:'room',room:'101',count:'2'}
const tenant={action:'tenant',name:'மலர்',phone:'9876543210',bed:'101-A',rent:'6500',due:'5'}
const key=()=>randomBytes(32).toString('hex')
const pay=id=>({action:'pay',id,month:nowIST().month,method:'UPI',verified:'yes'})
test('sample ledger matches Staybook and requires explicit receipt',()=>{
 const d=sample(),rows=()=>ledger(d,nowIST().month,{...nowIST(),day:19})
 assert.deepEqual(totals(rows()),{paid:14,late:3,collected:93000,pending:40500})
 assert.equal(free(d).length,4)
 assert.throws(()=>apply(d,{...pay('1'),verified:'no'}))
 apply(d,pay('1'));assert.equal(totals(rows()).collected,99500)
 assert.throws(()=>apply(d,pay('1')))
})
test('IST rollover, full checkout month and bed reuse',()=>{
 assert.equal(nowIST(new Date('2026-12-31T18:31Z')).month,'2027-01')
 const d=apply(apply(blank(),room),tenant)
 assert.throws(()=>apply(d,tenant))
 apply(d,{action:'checkout',id:d.people[0].id})
 assert.equal(free(d).length,2)
 assert.equal(ledger(d,nowIST().month).length,1)
 assert.equal(ledger(d,'2099-01').length,0)
})
test('reject unsupported fields, ID-shaped data, scripts and invalid billing',()=>{
 const d=apply(blank(),room)
 for(const bad of [{aadhaar:'forbidden'},{photo:'forbidden'},{name:'1234 5678 9012'},{name:'<script>'},{rent:'-2'},{due:'29'},{bed:'101-X'},{phone:'123'}])
 assert.throws(()=>apply(d,{...tenant,...bad}))
 assert.throws(()=>apply(d,{action:'property',property:'PG',upi:'123456789012@bank'}))
 assert.throws(()=>apply(d,{action:'issue',topic:'Other',person:'missing'}))
})
test('complaints move forward and stop at resolved',()=>{
 const d=sample(),cmd={action:'advance',id:'1'}
 apply(d,cmd);apply(d,cmd);assert.equal(d.issues[0].state,2);assert.throws(()=>apply(d,cmd))
})
test('encrypted persistence and wrong-key rejection',async()=>{
 const dir=mkdtempSync(tmpdir()+'/stay-'),file=dir+'/test.db',k=key()
 let repo=store(file,k)
 await provision(repo,'alpha',random())
 repo.change('alpha',0,room);repo.change('alpha',1,tenant);repo.close()
 const bytes=readFileSync(file)
 assert.ok(!bytes.includes(tenant.phone)&&!bytes.includes(tenant.name))
 repo=store(file,k);assert.equal(repo.read('alpha').people[0].phone,tenant.phone);repo.close()
 repo=store(file,key());assert.throws(()=>repo.read('alpha'));repo.close()
 rmSync(dir,{recursive:true})
})
test('TOTP standard vector, short password rejection, throttling',async()=>{
 assert.equal(code(Buffer.from('12345678901234567890').toString('hex'),1),'287082')
 const repo=store(':memory:',key()),a=auth(repo)
 await assert.rejects(provision(repo,'alpha','short'))
 const password=random()
 await provision(repo,'alpha',password)
 for(let i=0;i<6;i++)await a.login('local',{user:'alpha'})
 assert.equal(await a.login('local',{user:'alpha',password,otp:code(repo.seed(repo.account('alpha')),Math.floor(Date.now()/30000))}),null)
 repo.close()
})
test('live HTTP API, owner isolation, OTP replay, stale edits and logout',async t=>{
 const repo=store(':memory:',key()),users=['alpha','bravo'],pass=users.map(random)
 for(const [i,u] of users.entries())await provision(repo,u,pass[i])
 const port=20000+Math.floor(Math.random()*20000),origin='http://127.0.0.1:'+port
 const srv=server(repo,origin)
 await new Promise(resolve=>srv.listen(port,'127.0.0.1',resolve))
 t.after(()=>{srv.close();repo.close()})
 const post=(path,body={},token='',source=origin)=>fetch(origin+'/api/'+path,{method:'POST',headers:{Origin:source,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 for(const file of ['/','/app.js','/config.js','/qr.js','/style.css']){
  const res=await fetch(origin+file)
  assert.equal(res.status,200)
  assert.equal(res.headers.get('cache-control'),'no-store')
  assert.match(res.headers.get('content-security-policy'),/frame-ancestors 'none'/)
  await res.text()
 }
 assert.equal((await fetch(origin+'/private/stay.db')).status,403)
 assert.equal((await post('read')).status,401)
 assert.equal((await post('read',{},'','https://example.invalid')).status,403)
 assert.equal((await post('read',{text:'a'.repeat(3000)})).status,413)
 const tokens=[]
 for(const [i,user] of users.entries()){
  const credentials={user,password:pass[i],otp:code(repo.seed(repo.account(user)),Math.floor(Date.now()/30000))}
  assert.equal((await post('login',{...credentials,password:random()})).status,401)
  const login=await post('login',credentials)
  assert.equal(login.status,200);tokens.push((await login.json()).token)
  assert.equal((await post('login',credentials)).status,401)
 }
 const [a,b]=tokens
 const change=(token,revision,command)=>post('change',{revision,command},token)
 assert.equal((await change(a,0,room)).status,200)
 assert.equal((await change(a,0,tenant)).status,409)
 const id=(await (await change(a,1,tenant)).json()).people[0].id
 assert.equal((await change(b,0,pay(id))).status,422)
 assert.equal((await change(b,0,{...room,owner:'alpha'})).status,422)
 assert.deepEqual(await (await post('read',{owner:'alpha'},b)).json(),blank())
 assert.equal((await change(a,2,pay(id))).status,200)
 assert.equal((await change(a,3,pay(id))).status,422)
 await post('logout',{},a);assert.equal((await post('read',{},a)).status,401)
})
