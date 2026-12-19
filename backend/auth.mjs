import {randomBytes,createHash,createHmac,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
export const random=()=>randomBytes(32).toString('base64url')
const digest=s=>createHash('sha256').update(s).digest('hex')
const derive=(pwd,salt)=>promisify(scrypt)(pwd,salt,32,{N:131072,r:8,p:1,maxmem:200*1024**2})
export function code(seed,step){
 const counter=Buffer.alloc(8)
 counter.writeBigUInt64BE(BigInt(step))
 const b=createHmac('sha1',Buffer.from(seed,'hex')).update(counter).digest()
 return String((b.readUInt32BE(b[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
}
export function base32(seed){
 const bits=[...Buffer.from(seed,'hex')].map(n=>n.toString(2).padStart(8,'0')).join('')
 return bits.match(/.{5}/g).map(s=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(s,2)]).join('')
}
export const validUser=u=>typeof u==='string'&&/^[a-z][a-z0-9_-]{2,31}$/.test(u)&&!/(?:\D*\d){12}/.test(u)
export async function provision(repo,user,password){
 if(!validUser(user)||typeof password!=='string'||password.trim().length<16||password.length>128)throw Error('Use a lowercase handle and 16–128 character passphrase')
 const salt=random(),seed=randomBytes(20).toString('hex')
 await repo.add(user,salt,await derive(password,salt),seed)
 return base32(seed)
}
export function auth(repo){
 const sessions=new Map(),attempts=new Map()
 const pending=new Map()
 let busy=0
 function limit(key,n){
  const t=Date.now()
  for(const [k,v] of attempts)if(v.until<=t)attempts.delete(k)
  if(!attempts.has(key))attempts.set(key,{count:0,until:t+600000})
  return ++attempts.get(key).count>n
 }
 return {
  enroll(ip){
   for(const [id,item] of pending)if(item.until<=Date.now())pending.delete(id)
   if(limit('enroll:'+ip,10)||pending.size>=100)return null
   const id=random(),seed=randomBytes(20).toString('hex')
   pending.set(id,{ip,seed,until:Date.now()+300000})
   return {id,secret:base32(seed)}
  },
  async register(ip,{id,user,password,otp}){
   const item=pending.get(id)
   if(!item||item.ip!==ip||item.until<Date.now()||busy>=2||limit('register:'+ip,12))return false
   if(!validUser(user)||typeof password!=='string'||password.trim().length<16||password.length>128||typeof otp!=='string')return false
   const step=Math.floor(Date.now()/30000)
   if(code(item.seed,step)!==otp)return false
   pending.delete(id)
   busy++
   try{
    const salt=random()
    await repo.add(user,salt,await derive(password,salt),item.seed,step)
    return true
   }catch{return false}finally{busy--}
  },
  async login(ip,{user,password,otp}){
   if(limit('ip:'+ip,30)||!validUser(user)||limit('user:'+user,6)||busy>=2)return null
   if(typeof password!=='string'||password.length>128||typeof otp!=='string'||!/^\d{6}$/.test(otp))return null
   busy++
   try{
    const row=await repo.account(user)
    const hash=await derive(password,row?.salt||random())
    if(!row||!timingSafeEqual(row.hash,hash))return null
    const now=Date.now(),step=Math.floor(now/30000)
    const seed=repo.seed(row)
    const match=[step,step-1,step+1].find(n=>timingSafeEqual(Buffer.from(code(seed,n)),Buffer.from(otp)))
    if(!match||!await repo.consume(user,match))return null
    const token=random()
    for(const [k,v] of sessions)if(v.exp<=now||v.idle<=now)sessions.delete(k)
    sessions.set(digest(token),{user,exp:now+8*3600000,idle:now+900000})
    return token
   }finally{busy--}
  },
  resolve(token,logout=false){
   const key=digest(token),s=sessions.get(key),now=Date.now()
   if(logout||s?.exp<=now||s?.idle<=now)sessions.delete(key)
   if(!sessions.has(key))return null
   s.idle=now+900000
   return s.user
  }
 }
}
