import {randomBytes} from 'node:crypto'
import {store} from './backend/store.mjs'
import {server} from './server.mjs'
if(process.env.STAYBOOK_API)throw Error('Unset STAYBOOK_API before starting the disposable local pilot')
const origin='http://127.0.0.1:4173'
const repo=store(':memory:',randomBytes(32).toString('hex'))
server(repo,origin,true).listen(4173,'127.0.0.1',()=>{
 console.log('Temporary pilot at '+origin+'/welcome. Use fictional accounts only. Ctrl+C discards all records.')
})
