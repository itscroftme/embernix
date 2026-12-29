// Search newest-first using Paddle's documented ordering and cursor pagination.
// Absence is never proof of failure for a request with an unknown outcome.
type PageFetcher=(after:string|null)=>Promise<any>;
export async function discoverPaddleOrder(order:string,createdAt:string,fetchPage:PageFetcher,maxPages=3){
 const start=Date.parse(createdAt)-120_000;
 if(!Number.isFinite(start))throw Error('Invalid order timestamp');
 let after:string|null=null,previous=Infinity;
 const matches:any[]=[];
 for(let page=0;page<maxPages;page++){
  const response=await fetchPage(after),rows=response?.data,pagination=response?.meta?.pagination;
  if(!Array.isArray(rows)||typeof pagination?.has_more!=='boolean')throw Error('Incomplete provider listing');
  let reachedStart=false;
  for(const t of rows){
   const time=Date.parse(t.created_at);
   if(!Number.isFinite(time)||time>previous)throw Error('Unexpected transaction order');
   previous=time;
   if(time<start)reachedStart=true;
   if(t.custom_data?.embernix_order_id===order)matches.push(t);
  }
  if(matches.length>1)throw Error('Multiple provider transactions require review');
  if(reachedStart||!pagination.has_more)return matches[0]??null;
  if(typeof pagination.next!=='string')throw Error('Incomplete provider cursor');
  const next=new URL(pagination.next).searchParams.get('after');
  if(!next||next===after||! /^[a-zA-Z0-9_-]{1,200}$/.test(next))throw Error('Invalid provider cursor');
  after=next;
 }
 throw Error('Checkout discovery requires review');
}
export const discoveryQuery=(after:string|null)=>new URLSearchParams({order_by:'created_at[DESC]',per_page:'30',...(after?{after}:{})});
