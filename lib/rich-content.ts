import {webLink} from './navigation-links';
export type RichNode={type:string;attrs?:Record<string,unknown>;content?:RichNode[];text?:string;marks?:{type:string;attrs?:Record<string,unknown>}[]};
const nodeTypes=new Set(['doc','paragraph','heading','text','bulletList','orderedList','listItem','blockquote','codeBlock','hardBreak','horizontalRule','image']);
const marks=new Set(['bold','italic','strike','underline','code','link']);
export function safeContentUrl(value:unknown,image=false):string|null{
 if(typeof value!=='string'||value.length>2048)return null;
 if(value.startsWith('/')&&!value.startsWith('//')&&!value.includes('\\')&&!/[\u0000-\u001f]/.test(value))return value;
 try{const u=new URL(value);return u.protocol==='https:'||u.protocol==='http:'?u.href:(!image&&u.protocol==='mailto:'?u.href:null)}catch{return null}
}
export function normalizeRichContent(input:unknown):RichNode{
 let count=0;
 function walk(value:unknown,depth:number):RichNode{
  if(depth>20||++count>3000||!value||typeof value!=='object')throw Error('Invalid or oversized content.');
  const n=value as RichNode;if(!nodeTypes.has(n.type))throw Error('Unsupported content block.');
  const out:RichNode={type:n.type};
  if(n.type==='text'){if(typeof n.text!=='string'||n.text.length>20000)throw Error('Invalid text.');out.text=n.text;}
  if(n.type==='heading'){out.attrs={level:[1,2,3,4,5,6].includes(Number(n.attrs?.level))?Number(n.attrs?.level):2};}
  if(n.type==='orderedList'){out.attrs={start:Math.max(1,Math.min(9999,Math.floor(Number(n.attrs?.start)||1)))};}
  if(n.type==='image'){const src=safeContentUrl(n.attrs?.src,true);if(!src)throw Error('Invalid image URL.');out.attrs={src,alt:String(n.attrs?.alt||'').slice(0,300),title:String(n.attrs?.title||'').slice(0,300)};const href=webLink(n.attrs?.href);if(href){out.attrs.href=href;out.attrs.external=n.attrs?.external!==false;}}
  if(n.marks){if(!Array.isArray(n.marks)||n.marks.length>10)throw Error('Invalid formatting.');out.marks=n.marks.map(m=>{if(!marks.has(m.type))throw Error('Unsupported formatting.');if(m.type==='link'){const href=safeContentUrl(m.attrs?.href);if(!href)throw Error('Invalid link URL.');return {type:'link',attrs:{href}};}return {type:m.type};});}
  if(n.content){if(!Array.isArray(n.content))throw Error('Invalid content.');out.content=n.content.map(c=>walk(c,depth+1));}
  return out;
 }
 const root=walk(input,0);if(root.type!=='doc')throw Error('Invalid document.');return root;
}
export function legacyToRich(text:string):RichNode{
 return {type:'doc',content:text.split('\n').filter(Boolean).map(line=>{
  if(line.startsWith('## '))return {type:'heading',attrs:{level:2},content:[{type:'text',text:line.slice(3)}]};
  if(line.startsWith('![image](')&&line.endsWith(')')){const src=safeContentUrl(line.slice(9,-1),true);if(src)return {type:'image',attrs:{src,alt:'Product showcase'}};}
  return {type:'paragraph',content:[{type:'text',text:line}]};
 })};
}
