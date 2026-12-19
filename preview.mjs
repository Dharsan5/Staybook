import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const html=readFileSync(new URL('./Staybook-demo.html',import.meta.url))
const host='127.0.0.1:4174'
createServer((req,res)=>{
 if(req.method!=='GET'||!['/','/?demo','/welcome','/site.css'].includes(req.url)||req.headers.host!==host){
  res.writeHead(404);res.end();return
 }
 if(req.url==='/welcome'||req.url==='/site.css'){
  const css=req.url==='/site.css'
  res.writeHead(200,{'Content-Type':css?'text/css':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'"})
  return res.end(readFileSync(css?'site/site.css':'site/index.html'))
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
 'X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'})
 res.end(html)
}).listen(4174,'127.0.0.1',()=>console.log('Fictional demo only. Open http://'+host+' — Ctrl+C stops it.'))
