import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {blank,apply} from '../web/model.mjs'
const tables=['rooms','people','payments','issues','entries']
const identity=(table,x)=>table==='entries'?x.ref:table==='rooms'?x.room:table==='payments'?x.id+':'+x.month:x.id
export function store(file,secret){
 if(!/^[0-9a-f]{64}$/.test(secret||''))throw Error('Missing 32-byte STAYBOOK_KEY (hex)')
 const key=Buffer.from(secret,'hex')
 function seal(context,value){
  const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
  c.setAAD(Buffer.from(context))
  return Buffer.concat([iv,c.update(JSON.stringify(value)),c.final(),c.getAuthTag()])
 }
 function open(context,bytes){
  const c=createDecipheriv('aes-256-gcm',key,bytes.slice(0,12))
  c.setAAD(Buffer.from(context))
  c.setAuthTag(bytes.slice(-16))
  return JSON.parse(Buffer.concat([c.update(bytes.slice(12,-16)),c.final()]).toString())
 }
 const db=new DatabaseSync(file),q=sql=>db.prepare(sql)
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS owners(user TEXT PRIMARY KEY,salt TEXT NOT NULL,hash BLOB NOT NULL,seed BLOB NOT NULL,last INTEGER DEFAULT -1,profile BLOB NOT NULL) STRICT;`)
 // Table identifiers always come from the static list above.
 for(const t of tables)db.exec(`CREATE TABLE IF NOT EXISTS ${t}(
 owner TEXT REFERENCES owners(user) NOT NULL,id TEXT NOT NULL,data BLOB NOT NULL,
 PRIMARY KEY(owner,id)) STRICT`)
 function profile(user,d){
  return seal(user+'/profile',{property:d.property,upi:d.upi,revision:d.revision})
 }
 function read(user){
  const d=open(user+'/profile',q('SELECT profile FROM owners WHERE user=?').get(user).profile)
  for(const t of tables){
   const order=t==='issues'?'DESC':'ASC'
   d[t]=q(`SELECT id,data FROM ${t} WHERE owner=? ORDER BY rowid ${order}`).all(user)
    .map(r=>open(user+'/'+t+'/'+r.id,r.data))
  }
  return d
 }
 return {
  add:(user,salt,hash,seed)=>q('INSERT INTO owners(user,salt,hash,seed,profile) VALUES(?,?,?,?,?)').run(user,salt,hash,seal(user+'/seed',seed),profile(user,blank())),
  account:user=>q('SELECT user,salt,hash,seed FROM owners WHERE user=?').get(user),
  seed:r=>open(r.user+'/seed',r.seed),
  consume:(u,n)=>q('UPDATE owners SET last=? WHERE user=? AND last<?').run(n,u,n).changes===1,
  read,
  change(user,rev,command){
   db.exec('BEGIN IMMEDIATE')
   try{
    const d=read(user)
    if(d.revision!==rev)throw Error('Refresh required')
    const before=structuredClone(d)
    apply(d,command)
    for(const t of tables){
     const old=new Map(before[t].map(x=>[identity(t,x),JSON.stringify(x)]))
     for(const x of d[t]){
      const id=identity(t,x)
      if(old.get(id)===JSON.stringify(x))continue
      const data=seal(user+'/'+t+'/'+id,x)
      if(old.has(id))q(`UPDATE ${t} SET data=? WHERE owner=? AND id=?`).run(data,user,id)
      else q(`INSERT INTO ${t} VALUES(?,?,?)`).run(user,id,data)
     }
    }
    q('UPDATE owners SET profile=? WHERE user=?').run(profile(user,d),user)
    db.exec('COMMIT')
    return d
   }catch(e){db.exec('ROLLBACK');throw e}
  },
  close:()=>db.close()
 }
}
