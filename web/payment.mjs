// @ts-check
/**
 * @param {{upi: string, property: string}} d
 * @param {{rent: number} | null} [p]
 * @returns {string}
 */
export function paymentURI(d,p){
 return 'upi://pay?pa='+encodeURIComponent(d.upi)+'&pn='+encodeURIComponent(d.property)+(p?'&am='+p.rent+'.00':'')+'&cu=INR'
}
