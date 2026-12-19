const paths={
 home:'M3 20V10L12 2l9 8v10H3M9 20v-7h6v7',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 bed:'M2 19v-7h20v7M4 12V6h16v6M12 6v6M2 17h20',people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4q7 3 0 7m1 3q5 1 5 7',
 chat:'M3 4h18v14H8l-5 4zM7 9h10M7 13h6',plus:'M12 5v14M5 12h14',left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',
 calendar:'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 check:'M4 12l5 5L20 6',close:'M6 6l12 12M18 6L6 18',qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4M14 21h1M21 14h.1',
 chart:'M4 20V9h4v11zM10 20V4h4v16zM16 20v-7h4v7z',refresh:'M20 11a8 8 0 1 0-1 6M20 4v7h-7'
}
export const icon=k=>k?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>':''
export function art(i){
 const color=['#0a9f79','#f28a21','#8361e7'][i],light=['#85ebbc','#ffce71','#c5b4ff'][i]
 const coins=(x,y,n)=>Array.from({length:n},(_,j)=>`<ellipse cx="${x}" cy="${y-j*5}" rx="20" ry="7" fill="url(#g${i})" stroke="white"/>`).join('')
 return `<svg class="art" viewBox="0 0 130 100" aria-hidden="true"><defs><linearGradient id="g${i}"><stop stop-color="${light}"/><stop offset="1" stop-color="${color}"/></linearGradient></defs>
 <ellipse cx="65" cy="85" rx="53" ry="9" fill="${color}" opacity=".16"/>
 <path fill="${color}" d="M13 24l2 7 5 2-5 2-2 7-2-7-5-2 5-2zM113 7l2 6 4 2-4 2-2 6-2-6-4-2 4-2zM121 32l3 5-3 5-3-5z"/>
 ${i===2?`<path fill="${color}" d="M14 70V32l44-21v29l57 25v9L69 96z"/><path fill="${light}" d="M14 57l45-22 56 28-46 24z"/><path fill="white" d="M19 50l40-19 51 25-41 21z"/><path fill="#eae4ff" d="M19 50v8l50 26v-7z"/><path fill="#b398fa" d="M69 77l41-21v8L69 84zM37 59l41-19 12 6-41 19z"/><path fill="white" stroke="#d2c6fa" stroke-width="3" d="M19 44l34-16 12 6-34 16z"/>`:i===1?`<circle cx="75" cy="50" r="36" fill="white" stroke="url(#g1)" stroke-width="7"/><path d="M75 26v24l17 10" stroke="${color}" stroke-width="5" stroke-linecap="round" fill="none"/>${coins(36,84,4)}`:`${coins(56,75,11)}${coins(29,83,5)}<circle cx="87" cy="61" r="27" fill="url(#g0)" stroke="white" stroke-width="3"/><path d="M74 61l9 9 17-18" fill="none" stroke="white" stroke-width="5" stroke-linecap="round"/>`}
 </svg>`
}
