// Read-only prerequisite check. Never calls package managers, adb, or Gradle.
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
const env=process.env
const windows=process.platform==='win32'
const sdk=env.ANDROID_HOME||env.ANDROID_SDK_ROOT||
 (windows?join(env.LOCALAPPDATA||join(homedir(),'AppData','Local'),'Android','Sdk'):
 join(homedir(),process.platform==='darwin'?'Library':'Android',process.platform==='darwin'?'Android/sdk':'Sdk'))
let missing=0
function check(label,ok){
 console.log(ok?'OK     ':'MISSING',label)
 if(!ok)missing++
}
check('Node.js 24 or newer',Number(process.versions.node.split('.')[0])>=24)
for(const name of ['core','cli','android']){
 const file=join('node_modules','@capacitor',name,'package.json')
 check('@capacitor/'+name+' 8',existsSync(file)&&JSON.parse(readFileSync(file)).version.startsWith('8.'))
}
check('Web assets',existsSync('www/index.html')&&existsSync('www/app.js'))
check('Android SDK platform tools',existsSync(join(sdk,'platform-tools',windows?'adb.exe':'adb')))
check('Android SDK platform 36',existsSync(join(sdk,'platforms','android-36','android.jar')))
const gradle=join('android',windows?'gradlew.bat':'gradlew')
console.log(existsSync(gradle)?'Android project present':'Android project not generated yet')
console.log('No changes made. Confirm Android Studio, Java and device compatibility separately.')
process.exitCode=missing?1:0
