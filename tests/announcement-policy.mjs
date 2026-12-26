import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeAnnouncementUrl,announcementInput,announcementKey,selectAnnouncements,readDismissalKeys,displayStatus,stripAnnouncementTitle,announcementLabel} from '../lib/announcements.ts';
const valid={title:'Test',message:'Announcement',placement:'both',appearance:'brand',audience:'everyone',target_product_id:null,action_text:null,action_url:null,show_icon:true,dismissible:true,priority:0,status:'published',starts_at:null,ends_at:null};
const id='00000000-0000-4000-8000-000000000001',rev='00000000-0000-4000-8000-000000000002';
const row={...valid,id,revision:rev};
test('valid settings and paired internal or HTTPS CTA',()=>{
 assert.equal(announcementInput.safeParse(valid).success,true);
 assert.equal(announcementInput.safeParse({...valid,action_text:'Shop',action_url:'/products'}).success,true);
 assert.equal(announcementInput.safeParse({...valid,action_text:'Shop',action_url:'https://example.com/p'}).success,true);
});
test('reject unsafe navigation, credentials and malformed URLs',()=>{
 for(const u of ['javascript:alert(1)','//evil.example','/\\evil.example','https://user:pass@example.com','https://','https:///','http://example.com','/space path','https://example.com/\nfoo']){
  assert.equal(safeAnnouncementUrl(u),null,u);
 }
});
test('strip message length, guest placement, required owner target, CTA pair and priorities',()=>{
 for(const patch of [{message:'x'.repeat(241)},{audience:'guests'},{audience:'owners'},{target_product_id:id},{action_text:'Click'},{priority:101},{priority:1.1}]){
  assert.equal(announcementInput.safeParse({...valid,...patch}).success,false,JSON.stringify(patch));
 }
 assert.equal(announcementInput.safeParse({...valid,placement:'dashboard',message:'x'.repeat(1000)}).success,true);
});
test('validate window and status',()=>{
 const now=Date.now(),past=new Date(now-60000).toISOString(),future=new Date(now+60000).toISOString();
 assert.equal(announcementInput.safeParse({...valid,starts_at:future,ends_at:past}).success,false);
 assert.equal(displayStatus({...valid,starts_at:future},now),'scheduled');
 assert.equal(displayStatus({...valid,ends_at:past},now),'expired');
 assert.equal(displayStatus(valid,now),'active');
 assert.equal(displayStatus({...valid,status:'draft'},now),'draft');
 assert.equal(displayStatus({...valid,status:'archived'},now),'archived');
});
test('one strip, up to three dashboard banners; dismissal and expiry rules',()=>{
 const rows=[row,{...row,id:'other'},{...row,id:'third'},{...row,id:'fourth'}];
 assert.equal(selectAnnouncements(rows,'website',new Set()).length,1);
 assert.equal(selectAnnouncements(rows,'dashboard',new Set()).length,3);
 const keys=new Set([announcementKey(row,'website')]);
 assert.equal(selectAnnouncements(rows,'website',keys)[0].id,'other');
 assert.equal(selectAnnouncements(rows,'dashboard',keys)[0].id,id);
 assert.equal(selectAnnouncements([{...row,dismissible:false}],'website',keys).length,1);
 assert.equal(selectAnnouncements([{...row,ends_at:'2020-01-01T00:00:00Z'}],'website',new Set()).length,0);
});
test('guest cookie bounded and malformed entries ignored',()=>{
 const k=announcementKey(row,'website');
 assert.deepEqual(readDismissalKeys('invalid|'+k),[k]);
 assert.deepEqual(readDismissalKeys(Array(40).fill(k).join('|')).length,30);
});

test('website strips derive a valid internal title without a title field',()=>{
 const message='  Winter sale\n is live!  ';
 assert.equal(stripAnnouncementTitle(message),'Winter sale is live!');
 assert.equal(announcementLabel({...valid,placement:'website',title:'Old hidden title',message}),'Winter sale is live!');
 assert.equal(announcementLabel({...valid,placement:'dashboard',title:'Dashboard heading'}),'Dashboard heading');
 for(const text of ['a'.repeat(240),'a'.repeat(118)+'😀'+'b'.repeat(50),'😀'.repeat(120)]){
   const title=stripAnnouncementTitle(text);
   assert.ok(title.length<=120);
   assert.ok(title.endsWith('…'));
   assert.equal(announcementInput.safeParse({...valid,placement:'website',title,message:text}).success,true);
   if(title.length>1)assert.ok(!/[\uD800-\uDBFF]$/.test(title.slice(0,-1)));
 }
 assert.equal(announcementInput.safeParse({...valid,placement:'website',title:stripAnnouncementTitle(''),message:''}).success,false);
 assert.equal(announcementInput.safeParse({...valid,placement:'dashboard',title:''}).success,false);
});
