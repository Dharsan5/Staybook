import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {auth} from './backend/auth.mjs'
import {store} from './backend/store.mjs'
export function server(repo,origin){
 const sessions=auth(repo)
 const allowed=new Set([origin,'https://localhost','capacitor://localhost'])
 const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/config.js':'config.js','/qr.js':'qr.js'}
 return createServer(async(req,res)=>{
  const send=(status,obj={})=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
  try{
   res.setHeader('Cache-Control','no-store')
   res.setHeader('X-Content-Type-Options','nosniff')
   res.setHeader('Referrer-Policy','no-referrer')
   res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'")
   if(req.headers.host!==new URL(origin).host)return send(403)
   if(req.method==='GET'&&Object.hasOwn(files,req.url)){
    const name=files[req.url],file=readFileSync('www/'+name)
    res.setHeader('Content-Type',(name.endsWith('html')?'text/html':name.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8')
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
   if(req.url==='/api/login'){
    const token=await sessions.login(req.socket.remoteAddress,body)
    return token?send(200,{token}):send(401)
   }
   const token=/^Bearer ([\w-]{43})$/.exec(req.headers.authorization||'')?.[1]||''
   const user=sessions.resolve(token,req.url==='/api/logout')
   if(req.url==='/api/logout')return send(204)
   if(!user)return send(401)
   if(req.url==='/api/read')return send(200,repo.read(user))
   if(req.url==='/api/change'){
    if(Object.keys(body).sort().join()!=='command,revision')return send(400)
    try{return send(200,repo.change(user,body.revision,body.command))}
    catch(e){return send(e.message==='Refresh required'?409:422,{error:/^[A-Za-z ]{1,32}$/.test(e.message)?e.message:'Invalid details'})}
   }
   send(404)
  }catch{send(500)}
 })
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077)
 mkdirSync('private',{recursive:true})
 const repo=store('private/stay.db',process.env.STAYBOOK_KEY)
  const origin=process.env.STAYBOOK_API||'http://127.0.0.1:4173'
  if(process.env.STAYBOOK_API&&(!origin.startsWith('https://')||new URL(origin).origin!==origin))throw Error('HTTPS origin required')
  server(repo,origin).listen(4173,'127.0.0.1',()=>console.log('Staybook • '+origin))
}
