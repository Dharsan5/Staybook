// Operator-only reconciliation. No credentials or payment instrument data.
import {nowIST} from '../web/model.mjs'

export type Plan = 'Pilot' | 'Portfolio'
export interface Subscription {
 month: string
 plan: Plan
 amount: number
 at: string
}
export interface SubscriptionLedger {
 revision: number
 planRequest?: {plan: Plan, at: string}
 subscriptions?: Subscription[]
}

export function recordSubscription(root: SubscriptionLedger, month: string, plan: string, amount: string): void {
 if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)||month>nowIST().month||
    (plan!=='Pilot'&&plan!=='Portfolio')||!/^\d{1,6}$/.test(amount)||Number(amount)<1)
  throw Error('Invalid subscription')
 if(root.planRequest?.plan!==plan)throw Error('Owner preference required')
 if(root.subscriptions?.some(x=>x.month===month))throw Error('Month already reconciled')
 ;(root.subscriptions??=[]).push({month,plan,amount:Number(amount),at:new Date().toISOString()})
 root.revision++
}

export function subscriptionRevenue(root: SubscriptionLedger, year: string): number {
 if(!/^20\d\d$/.test(year))throw Error('Invalid year')
 return (root.subscriptions||[]).filter(x=>x.month.startsWith(year)).reduce((sum,x)=>sum+x.amount,0)
}
