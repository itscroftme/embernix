import {normalizeRichContent,type RichNode} from './rich-content';
export const prefix='EMBRICH1:';
export function ticketRich(body:string):RichNode|null{if(!body.startsWith(prefix))return null;try{const doc=normalizeRichContent(JSON.parse(body.slice(prefix.length)));function check(n:RichNode){if(n.type==='image')throw Error('Images not supported');n.content?.forEach(check)}check(doc);return doc}catch{return null}}
export function validTicketBody(body:string){if(!body.startsWith(prefix))return true;const doc=ticketRich(body);if(!doc)return false;function has(n:RichNode):boolean{return !!n.text?.trim()||!!n.content?.some(has)}return has(doc)}
