// @ts-check
/**
 * @param {string} path
 * @param {unknown} body
 * @param {string} token
 * @returns {Promise<Response>}
 */
export async function post(path,body,token){
 return fetch(window.API+'/api/'+path,{
  method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  body:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)
 })
}
