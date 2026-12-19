import {writeFileSync as write,mkdirSync} from 'node:fs'
import {bundle} from './bundle.mjs'

const files=bundle(process.env.STAYBOOK_API)
mkdirSync('www',{recursive:true})
for(const [name,data] of Object.entries(files)) write('www/'+name,data)

// A portable sandbox for demonstrations. No API, sign-in, or external requests.
write('Staybook-demo.html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>Staybook • Demo</title><style>${files['style.css']}</style></head>
<body><div id="root"></div><dialog></dialog><div role="status" id="toast"></div>
<script>window.DEMO_ONLY=true;\n${files['qr.js']}\n${files['app.js']}</script></body></html>`)
