import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {auth} from './backend/auth.mjs'
import {database} from './backend/database.mjs'
import {scope,view,mutate,list} from './backend/workspace.mjs'
import {validUser} from './backend/auth.mjs'
export function server(repo,origin,registration=false){
 const sessions=auth(repo)
 const allowed=new Set([origin,'https://localhost','capacitor://localhost'])
 const files={'/welcome':'index.html','/site.css':'site.css','/?demo':'index.html','/':'index.html','/app.js':'app.js','/style.css':'style.css','/config.js':'config.js','/qr.js':'qr.js'}
 return createServer(async(req,res)=>{
  const send=(status,obj={})=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
  try{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('Referrer-Policy','no-referrer')
   res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'")
   if(req.headers.host!==new URL(origin).host)return send(403)
   if(req.method==='GET'&&Object.hasOwn(files,req.url)){
    const name=files[req.url],file=readFileSync((['/welcome','/site.css'].includes(req.url)?'site/':'www/')+name)
    res.setHeader('Content-Type',(name.endsWith('html')?'text/html':name.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8')
    if(name==='config.js')return res.end(file.toString()+';window.REGISTRATION='+registration)
    return res.end(file)
   }
   if(!allowed.has(req.headers.origin))return send(403)
   res.setHeader('Access-Control-Allow-Origin',req.headers.origin)
   res.setHeader('Vary','Origin')
   res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
   res.setHeader('Access-Control-Allow-Methods','POST')
   if(req.method==='OPTIONS')return send(204)
   if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send(415)
   let size=0,chunks=[]
   for await(const c of req){size+=c.length;if(size>2048)return send(413);chunks.push(c)}
   let body
   try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{return send(400)}
   if(!body||typeof body!=='object'||Array.isArray(body))return send(400)
   if(req.url==='/api/enroll'&&registration){
    const setup=sessions.enroll(req.socket.remoteAddress)
    return setup?send(200,setup):send(429)
   }
   if(req.url==='/api/register'&&registration){
    if(Object.keys(body).sort().join()!=='id,otp,password,user')return send(400)
    return await sessions.register(req.socket.remoteAddress,body)?send(204):send(422,{error:'Registration failed'})
   }
   if(req.url==='/api/login'){
    const token=await sessions.login(req.socket.remoteAddress,body)
    return token?send(200,{token,user:body.user}):send(401)
   }
   const token=/^Bearer ([\w-]{43})$/.exec(req.headers.authorization||'')?.[1]||''
   const user=sessions.resolve(token,req.url==='/api/logout')
   if(req.url==='/api/logout')return send(204)
   if(!user)return send(401)
   try{
    if(req.url==='/api/properties')return send(200,list(await repo.read(user),user))
    const ctx=scope(user,body.space)
    if(req.url==='/api/read')return send(200,view(await repo.read(ctx.owner),ctx))
    if(req.url==='/api/change'){
     if(!['command,revision','command,revision,space'].includes(Object.keys(body).sort().join()))return send(400)
     const cmd=body.command
     if(cmd?.action==='grant'){
      if(ctx.owner!==user||!validUser(cmd.user)||!await repo.account(cmd.user))return send(403)
     }
     const root=await repo.update(ctx.owner,d=>mutate(d,ctx,body.revision,cmd))
     return send(200,view(root,ctx))
    }
    send(404)
   }catch(e){
    if(e.message==='Access denied')return send(403,{error:'Access denied'})
    if(e.message==='Refresh required')return send(409,{error:e.message})
    const safe=['Invalid details','Invalid mobile','Mobile already used','Room exists','Payment unavailable','Invalid amount','Invalid UPI ID','Bed unavailable']
    if(!safe.includes(e.message))throw e
    return send(422,{error:e.message})
   }
  }catch{send(500)}
 })
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077)
 mkdirSync('private',{recursive:true})
 const repo=await database()
  const origin=process.env.STAYBOOK_API||'http://127.0.0.1:4173'
  if(process.env.STAYBOOK_API&&(!origin.startsWith('https://')||new URL(origin).origin!==origin))throw Error('HTTPS origin required')
  server(repo,origin,process.env.STAYBOOK_REGISTRATION==='on').listen(4173,'127.0.0.1',()=>console.log('Staybook • '+origin))
}
