import {readFileSync as read,readdirSync} from 'node:fs'

export function bundle(api=''){
  if(api&&(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(api)||new URL(api).origin!==api))throw Error('Use an HTTPS origin without a trailing slash')
  const mods=readdirSync('vendor').filter(f=>f.endsWith('.js')).map(f=>JSON.stringify('./'+f.slice(0,-3))+':function(module,require){\n'+read('vendor/'+f,'utf8')+'\n}').join(',\n')
  const qr=`window.QR=(()=>{const mods={${mods}},cache={};function load(k){if(!cache[k]){let m={};mods[k](m,load);cache[k]=m.exports}return cache[k]}return load('./index')})();`
  const css=read('web/style.css','utf8')
  const html=read('web/index.html','utf8').replace('API_POLICY',api)
  const config='window.API='+JSON.stringify(api)
  const code=['model.mjs','locale.mjs','art.mjs','payment.mjs','components.mjs','api.mjs','app.mjs']
   .map(f=>read('web/'+f,'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n;\n')
  const app='(()=>{\n"use strict";\n'+code+'\n})();'
  return {'index.html':html,'config.js':config,'style.css':css,'qr.js':qr,'app.js':app}
}
