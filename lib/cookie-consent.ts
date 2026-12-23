export const CONSENT_VERSION=2;
export const CONSENT_KEY='embernix-cookie-consent';
export const CONSENT_EVENT='embernix:consent-change';
export const OPEN_CONSENT_EVENT='embernix:consent-open';
export type Consent={version:number;timestamp:string;functional:boolean;analytics:boolean;marketing:boolean};
export const OPTIONAL_KEYS=['embernix-recent','embernix-catalog','embernix-visitor','embernix-checkout-events'];
export function readConsent():Consent|null{try{const c=JSON.parse(localStorage.getItem(CONSENT_KEY)||'null');const age=Date.now()-Date.parse(c?.timestamp);return c?.version===CONSENT_VERSION&&typeof c.functional==='boolean'&&typeof c.analytics==='boolean'&&age>=0&&age<180*86400000?c:null}catch{return null}}
export function saveConsent(allow:boolean){const c:Consent={version:CONSENT_VERSION,timestamp:new Date().toISOString(),functional:allow,analytics:allow,marketing:false};localStorage.setItem(CONSENT_KEY,JSON.stringify(c));if(!allow)OPTIONAL_KEYS.forEach(k=>localStorage.removeItem(k));window.dispatchEvent(new Event(CONSENT_EVENT));return c}
