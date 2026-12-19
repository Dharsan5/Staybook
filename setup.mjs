// Local pilot only. Collect a new owner's passphrase without echo or shell history.
import {stdin,stdout} from 'node:process'
import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {mkdirSync} from 'node:fs'
import {store} from './backend/store.mjs'
import {provision} from './backend/auth.mjs'
if(!stdin.isTTY||!stdout.isTTY)throw Error('Use a private interactive terminal')
process.umask(0o077)
mkdirSync('private',{recursive:true})
const repo=store('private/stay.db',process.env.STAYBOOK_KEY)
const muted=new Writable({write(chunk,encoding,done){done()}})
const rl=createInterface({input:stdin,output:muted,terminal:true})
try{
 stdout.write('New passphrase (16–128 characters, hidden): ')
 const pass=await rl.question('')
 stdout.write('\nRepeat passphrase: ')
 if(await rl.question('')!==pass)throw Error('Passphrases differ')
 console.log('\nEnter once in a trusted authenticator (time based, SHA1, 30 seconds, six digits):')
 console.log(await provision(repo,process.argv[2],pass))
}finally{rl.close();repo.close()}
