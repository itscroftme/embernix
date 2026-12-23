export type NavigationLink={title:string;url:string;external:boolean};
export function webLink(value:unknown):string|null{
 if(typeof value!=='string'||value.length>2048||/[\u0000-\u0020]/.test(value))return null;
 try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}
}
export function normalizeNavigationLinks(value:unknown):NavigationLink[]{
 if(!Array.isArray(value)||value.length>12)throw Error('Add up to 12 navigation links.');
 return value.map(item=>{const title=typeof item?.title==='string'?item.title.trim():'';const url=webLink(item?.url);if(!title||title.length>60||!url)throw Error('Each navigation link needs a title (up to 60 characters) and a valid HTTP/HTTPS URL.');return {title,url,external:item.external!==false};});
}
