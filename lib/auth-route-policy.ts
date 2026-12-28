// Shared policy for browser pages, server actions and the auth callback.
// A return target is a local navigation destination, never an auth/API route.
const localOrigin='https://embernix.invalid';
const blockedRoots=['/sign-in','/sign-up','/forgot-password','/verify-email','/reset-password','/auth','/api','/_next'];
export function safeAuthReturn(value:unknown):string{
 if(typeof value!=='string'||value.length>2048||!value.startsWith('/')||value.startsWith('//')||/[\\\u0000-\u0020\u007f]/.test(value))return '/account';
 try{
  const url=new URL(value,localOrigin);
  if(url.origin!==localOrigin)return '/account';
  // Reject encoded separators and dot segments after decoding, including
  // double-encoded auth names. Keep query strings intact for checkout returns.
  let path=url.pathname;
  for(let i=0;i<4;i++){
   const decoded=decodeURIComponent(path);
   if(decoded===path)break;
   path=decoded;
  }
  if(/[%\\\u0000-\u0020\u007f]/.test(path)||path.startsWith('//')||path.split('/').some(part=>part==='.'||part==='..'))return '/account';
  const normalized=path.replace(/\/+$/,'').toLowerCase()||'/';
  if(blockedRoots.some(root=>normalized===root||normalized.startsWith(root+'/')))return '/account';
  return url.pathname+url.search+url.hash;
 }catch{return '/account'}
}
export function guestRedirect(mode:string,user:{email_confirmed_at?:string|null}|null,next:unknown):string|null{
 if(!user)return null;
 if(mode==='sign-in'||mode==='sign-up'||mode==='forgot-password'||(mode==='verify-email'&&user.email_confirmed_at))return safeAuthReturn(next);
 return null;
}
export function protectedPage(path:string):boolean{
 return path==='/account'||path.startsWith('/account/')||path==='/admin'||path.startsWith('/admin/');
}
