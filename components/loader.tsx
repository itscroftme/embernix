export function Loader({size='sm',label='Loading'}:{size?:'sm'|'md'|'lg';label?:string}){
 return <span className={`embernix-loader embernix-loader-${size}`} role="status" aria-label={label}><i aria-hidden="true"/><i aria-hidden="true"/><i aria-hidden="true"/></span>
}
