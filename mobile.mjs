import {readFileSync,copyFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const targets=['android/app/src/main/assets','ios/App/App']
for(const dir of ['.',...targets]){
 const cfg=JSON.parse(readFileSync(dir+'/capacitor.config.json','utf8'))
 assert.equal(cfg.appId,'in.staybook.manager')
 assert.deepEqual(cfg.server,{androidScheme:'https',cleartext:false})
 assert.equal(cfg.android.allowMixedContent,false)
 assert.equal(cfg.android.webContentsDebuggingEnabled,false)
 assert.equal(cfg.ios.webContentsDebuggingEnabled,false)
}
assert.match(readFileSync('android/app/src/main/AndroidManifest.xml','utf8'),/android:usesCleartextTraffic="false"/)
assert.doesNotMatch(readFileSync('ios/App/App/Info.plist','utf8'),/NSAllowsArbitraryLoads/)
for(const name of ['index.html','config.js','qr.js','style.css','app.js']){
 const source='www/'+name
 assert.doesNotMatch(readFileSync(source,'utf8'),/127\.0\.0\.1:5173|reload\.js/)
 for(const dir of targets)copyFileSync(source,dir+'/public/'+name)
}
console.log('Android and iOS assets prepared.',process.env.STAYBOOK_API?'HTTPS origin configured.':'Demo only. Set STAYBOOK_API before commercial builds.')
