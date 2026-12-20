import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
export function vault(secret){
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
 return {seal,open}
}
export function privateText(secret){
 const {seal,open}=vault(secret)
 return {
  encode:(context,text)=>seal(context,text).toString('base64'),
  decode:(context,text)=>open(context,Buffer.from(text,'base64')),
 }
}
