import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const html=readFileSync(new URL('./Staybook-demo.html',import.meta.url))
const host='127.0.0.1:4174'
createServer((req,res)=>{
 if(req.method!=='GET'||req.url!=='/'||req.headers.host!==host){
  res.writeHead(404);res.end();return
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
 'X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'})
 res.end(html)
}).listen(4174,'127.0.0.1',()=>console.log('Fictional demo only. Open http://'+host+' — Ctrl+C stops it.'))
