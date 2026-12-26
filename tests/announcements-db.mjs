import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const db=new PGlite();
const root=process.argv[2]||fileURLToPath(new URL('..',import.meta.url));
let checks=0;
function check(value,expected,label){assert.deepEqual(value,expected,label);checks++;console.log('PASS:',label);}
async function rejects(fn,re,label){await assert.rejects(fn,re);checks++;console.log('PASS:',label);}
try{
await db.exec(`
create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema storage;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,storage to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to authenticated;
grant select on storage.objects to anon;
create publication supabase_realtime;
`);
for(const file of readdirSync(root+'/supabase/migrations').filter(f=>/^0(?:[0-2][0-9]|3[0-3])_.*\.sql$/.test(f)).sort()){
 await db.exec(readFileSync(root+'/supabase/migrations/'+file,'utf8'));console.log('Migration passes:',file);
}
const owner='00000000-0000-4000-8000-000000000001',guestUser='00000000-0000-4000-8000-000000000002',other='00000000-0000-4000-8000-000000000003',admin='00000000-0000-4000-8000-000000000004',banned='00000000-0000-4000-8000-000000000005';
const p1='00000000-0000-4000-8000-000000000011',p2='00000000-0000-4000-8000-000000000012';
for(const [id,name] of [[owner,'ann_owner'],[guestUser,'ann_nonowner'],[other,'ann_other'],[admin,'ann_admin'],[banned,'ann_banned']]){
 await db.query('insert into auth.users values($1,now(),$2)',[id,{username:name}]);
}
await db.query("update public.profiles set role='admin' where id=$1",[admin]);
await db.query("update public.profiles set moderation_status='banned' where id=$1",[banned]);
for(const [id,slug] of [[p1,'ann-test-one'],[p2,'ann-test-two']]){
 await db.query("insert into public.products(id,category_id,slug,title,price_cents,published) select $1,c.id,$2,$2,1000,true from public.categories c where c.slug='websites'",[id,slug]);
}
await db.query('insert into public.purchases(user_id,product_id,active) values($1,$2,true),($3,$4,true),($5,$2,false)',[owner,p1,other,p2,guestUser]);
async function as(role,id=''){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);if(role)await db.exec('set role '+role);}
const visible=async(surface='website')=>(await db.query('select * from public.visible_announcements($1)',[surface])).rows;
const titles=async(surface='website')=>(await visible(surface)).map(x=>x.title);
const create=async(title,placement='website',audience='everyone',status='published',priority=0,target=null,dismissible=true,starts=null,ends=null)=>{
 return (await db.query('insert into public.announcements(title,message,placement,audience,status,priority,target_product_id,dismissible,starts_at,ends_at) values($1,$1,$2,$3,$4,$5,$6,$7,$8,$9) returning id,revision',[title,placement,audience,status,priority,target,dismissible,starts,ends])).rows[0];
};
const future=new Date(Date.now()+86400000).toISOString(),past=new Date(Date.now()-86400000).toISOString();
await as('authenticated',admin);
const main=await create('Everyone','both','everyone','published',40);
const strict=await create('Mandatory','both','everyone','published',50,null,false);
const onlyGuest=await create('Guests','website','guests','published',30);
await create('Dashboard only','dashboard','everyone','published',35);
await create('Registered','website','registered','published',20);
await create('Customer','both','customers','published',25);
const product=await create('Product owners','both','owners','published',60,p1);
await create('Draft','both','everyone','draft',100);
await create('Archived','both','everyone','archived',100);
await create('Future','both','everyone','published',100,null,true,future,null);
await create('Expired','both','everyone','published',100,null,true,null,past);
check((await db.query('select count(*)::int as n from public.announcements')).rows[0].n,11,'Admin can manage all statuses');
await rejects(()=>create('Invalid guest dashboard','both','guests'),/check constraint/,'Reject unreachable guest dashboard');
await rejects(()=>create('Missing target','website','owners'),/check constraint/,'Reject missing product target');
await rejects(()=>create('Invalid schedule','both','everyone','published',0,null,true,future,past),/check constraint/,'Reject backwards schedule');
await rejects(()=>db.query("update public.announcements set action_text='Click',action_url='javascript:alert(1)' where id=$1",[main.id]),/check constraint/,'Reject unsafe action scheme in database');
await rejects(()=>db.query("update public.announcements set action_text='Click',action_url='//foreign.example' where id=$1",[main.id]),/check constraint/,'Reject protocol-relative action URL');
await rejects(()=>db.query("update public.announcements set action_text='Click',action_url='https://a@foreign.example' where id=$1",[main.id]),/check constraint/,'Reject external URL credentials');
await rejects(()=>db.query("update public.announcements set message=repeat('x',241) where id=$1",[main.id]),/check constraint/,'Strip message bounded');
check(await titles(),['Mandatory','Everyone','Registered'],'Admin storefront RPC never shows draft or scheduled rows');
await as('anon');
check(await titles(),['Mandatory','Everyone','Guests'],'Guests see only published eligible website announcements by priority');
check(await titles('dashboard'),[],'Anonymous users cannot read dashboard announcements');
check(await titles('unexpected'),[],'Invalid placement returns no rows');
await rejects(()=>db.query('select * from public.announcements'),/permission denied/,'Anon cannot read raw announcement table');
await rejects(()=>db.query('select * from public.announcement_dismissals'),/permission denied/,'Anon cannot read dismissal table');
await rejects(()=>db.query("select public.dismiss_announcement($1,$2,'website')",[main.id,main.revision]),/permission denied/,'Anon cannot write account dismissals');
await as('authenticated',guestUser);
check(await titles(),['Mandatory','Everyone','Registered'],'Revoked purchases do not qualify customer or owner');
check(await titles('dashboard'),['Mandatory','Everyone','Dashboard only'],'Signed-in dashboard audience and placement');
check((await db.query('select count(*)::int as n from public.announcements')).rows[0].n,0,'Non-admin cannot read raw drafts or targets');
await rejects(()=>create('Forbidden'),/row-level security/,'Non-admin cannot create announcements');
check((await db.query("update public.announcements set title='Tampered' where id=$1 returning id",[main.id])).rows.length,0,'Non-admin cannot modify announcements');
await rejects(()=>db.query('select * from public.announcement_dismissals'),/permission denied/,'Non-admin cannot read other dismissal records');
check(await (async()=>(await db.query("select public.dismiss_announcement($1,$2,'website') as ok",[product.id,product.revision])).rows[0].ok)(),false,'Ineligible resource cannot be dismissed');
await as('authenticated',owner);
check(await titles(),['Product owners','Mandatory','Everyone','Customer','Registered'],'Active product owners receive targeted messages');
check(await titles('dashboard'),['Product owners','Mandatory','Everyone','Dashboard only','Customer'],'Dashboard targeting works');
const dismiss=async(a,surface)=>(await db.query('select public.dismiss_announcement($1,$2,$3) as ok',[a.id,a.revision,surface])).rows[0].ok;
check(await dismiss(strict,'website'),false,'Non-dismissible announcement cannot be hidden');
check(await dismiss(main,'website'),true,'Eligible account dismissal persisted');
check(await dismiss(main,'website'),true,'Dismissal is idempotent');
check((await titles()).includes('Everyone'),false,'Website placement respects dismissal');
check((await titles('dashboard')).includes('Everyone'),true,'Website dismissal leaves dashboard placement intact');
await as('authenticated',other);
check(await titles(),['Mandatory','Everyone','Customer','Registered'],'Other customer sees own eligible announcements, not another account dismissal');
await as('authenticated',banned);
check(await titles(),[],'Banned account cannot read announcements');
check(await titles('dashboard'),[],'Banned account cannot read dashboard announcements');
check(await dismiss(main,'website'),false,'Banned account cannot dismiss');
await as('authenticated',admin);
const changed=(await db.query("update public.announcements set message='Changed message' where id=$1 returning id,revision",[main.id])).rows[0];
check(changed.revision!==main.revision,true,'Content editing invalidates old dismissals');
check((await db.query("update public.announcements set title='Stale' where id=$1 and revision=$2 returning id",[main.id,main.revision])).rows.length,0,'Optimistic revision prevents stale admin edits');
check((await db.query("update public.announcements set message='Changed message' where id=$1 returning revision",[main.id])).rows[0].revision,changed.revision,'No-op edits retain the current revision');
await as('authenticated',owner);
check((await titles()).includes('Everyone'),true,'Edited content reappears after old dismissal');
await as('authenticated',admin);
await db.query("update public.announcements set status='archived' where id=$1",[main.id]);
await as('authenticated',owner);
check((await titles()).includes('Everyone'),false,'Archived content disappears');
await as(null);
await db.query('update public.purchases set active=false where user_id=$1 and product_id=$2',[owner,p1]);
await as('authenticated',owner);
check((await titles()).includes('Product owners'),false,'Refund/revocation removes owner targeting on next request');
check((await titles()).includes('Customer'),false,'Revoked final ownership removes customer targeting');
console.log(`PASS: ${checks} database assertions.`);
}finally{await db.close();}
