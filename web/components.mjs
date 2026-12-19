export const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
export const money=n=>'₹'+n.toLocaleString('en-IN')
export function avatar(name,index=0){
 const words=name.trim().split(/\s+/)
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ta'):null
 const first=w=>segmenter?segmenter.segment(w)[Symbol.iterator]().next().value.segment:Array.from(w)[0]
 const letters=[words[0],...(words.length>1?[words.at(-1)]:[])].map(first).join('').toUpperCase()
 return `<i aria-hidden="true" class="avatar c${index%4}">${esc(letters)}</i>`
}
export function capacity(used,total,label){
 const percent=total?Math.round(100*used/total):0
 return `<div class="capacity"><span>${label} · ${used} / ${total}</span><strong>${percent}%</strong><progress aria-label="${label}" max="100" value="${percent}"></progress></div>`
}
export const matches=(query,...values)=>values.join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
