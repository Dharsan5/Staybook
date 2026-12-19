// @ts-check
/** @param {unknown} x */
export const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
/** @param {number} n */
export const money=n=>'₹'+n.toLocaleString('en-IN')
/** @param {string} name @param {number} [index] */
export function avatar(name,index=0){
 const words=name.trim().split(/\s+/)
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ta'):null
 /** @param {string} [w] */
 const first=(w='')=>{
  if(segmenter){
   for(const part of segmenter.segment(w))return part.segment
  }
  return Array.from(w)[0]??''
 }
 const letters=(first(words[0])+(words.length>1?first(words.at(-1)):'')).toUpperCase()
 return `<i aria-hidden="true" class="avatar c${index%4}">${esc(letters)}</i>`
}
/** @param {number} used @param {number} total @param {string} label */
export function capacity(used,total,label){
 const percent=total?Math.round(100*used/total):0
 return `<div class="capacity"><span>${label} · ${used} / ${total}</span><strong>${percent}%</strong><progress aria-label="${label}" max="100" value="${percent}"></progress></div>`
}
/** @param {string} query @param {...(string | undefined)} values */
export const matches=(query,...values)=>values.join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
