import {writeFileSync as write,mkdirSync} from 'node:fs'
import {bundle} from './bundle.mjs'

const fallback=process.argv.includes('--live-fallback')
const files=bundle(fallback?'':process.env.STAYBOOK_API)
const offlineDir='android/app/build/generated/staybookLive/public'
if(fallback){
 mkdirSync(offlineDir,{recursive:true})
}else{
 mkdirSync('www',{recursive:true})
 for(const [name,data] of Object.entries(files)) write('www/'+name,data)
}

// A portable sandbox for demonstrations. No API, sign-in, or external requests.
const notice=fallback?'<div role="status" style="padding:9px;text-align:center;background:#432694;color:white;font-size:13px">Offline demo · Run <strong>npm run dev:android</strong> on your PC for live updates.</div>':''
write(fallback?offlineDir+'/offline.html':'Staybook-demo.html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>Staybook • Demo</title><style>${files['style.css']}</style></head>
<body>${notice}<div id="root"></div><dialog></dialog><div role="status" id="toast"></div>
<script>window.DEMO_ONLY=true;\n${files['qr.js']}\n${files['app.js']}</script></body></html>`)
