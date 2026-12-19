import {blank,apply} from '../web/model.mjs'
import {validUser} from './auth.mjs'
import {permitted} from './policy.ts'

function allow(ok){if(!ok)throw Error('Access denied')}
function verify(ok){if(!ok)throw Error('Invalid details')}
export {scope} from './scope.ts'
function access(root,{user,owner,id}){
 const data=id==='main'?root:root.properties?.find(x=>x.id===id)?.data
 allow(data)
 const grant=user===owner?{role:'owner'}:data.grants?.find(g=>g.user===user)
 allow(grant)
 if(grant.role==='tenant')allow(data.people.some(p=>p.id===grant.person&&!p.end))
 return {data,grant}
}
export function view(root,ctx){
 const {data,grant:{role,person}}=access(root,ctx)
 const {properties,grants,planRequest,subscriptions,...base}=data
 if(role==='owner')return {...base,...(grants?{grants}:{}),...(planRequest?{planRequest}:{}),...(subscriptions?{subscriptions}:{})}
 if(role==='manager')return {...base,role}
 if(role==='staff')return {...blank(),role,revision:data.revision,property:data.property,
  people:data.people.filter(p=>data.issues.some(i=>i.person===p.id)).map(({id,bed})=>({id,bed,name:'—'})),issues:data.issues}
 allow(role==='tenant')
 return {...blank(),role,property:data.property,upi:data.upi,revision:data.revision,
  people:data.people.filter(p=>p.id===person),payments:data.payments.filter(p=>p.id===person),
  issues:data.issues.filter(x=>x.person===person),entries:data.entries.filter(x=>x.id===person)}
}
export function list(root,user){
 return [{key:user+'/main',name:root.property},...(root.properties||[]).map(x=>({key:user+'/'+x.id,name:x.data.property}))]
}
export function mutate(root,ctx,revision,command){
 const {data,grant}=access(root,ctx)
 if(revision!==data.revision)throw Error('Refresh required')
 verify(command&&typeof command.action==='string')
 allow(permitted(grant.role,command.action,command.person,grant.person))
 const exact=keys=>verify(Object.keys(command).sort().join()===keys)
 const {user,role,person}=command
 switch(command.action){
 case 'grant':
  exact('action,person,role,user')
  verify(validUser(user)&&user!==ctx.owner&&['manager','staff','tenant'].includes(role))
  verify(role==='tenant'?data.people.some(p=>p.id===person&&!p.end):person==='')
  verify(!data.grants?.some(g=>g.user===user||person&&g.person===person))
  ;(data.grants??=[]).push({user,role,person})
  break
 case 'revoke':
  exact('action,user')
  verify(validUser(user)&&data.grants?.some(g=>g.user===user))
  data.grants=data.grants.filter(g=>g.user!==user)
  break
 case 'newProperty':{
  exact('action,property')
  verify(ctx.id==='main'&&(root.properties?.length||0)<49)
  const next=apply(blank(),{...command,action:'property',upi:''})
  verify(!list(root,ctx.owner).some(x=>x.name===next.property))
  ;(root.properties??=[]).push({id:crypto.randomUUID(),data:next})
  break
 }
 case 'requestPlan':
  exact('action,plan')
  verify(ctx.id==='main'&&['Pilot','Portfolio'].includes(command.plan))
  root.planRequest={plan:command.plan,at:new Date().toISOString()}
  break
 default:
  apply(data,command)
  return
 }
 data.revision++
}
