// One-time account-level inline checkout styling. No database or env writes.
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const accent='#7955C7', hover='#6743B4', ink='#211B30', fill='#F2F2F4';
export const style={
 shared:{
  buttons:{focus_enabled:true,width:'100%',primary:{border_radius:'10px',border_width:'0',font_size:'16px',height:'48px'},secondary:{border_radius:'10px',border_width:'1px',font_size:'14px',height:'44px'}},
  globals:{use_container_padding:true,font_family:'Arial, Helvetica Neue, HelveticaNeue, Helvetica, sans-serif'},
  inputs:{border_radius:'8px',border_width:'1px',box_shadow:false,font_size:'14px',height:'44px',checkbox:{border_radius:'5px'}},
  labels:{font_size:'14px',font_weight:'normal',position:'top-left',visible:true},
  links:{font_size:'13px'},notifications:{container:{border_radius:'8px'},text:{font_size:'13px'}}
 },
 modes:{light:{
  buttons:{
   payment_method:{border_color:accent},
   primary:{background_color:accent,background_color_hover:hover,border_color:accent,border_color_hover:hover,color:'#FFFFFF',color_hover:'#FFFFFF'},
   secondary:{background_color:fill,background_color_hover:'#EAE5F3',border_color:fill,border_color_hover:'#EAE5F3',color:accent,color_hover:hover}
  },
  globals:{focus_border_color_active:'#A78BFA',focus_box_shadow_color_active:'#E5DDF9'},
  inputs:{background_color:fill,border_color:fill,color:ink,text:{placeholder_color:'#787481'},checkbox:{background_color:'#FFFFFF'}},
  labels:{color:ink},links:{color:accent,color_hover:hover}
 }}
};

// Refuse an unexpected API schema instead of blindly overwriting style fields.
export function missingFields(actual,expected,path=''){
 return Object.entries(expected).flatMap(([key,want])=>{
  const name=path?path+'.'+key:key;
  if(!actual||typeof actual!=='object'||!Object.hasOwn(actual,key))return [name];
  return want&&typeof want==='object'?missingFields(actual[key],want,name):[];
 });
}
export function differences(actual,expected,path=''){
 return Object.entries(expected).flatMap(([key,want])=>{
  const name=path?path+'.'+key:key;
  if(!actual||typeof actual!=='object')return [name];
  const value=actual[key];
  if(want&&typeof want==='object')return differences(value,want,name);
  const same=typeof want==='string'&&want.startsWith('#')&&typeof value==='string'?value.toUpperCase()===want.toUpperCase():value===want;
  return same?[]:[name];
 });
}
export async function run(args=process.argv.slice(2), env=process.env, requestFetch=fetch, log=console.log){
 if(args.includes('--help')){
  log('Usage: node --env-file=.env.local scripts/paddle-checkout-style.mjs [--apply] [--live]');
  log('Default: read-only Sandbox preview. --apply saves; --live selects Live.');
  return;
 }
 if(args.some(x=>!['--apply','--live'].includes(x)))throw Error('Unknown option. Use --help.');
 const live=args.includes('--live'), apply=args.includes('--apply'), mode=live?'live':'sandbox';
 const keyName=live?'PADDLE_LIVE_API_KEY':'PADDLE_SANDBOX_API_KEY';
 const key=env[keyName]?.trim();
 if(!key)throw Error(keyName+' is missing. No request made.');
 const url=live?'https://api.paddle.com/checkout-styles':'https://sandbox-api.paddle.com/checkout-styles';
 const request=async(method,body)=>{
  const res=await requestFetch(url,{method,headers:{Authorization:'Bearer '+key,'Paddle-Version':'1',Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error('Paddle '+method+' failed (HTTP '+res.status+'). '+(res.status===401||res.status===403?'Check the environment API key and checkout_settings.read / checkout_settings.write permissions.':'Check Paddle API availability and supported checkout style settings.'));
  const result=await res.json();
  if(!result?.data||typeof result.data!=='object')throw Error('Unexpected Paddle response.');
  return result.data;
 };
 log('Paddle '+mode+' · '+(apply?'apply':'read-only preview'));
 const previous=await request('GET');
 const missing=missingFields(previous,style);
 if(missing.length)throw Error('Unexpected checkout style schema: '+missing.join(', ')+'. No style update made.');
 const changed=differences(previous,style);
 if(!changed.length){log('Embernix style already configured. No update needed.');return;}
 log(changed.length+' style fields differ.');
 if(!apply){log('Preview only. Add --apply to save the Embernix style.');return;}
 // Save the entire pre-change settings locally in a private temporary directory.
 const dir=await mkdtemp(join(tmpdir(),'embernix-paddle-'+mode+'-'));
 const backup=join(dir,'checkout-style-before.json');
 await writeFile(backup,JSON.stringify(previous,null,2)+'\n',{mode:0o600,flag:'wx'});
 log('Previous settings backup: '+backup);
 await request('PATCH',style);
 const remaining=differences(await request('GET'),style);
 if(remaining.length)throw Error('Update sent, but verification differs for: '+remaining.join(', ')+'. Inspect before retrying.');
 log('Embernix checkout style saved and verified in '+mode+'. Open a fresh checkout.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 run().catch(error=>{console.error(error.message);process.exitCode=1;});
}
