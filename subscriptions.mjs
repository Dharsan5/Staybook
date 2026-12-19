import {database} from './backend/database.mjs'
import {validUser} from './backend/auth.mjs'
import {recordSubscription,subscriptionRevenue} from './backend/subscriptions.mjs'
const [action,user,period,plan,amount,confirm]=process.argv.slice(2)
if(!validUser(user)||!['report','record'].includes(action))throw Error('Expected report or record and an owner handle')
process.umask(0o077)
const repo=await database()
try{
 if(action==='report')console.log('Subscription revenue (INR)',subscriptionRevenue(await repo.read(user),period))
 else{
  if(confirm!=='--verified')throw Error('Verify receipt before recording')
  await repo.update(user,d=>recordSubscription(d,period,plan,amount))
  console.log('Recorded existing payment. No funds transferred.')
 }
}finally{await repo.close()}
