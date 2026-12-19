// Render-only smoke test. This fixture does not emulate browser layout or native controls.
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const listeners={},root={},rows={},dialog={addEventListener(){},showModal(){this.open=true},close(){this.open=false}}
const document={documentElement:{},addEventListener:(k,f)=>listeners[k]=f,querySelector:s=>({'#root':root,dialog,'#rows':rows}[s])}
const window={scrollTo(){},addEventListener(){}}
const src=readFileSync('Staybook-demo.html','utf8').split('<script>')[1].split('</script>')[0]
vm.runInNewContext(src,{document,window,crypto,clearTimeout,setTimeout})
const click=async(a,id='')=>{
 listeners.click({target:{closest:()=>({dataset:{a,id}})}})
 await new Promise(r=>setImmediate(r))
}
assert.match(root.innerHTML,/93,000/)
assert.match(rows.innerHTML,/Kavya/)
await click('pay','1')
assert.match(dialog.innerHTML,/verified/)
assert.match(dialog.innerHTML,/name="amount"/)
await click('receipt','7')
assert.match(dialog.innerHTML,/Print \/ Save PDF/)
await click('move','1')
assert.match(dialog.innerHTML,/107-C/)
await click('year')
assert.match(dialog.innerHTML,/Net rent/)
await click('properties')
assert.match(dialog.innerHTML,/Add property/)
await click('close')
await click('lang')
assert.match(root.innerHTML,/வாடகை/)
for(const [i,label] of ['வாடகை','101-A','Kavya','வைஃபை'].entries()){
 await click('page',String(i))
 assert.ok(root.innerHTML.includes(label))
}
console.log('Demo rendered dashboard, rent rows, payment form, Tamil and four sections')

// Check the actual generated client entry points without loading a device or a network.
for (const [platform,api,expected] of [
 ['web','','Owner sign in'],
 ['android','','Try demo'],
 ['ios','','Try demo'],
 ['android','https://fictional.invalid','Owner sign in'],
 ['ios','https://fictional.invalid','Owner sign in']
]){
 const view={innerHTML:''}
 const runtime={API:api,Capacitor:{isNativePlatform:()=>platform!=='web'},addEventListener(){}}
 const doc={documentElement:{},addEventListener(){},querySelector:s=>s==='#root'?view:dialog}
 vm.runInNewContext(readFileSync('www/app.js','utf8'),{window:runtime,document:doc,crypto})
 assert.ok(view.innerHTML.includes(expected),platform)
 assert.equal(view.innerHTML.includes('name="password"'),expected==='Owner sign in')
}
console.log('Five simulated web/native startup cases passed')
