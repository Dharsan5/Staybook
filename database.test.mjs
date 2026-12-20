import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
import {database,postgres,repository,connectionOptions} from './backend/database.mjs'
import {migrate} from './backend/migrate.mjs'
import {scope,view,mutate} from './backend/workspace.mjs'

const key=()=>randomBytes(32).toString('hex')
const room={action:'room',room:'101',count:'2'}
const tenant={action:'tenant',name:'Sample Resident',phone:'9000000001',bed:'101-A',rent:'6500',due:'5'}

async function checkContract(repo){
 for(const user of ['orchid','willow']){
  const seed=key()
  await repo.add(user,key(),randomBytes(32),seed)
  assert.equal(repo.seed(await repo.account(user)),seed)
  assert.equal(await repo.consume(user,42),true)
  assert.equal(await repo.consume(user,42),false)
  await repo.change(user,0,room)
  await repo.change(user,1,{...tenant,name:user==='orchid'?'Demo One':'Demo Two'})
 }
 const a=await repo.read('orchid'),b=await repo.read('willow')
 assert.equal(a.people[0].name,'Demo One')
 assert.equal(b.people[0].name,'Demo Two')
 assert.throws(()=>view(b,scope('orchid','willow/main')),/Access denied/)
 await assert.rejects(repo.update('willow',data=>mutate(data,scope('orchid','willow/main'),2,
  {action:'checkout',id:b.people[0].id})),/Access denied/)
 await assert.rejects(repo.change('orchid',2,{action:'checkout',id:b.people[0].id}),/Invalid details/)
 await assert.rejects(repo.change('orchid',1,room),/Refresh required/)
 await assert.rejects(repo.update('orchid',data=>{data.people[0].name='Changed';throw Error('abort')}),/abort/)
 assert.deepEqual(await repo.read('orchid'),a)
 assert.deepEqual(await repo.read('willow'),b)
 await repo.change('orchid',2,{action:'checkout',id:a.people[0].id})
 assert.ok((await repo.read('orchid')).people[0].end)
 assert.deepEqual(await repo.read('willow'),b)
}

test('default SQLite repository isolates fictional customers with matching room, bed and phone',async t=>{
 const repo=await database({STAYBOOK_KEY:key()},':memory:')
 t.after(()=>repo.close())
 await checkContract(repo)
})

test('PostgreSQL configuration fails closed without contacting a server',async()=>{
 assert.throws(()=>connectionOptions('postgresql://example.invalid/db?sslmode=disable'))
 assert.equal(connectionOptions('postgresql://example.invalid/db').ssl.rejectUnauthorized,true)
 await assert.rejects(database({STAYBOOK_DATABASE_URL:'invalid',STAYBOOK_KEY:key()},':memory:'))
})

test('PGlite database and migration checks',async t=>{
 const db=new PGlite()
 t.after(()=>db.close())
 const client={query:(...args)=>db.query(...args),release(){}}
 const repo=repository(postgres({connect:async()=>client,end:async()=>{}},key()))

 await t.test('failed migration rolls back DDL and version history',async()=>{
  const failing={query:client.query,exec:sql=>db.exec(sql.includes('CREATE POLICY owner_guard')?'SELECT 1/0':sql)}
  await assert.rejects(migrate(failing),/division by zero/)
  const state=(await db.query("SELECT to_regclass('staybook.accounts') AS accounts, to_regclass('staybook_meta.migrations') AS history")).rows[0]
  assert.deepEqual(state,{accounts:null,history:null})
 })
 await t.test('fresh migrations apply once and enforce forced RLS',async()=>{
  assert.equal((await migrate(db)).length,10)
  assert.deepEqual(await migrate(db),[])
  const {rows}=await db.query("SELECT relrowsecurity,relforcerowsecurity FROM pg_class WHERE oid='staybook.accounts'::regclass")
  assert.deepEqual(rows,[{relrowsecurity:true,relforcerowsecurity:true}])
 })
 await t.test('same customer isolation contract as SQLite',()=>checkContract(repo))

 async function asRuntime(owner,query){
  await db.exec('BEGIN; SET LOCAL ROLE staybook_runtime')
  try{
   if(owner!==undefined)await db.query("SELECT set_config('staybook.owner',$1,true)",[owner])
   return (await db.query(query)).rows
  }finally{await db.exec('ROLLBACK')}
 }
 await t.test('no owner context returns zero rows after commit and rollback',async()=>{
  assert.deepEqual(await asRuntime(undefined,'SELECT handle FROM staybook.accounts'),[])
  assert.deepEqual(await asRuntime('orchid','SELECT handle FROM staybook.accounts'),[{handle:'orchid'}])
  assert.deepEqual(await asRuntime(undefined,'SELECT handle FROM staybook.accounts'),[])
 })
 await t.test('restrictive guard resists an extra permissive policy',async()=>{
  await db.exec('CREATE POLICY test_permit ON staybook.accounts TO staybook_runtime USING (true) WITH CHECK (true)')
  assert.deepEqual(await asRuntime('willow','SELECT handle FROM staybook.accounts'),[{handle:'willow'}])
  assert.deepEqual(await asRuntime('orchid',"UPDATE staybook.accounts SET last_step=99 WHERE handle='willow' RETURNING handle"),[])
  const insert="INSERT INTO staybook.accounts SELECT 'outsider',salt,hash,seed,last_step,snapshot FROM staybook.accounts"
  await assert.rejects(asRuntime('willow',insert),{code:'42501'})
  await assert.rejects(asRuntime('willow','DELETE FROM staybook.accounts'),{code:'42501'})
  await assert.rejects(asRuntime('willow',"UPDATE staybook.accounts SET handle='outside'"),{code:'42501'})
  await assert.rejects(asRuntime('willow','SELECT * FROM staybook_meta.migrations'),{code:'42501'})
 })
 await t.test('rerun preserves customer data and rejects altered migration history',async()=>{
  const before=await repo.read('willow')
  assert.deepEqual(await migrate(db),[])
  assert.deepEqual(await repo.read('willow'),before)
  await db.exec("UPDATE staybook_meta.migrations SET checksum='altered' WHERE version=2")
  await assert.rejects(migrate(db),/history mismatch/)
 })
})
