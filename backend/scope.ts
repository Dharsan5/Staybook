export interface WorkspaceScope {
 readonly owner: string
 readonly id: string
 readonly user: string
}

// Parsing a property key does not grant access. The workspace checks membership.
export function scope(user: string, key?: unknown): WorkspaceScope {
 if(key===undefined||key==='')return {owner:user,id:'main',user}
 const match=typeof key==='string'&&/^([a-z][a-z0-9_-]{2,31})\/(main|[0-9a-f-]{36})$/.exec(key)
 if(!match||!match[1]||!match[2])throw Error('Access denied')
 return {owner:match[1],id:match[2],user}
}
