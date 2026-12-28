'use server';
import {db,configured,currentUser} from './supabase';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {normalizeRichContent} from './rich-content';
import {safeAuthReturn,guestRedirect} from './auth-route-policy';
type ActionResult={error?:string;message?:string};
const result=(error:string):ActionResult=>({error});
const baseUrl=()=> (process.env.NEXT_PUBLIC_SITE_URL||'http://localhost:3000').replace(/\/$/,'');
export async function authAction(mode:string,f:FormData):Promise<ActionResult>{
 if(!configured())return result('Supabase is not configured. Add your project credentials to .env.local.');
 const s=await db(),email=String(f.get('email')||'').trim(),password=String(f.get('password')||''),next=safeAuthReturn(f.get('next'));
 // Reject stale guest forms too, not only direct page navigation.
 if(['sign-in','sign-up','forgot-password','verify-email'].includes(mode)){
  const destination=guestRedirect(mode,await currentUser(),next);if(destination)redirect(destination);
 }
 if(mode==='sign-in'){
  const {data,error}=await s.auth.signInWithPassword({email,password});if(error)return result(error.message);
  // Do not reuse the pre-login request-cached user after the session changes.
  const allowed=data.user?await s.rpc('account_allowed',{p_user:data.user.id}):null;
  if(!allowed||allowed.error||allowed.data!==true){await s.auth.signOut();return result('Account restricted. Contact support@embernix.org.');}
  revalidatePath('/','layout');redirect(next);
 }
 if(mode==='sign-up'){
  const username=String(f.get('username')||'').trim();if(!/^[a-zA-Z0-9_]{3,32}$/.test(username))return result('Use 3 to 32 letters, numbers or underscores.');
  if(!z.email().safeParse(email).success)return result('Enter a valid email address.');
  if(password.length<8||password!==f.get('confirm'))return result('Passwords must match and contain at least 8 characters.');
  if(f.get('terms')!=='on')return result('Accept the terms and privacy policy.');
  const {error}=await s.auth.signUp({email,password,options:{data:{username},emailRedirectTo:baseUrl()+'/auth/callback?next='+encodeURIComponent(next)}});
  if(error)return result(error.message);redirect('/verify-email?email='+encodeURIComponent(email)+'&next='+encodeURIComponent(next));
 }
 if(mode==='forgot-password'){
  await s.auth.resetPasswordForEmail(email,{redirectTo:baseUrl()+'/auth/callback?next=/reset-password'});return {message:'If an account exists, a password reset link has been sent.'};
 }
 if(mode==='verify-email'){
  const {error}=await s.auth.resend({type:'signup',email,options:{emailRedirectTo:baseUrl()+'/auth/callback?next='+encodeURIComponent(next)}});return error?result(error.message):{message:'Verification email requested. Check your inbox.'};
 }
 if(mode==='reset-password'){
  if(password.length<8||password!==f.get('confirm'))return result('Passwords must match and contain at least 8 characters.');
  const {data}=await s.auth.getUser();if(!data.user)return result('Open a valid password reset link first.');
  const {error}=await s.auth.updateUser({password});if(error)return result(error.message);await s.auth.signOut();revalidatePath('/','layout');redirect('/sign-in?reset=1');
 }
 return result('Unsupported action.');
}
export async function signOut(){if(configured()){const s=await db();await s.auth.signOut()}revalidatePath('/','layout');redirect('/')}
export async function markNotice(id:string,unread=false):Promise<ActionResult>{const user=await currentUser();if(!user)return result('Sign in first.');const s=await db();let q=s.from('notifications').update({read_at:unread?null:new Date().toISOString()}).eq('user_id',user.id);if(id!=='all')q=q.eq('id',id);const {error}=await q;revalidatePath('/','layout');return error?result(error.message):{message:'Updated'}}
export async function deleteNotice(id:string):Promise<ActionResult>{const user=await currentUser();if(!user)return result('Sign in first.');const s=await db();const {error}=await s.from('notifications').delete().eq('id',id).eq('user_id',user.id);revalidatePath('/','layout');return error?result(error.message):{message:'Deleted'}}
export async function updateAccount(f:FormData):Promise<ActionResult>{const user=await currentUser();if(!user)return result('Sign in first.');const s=await db();const field=String(f.get('field'));const value=String(f.get('value')||'').trim();let error;
 if(field==='username'){if(!/^[a-zA-Z0-9_]{3,32}$/.test(value))return result('Enter a valid username.');({error}=await s.from('profiles').update({username:value}).eq('id',user.id));}
 else if(field==='email'){if(!z.email().safeParse(value).success)return result('Enter a valid email.');({error}=await s.auth.updateUser({email:value},{emailRedirectTo:baseUrl()+'/auth/callback?next=/account/settings'}))}
 else if(field==='password'){if(value.length<8||value!==String(f.get('confirm')))return result('Passwords must match and contain at least 8 characters.');({error}=await s.auth.updateUser({password:value}))}
 else return result('Unknown field.');
 revalidatePath('/','layout');return error?result(error.message):{message:field==='email'?'Check your inboxes to confirm the change.':'Saved successfully.'};
}
export async function submitReview(productId:string,f:FormData):Promise<ActionResult>{const user=await currentUser();if(!user)return result('Sign in first.');const rating=Number(f.get('rating')),body=String(f.get('body')||'').trim();if(!Number.isInteger(rating)||rating<1||rating>5||!body||body.length>2000)return result('Enter a valid review.');const s=await db();const {error}=await s.rpc('submit_review',{p_product:productId,p_rating:rating,p_body:body});revalidatePath('/','layout');return error?result(error.message):{message:'Review saved.'}}
export async function requireAdmin(){const user=await currentUser();if(!user)return null;const s=await db();const {data}=await s.from('profiles').select('role').eq('id',user.id).maybeSingle();return data?.role==='admin'?{s,user}:null}
const slugSchema=z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const url=(v:FormDataEntryValue|null)=>{const t=String(v||'').trim();if(!t)return null;try{const u=new URL(t);if(u.protocol==='https:'||u.protocol==='http:')return u.href}catch{}throw new Error('Enter a valid HTTP(S) URL.')};
export async function adminSave(kind:string,f:FormData):Promise<ActionResult>{
 const a=await requireAdmin();if(!a)return result('Administrator access required.');const s=a.s;
 const id=String(f.get('id')||'');let error;
 try{
 if(kind==='category'){
  const slug=slugSchema.parse(String(f.get('slug'))),name=String(f.get('name')||'').trim();if(!name)throw Error('Name required.');
  const row={name,slug,description:String(f.get('description')||''),position:Number(f.get('position')||0)};
  ({error}=id?await s.from('categories').update(row).eq('id',id):await s.from('categories').insert(row));
 }else if(kind==='product'){
  const slug=slugSchema.parse(String(f.get('slug'))),title=String(f.get('title')||'').trim(),price=Number(f.get('price'));if(!title||!Number.isFinite(price)||price<0||price>100000)throw Error('Enter a title and valid price.');
  const row={slug,title,category_id:String(f.get('category_id')),summary:String(f.get('summary')||''),description:String(f.get('description')||''),description_json:f.get('description_json')?normalizeRichContent(JSON.parse(String(f.get('description_json')))):null,price_cents:Math.round(price*100),paddle_price_id:String(f.get('paddle_price_id')||'').trim()||null,whop_plan_id:String(f.get('whop_plan_id')||'').trim()||null,cover_url:url(f.get('cover_url')),demo_url:url(f.get('demo_url')),docs_url:url(f.get('docs_url')),license:String(f.get('license')||'Standard'),requirements:String(f.get('requirements')||''),seo_title:String(f.get('seo_title')||'')||null,seo_description:String(f.get('seo_description')||'')||null,seo_index:f.get('seo_index')==='on',social_image_url:url(f.get('social_image_url')),featured:f.get('featured')==='on',published:f.get('published')==='on',updated_at:new Date().toISOString()};
  ({error}=id?await s.from('products').update(row).eq('id',id):await s.from('products').insert(row));
 }else if(kind==='notification'){
  const title=String(f.get('title')||'').trim(),message=String(f.get('message')||'').trim(),link=String(f.get('link')||'').trim();if(!title||!message||title.length>150||message.length>2000||(link&&(!link.startsWith('/')||link.startsWith('//')||link.includes('\\'))))throw Error('Enter a valid title, message and internal path.');
  ({error}=await s.rpc('send_notification',{p_title:title,p_message:message,p_link:link||null,p_audience:String(f.get('audience')),p_target:String(f.get('target')||'')||null}));
 }else if(kind==='page'){
  const slug=slugSchema.max(100).parse(String(f.get('slug'))),title=String(f.get('title')||'').trim();
  if(!title||title.length>200)throw Error('Enter a page title under 201 characters.');
  if(['blog','kb','admin','account','products','cart','checkout','api','auth','sign-in','sign-up','forgot-password','reset-password','verify-email','_next','favicon','robots','sitemap'].includes(slug))throw Error('This URL is reserved.');
  if(id&&id!==slug)throw Error('Existing page URLs cannot be changed.');
  const raw=String(f.get('body_json')||'');if(!raw||raw.length>500000)throw Error('Invalid or oversized page content.');
  const body_json=normalizeRichContent(JSON.parse(raw));
  const seo_title=String(f.get('seo_title')||'').trim(),seo_description=String(f.get('seo_description')||'').trim();
  if(seo_title.length>200||seo_description.length>320)throw Error('SEO metadata is too long.');
  const row={slug,title,body:String(f.get('body')||''),body_json,published:f.get('published')==='on',seo_title:seo_title||null,seo_description:seo_description||null,seo_index:f.get('seo_index')==='on'};
  ({error}=id?await s.from('pages').update(row).eq('slug',id):await s.from('pages').insert(row));
 }else if(kind==='release'){
  const notes=String(f.get('notes')||'');const raw=String(f.get('notes_json')||'');if(raw.length>500000)throw Error('Release notes are too large.');const rich=raw?normalizeRichContent(JSON.parse(raw)):null;
  if(id){({error}=await s.rpc('update_release_rich',{p_release:id,p_notes:notes,p_rich:rich}));}else{const product=String(f.get('product_id'));const version=String(f.get('version')||'').trim();const file=String(f.get('file_path')||'').trim();if(!version||!file)throw Error('Version and private storage file path are required.');({error}=await s.rpc('publish_release_rich',{p_product:product,p_version:version,p_notes:notes,p_file:file,p_rich:rich}));}
 }else if(kind==='addon'){
  const product=z.uuid().parse(String(f.get('product_id'))),title=String(f.get('title')||'').trim(),version=String(f.get('version')||'').trim(),price=Number(f.get('price')),file=String(f.get('file_path')||'').trim(),raw=String(f.get('description_json')||'');
  if(!title||title.length>160||!version||version.length>64||!f.get('price')||!Number.isFinite(price)||price<0||price>100000||raw.length>500000||!/^[-a-f0-9]{36}\/[a-zA-Z0-9._-]+\.zip$/i.test(file))throw Error('Enter valid add-on details and upload a ZIP.');
  const {data:files,error:fe}=await s.storage.from('product-downloads').list(file.split('/')[0],{search:file.split('/')[1]});if(fe||!files?.some(x=>x.name===file.split('/')[1]))throw Error('Upload the ZIP first.');
  const row={product_id:product,title,version,price_cents:Math.round(price*100),file_path:file,description:String(f.get('description')||''),description_json:raw?normalizeRichContent(JSON.parse(raw)):null,published:f.get('published')==='on',updated_at:new Date().toISOString()};
  if(id){const r=await s.from('software_addons').update(row).eq('id',z.uuid().parse(id)).eq('product_id',product).is('deleted_at',null).select('id').single();error=r.error;}else{({error}=await s.from('software_addons').insert(row));}
 }else if(kind==='review'){
  const reply=String(f.get('team_reply')||'').trim();if(reply.length>2000)throw Error('Reply must be under 2000 characters.');({error}=await s.from('reviews').update({visible:f.get('visible')==='on',team_reply:reply||null,replied_at:reply?new Date().toISOString():null}).eq('id',id).select('id').single());
 }else if(kind==='coupon'){const code=String(f.get('code')||'').trim().toUpperCase(),percent=Number(f.get('percent_off'));if(!/^[A-Z0-9_-]{3,40}$/.test(code)||!Number.isInteger(percent)||percent<1||percent>100)throw Error('Valid code and percentage required.');const row={code,percent_off:percent,whop_promo_id:String(f.get('whop_promo_id')||'').trim()||null,active:f.get('active')==='on'};({error}=id?await s.from('coupons').update(row).eq('id',id):await s.from('coupons').insert(row));
 }else return result('Unsupported action.');
 }catch(e){return result(e instanceof Error?e.message:'Invalid input.')}
 revalidatePath('/','layout');return error?result(error.message):{message:'Saved successfully.'};
}

const idList=z.array(z.uuid()).min(1).max(50);
export async function claimFreeProducts(ids:string[]):Promise<ActionResult & {orderId?:string|null}>{
 const user=await currentUser();if(!user)return result('Sign in first.');
 const valid=idList.safeParse(ids);if(!valid.success)return result('Invalid product selection.');
 const s=await db();const {data,error}=await s.rpc('claim_free_products',{p_products:[...new Set(valid.data)]});
 if(error)return result(error.message);
 revalidatePath('/','layout');return {message:'Products are available in My purchases.',orderId:data};
}
export async function quoteCart(ids:string[],code:string):Promise<ActionResult & {quote?:{subtotal_cents:number;discount_cents:number;total_cents:number;percent_off:number;code:string|null}}>{
 const user=await currentUser();if(!user)return result('Sign in to apply a coupon.');
 const valid=idList.safeParse(ids);if(!valid.success||typeof code!=='string'||code.length>40)return result('Invalid cart or coupon.');
 const s=await db();const {data,error}=await s.rpc('quote_cart',{p_products:[...new Set(valid.data)],p_code:code});
 return error?result(error.message):{quote:data};
}
export async function adminRemove(kind:string,id:string,secondary?:string):Promise<ActionResult>{
 const a=await requireAdmin();if(!a)return result('Administrator access required.');
 if(kind==='pages'){
  if(!slugSchema.safeParse(id).success)return result('Invalid page slug.');
  const {error}=await a.s.from('pages').delete().eq('slug',id);revalidatePath('/','layout');return error?result(error.message):{message:'Page deleted.'};
 }
 if(!z.uuid().safeParse(id).success)return result('Invalid record.');
 if(kind==='reviews'){
  const {error}=await a.s.from('reviews').delete().eq('id',id).select('id').single();
  if(error)return result('Unable to delete review. It may already have been removed.');
  revalidatePath('/','layout');return {message:'Review deleted.'};
 }
 let error;
 if(kind==='products')({error}=await a.s.from('products').update({published:false,featured:false}).eq('id',id));
 else if(kind==='releases')({error}=await a.s.rpc('delete_release',{p_release:id}));
 else if(kind==='categories')({error}=await a.s.from('categories').delete().eq('id',id));
 else if(kind==='coupons')({error}=await a.s.from('coupons').update({active:false}).eq('id',id));
 else if(kind==='addons'&&z.uuid().safeParse(secondary).success)({error}=await a.s.from('software_addons').update({deleted_at:new Date().toISOString(),published:false}).eq('id',id).eq('product_id',secondary).is('deleted_at',null).select('id').single());
 else return result('Unsupported action.');
 revalidatePath('/','layout');return error?result(error.message):{message:'Updated successfully.'};
}
