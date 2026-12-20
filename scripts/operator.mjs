import {database} from '../backend/database.mjs'
import {adminId} from '../backend/gateway.mjs'
const repo=await database()
try{
 const row=await repo.account(process.argv[2])
 if(!row)throw Error('Provision and verify this operator first')
 console.log(adminId(row))
}finally{await repo.close()}
