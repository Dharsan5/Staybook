import {execFileSync} from 'node:child_process'
import {readFileSync, watch} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {Script} from 'node:vm'
import {bundle} from './bundle.mjs'

const config = JSON.parse(readFileSync('android/app/src/live/assets/capacitor.config.json'))
const {hostname, host, port} = new URL(config.server.url)
if (hostname !== '127.0.0.1' || !port || config.appId !== 'in.staybook.manager.live') {
  throw Error('Expected the USB loopback configuration and Staybook Live package')
}
const socket = 'tcp:' + port
const adb = (...args) => execFileSync('adb', ['-d', ...args], {encoding:'utf8', timeout:90000}).trim()
const types = {'index.html':'text/html', 'style.css':'text/css', 'app.js':'text/javascript',
  'qr.js':'text/javascript', 'config.js':'text/javascript', 'reload.js':'text/javascript'}

// Use the same bundle as production, with fictional demo data and no backend.
function compile(version) {
  const files = bundle()
  new Script(files['app.js'], {filename:'app.js'})
  new Script(files['qr.js'], {filename:'qr.js'})
  files['config.js'] += ';window.DEMO_ONLY=true;'
  files['index.html'] = files['index.html'].replace('</head>', '<script defer src="reload.js"></script></head>')
  files['reload.js'] = `
    const updates = new EventSource('/events');
    updates.onmessage = event => {
      if (event.data !== '${version}') {
        updates.close();
        location.reload();
      }
    };
    if (document.getElementById('root')?.childElementCount) fetch('/rendered/${version}');
  `
  return files
}

const clients = new Set()
let version, files, timer, reversed = false
function rebuild() {
  const next = Date.now()
  files = compile(next)
  version = next
  for (const client of clients) client.write('data: ' + version + '\n\n')
  console.log('Built web revision', version)
}

const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.headers.host !== host || req.method !== 'GET') return res.writeHead(403).end()
  if (req.url === '/events') {
    res.writeHead(200, {'Content-Type':'text/event-stream'})
    clients.add(res)
    res.on('close', () => clients.delete(res))
    return res.write('data: ' + version + '\n\n')
  }
  if (req.url === '/rendered/' + version) {
    console.log('WebView rendered revision', version)
    return res.writeHead(204).end()
  }
  const name = req.url === '/' ? 'index.html' : req.url.slice(1)
  if (!Object.hasOwn(types, name)) return res.writeHead(404).end()
  res.writeHead(200, {'Content-Type':types[name] + '; charset=utf-8'}).end(files[name])
})

function stop(code) {
  if (reversed) {
    try {
      adb('reverse', '--remove', socket)
    } catch {
      console.warn('Reconnect USB and run adb -d reverse --remove', socket)
    }
  }
  process.exit(code)
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

try {
  console.log('USB phone:', adb('get-serialno'))
  await once(server.listen(Number(port), hostname), 'listening')
  if (adb('reverse', '--list').split('\n').some(line => line.split(/\s+/)[1] === socket)) {
    throw Error(socket + ' is already reversed. Check adb -d reverse --list before removing a stale mapping.')
  }
  if (!process.argv.includes('--reuse-apk')) {
    console.log('Building Staybook Live offline…')
    const windows = process.platform === 'win32'
    const flags = ['--offline', '--no-daemon', '--no-parallel', '--max-workers=1',
      '-Dorg.gradle.jvmargs=-Xmx1024m -XX:+UseSerialGC', '-q', ':app:assembleLive']
    if (windows) {
      execFileSync('cmd.exe', ['/d','/s','/c','gradlew.bat ' + flags.map(f => '"' + f + '"').join(' ')],
        {cwd:'android', stdio:'inherit', windowsVerbatimArguments:true})
    } else {
      execFileSync('./gradlew', flags, {cwd:'android', stdio:'inherit'})
    }
  }
  console.log(adb('install', '-r', 'android/app/build/outputs/apk/live/app-live.apk'))
  rebuild()
  for (const dir of ['web','vendor']) {
    watch(dir, () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        try { rebuild() } catch (err) { console.error('Keeping previous revision:', err.message) }
      }, 150)
    })
  }
  adb('reverse', '--no-rebind', socket, socket)
  reversed = true
  console.log(adb('shell','am','start','-S','-n',config.appId + '/in.staybook.manager.MainActivity'))
  console.log('Save web files to reload. Ctrl+C stops the server and removes the USB mapping.')
} catch (err) {
  console.error(err.message)
  stop(1)
}
