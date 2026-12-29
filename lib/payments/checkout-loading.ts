// Presentation gate only: Paddle must report loaded AND the existing display
// validation must accept totals for the same transaction before revealing either column.
export type CheckoutReadiness={reportedLoaded:boolean;verifiedTotals:boolean};
export const initialCheckoutReadiness:CheckoutReadiness={reportedLoaded:false,verifiedTotals:false};
export function advanceCheckoutReadiness(previous:CheckoutReadiness,eventName:string,validTotals:boolean):CheckoutReadiness{
 return {reportedLoaded:previous.reportedLoaded||eventName==='checkout.loaded',verifiedTotals:previous.verifiedTotals||validTotals};
}
export const checkoutReady=(state:CheckoutReadiness)=>state.reportedLoaded&&state.verifiedTotals;
export function checkoutPresentation(ready:boolean,hasTotals:boolean,error:boolean){
 const visible=ready&&hasTotals&&!error;
 return {visible,pending:!visible&&!error};
}
