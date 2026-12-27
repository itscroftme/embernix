import 'server-only';
export const MAX_TICKET_ATTACHMENT=2*1024*1024;
export function inspectImage(bytes:Uint8Array,name:string){
 if(!bytes.length||bytes.length>MAX_TICKET_ATTACHMENT)throw Error('Screenshot must be no larger than 2 MB.');
 const b=Buffer.from(bytes),kind=b.length>=24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?['png','image/png']:b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255?['jpg','image/jpeg']:b.length>=16&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?['webp','image/webp']:null;
 if(!kind)throw Error('Choose a PNG, JPEG or WebP screenshot.');
 const [ext,mime]=kind,base=name.replace(/\.[^.]*$/,'').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,80)||'screenshot';
 return {ext,mime,filename:base+'.'+ext};
}
