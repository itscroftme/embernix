export function UserAvatar({className='',size=40}:{className?:string;size?:number}) {
 return <svg className={`${className} embernix-avatar`} width={size} height={size} viewBox="0 0 110 110" aria-hidden="true" focusable="false">
 <circle cx="55" cy="55" r="48" fill="#A78BFA"/>
 <path d="M11 72 Q55 100 99 72 A48 48 0 0 1 11 72Z" fill="#9272DF"/>
 <path d="M20 32 Q38 10 62 15" fill="none" stroke="#C9B7FF" strokeWidth="5" strokeLinecap="round"/>
 <rect x="33" y="34" width="14" height="30" rx="7" fill="#292632"/><rect x="63" y="34" width="14" height="30" rx="7" fill="#292632"/>
 <circle cx="38" cy="41" r="2.5" fill="#FFFFFF"/><circle cx="68" cy="41" r="2.5" fill="#FFFFFF"/>
 </svg>;
}
