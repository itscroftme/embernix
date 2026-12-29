import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import postcss from 'postcss';

const require = createRequire(import.meta.url);
const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const noOp = () => {};
const Link = ({children, ...props}) => React.createElement('a', props, children);

function loadTs(path, mocks = {}) {
  const {outputText, diagnostics} = ts.transpileModule(source(path), {
    compilerOptions:{module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX,
      target:ts.ScriptTarget.ES2022, esModuleInterop:true},
    reportDiagnostics:true,
  });
  assert.deepEqual(diagnostics, []);
  const mod = {exports:{}};
  new Function('require','module','exports',outputText)(
    key => key.endsWith('.css') ? {} : Object.hasOwn(mocks,key) ? mocks[key] : require(key),
    mod, mod.exports,
  );
  return mod.exports;
}

const {ProductMegaMenu} = loadTs('../components/product-mega-menu.tsx', {
  'next/link':Link, '@/lib/cookie-consent':{OPEN_CONSENT_EVENT:'open-consent'},
});

const mobileHeader = loadTs('../components/mobile-header-menu.tsx', {
  'next/link':Link, '@/lib/cookie-consent':{OPEN_CONSENT_EVENT:'open-consent'},
});
const categories = [
  {id:'1',slug:'pterodactyl',name:'Pterodactyl themes',description:'Old description',position:1},
  {id:'2',slug:'paymenter',name:'Paymenter themes',description:'Old description',position:2},
  {id:'3',slug:'tebex',name:'Tebex themes',description:'Old description',position:3},
  {id:'4',slug:'websites',name:'Standalone websites',description:'Old description',position:4},
  {id:'5',slug:'addons',name:'Add-ons',description:'Software add-ons',position:5},
];
const renderMenu = (items = categories) => renderToStaticMarkup(
  React.createElement(ProductMegaMenu,{categories:items,onClose:noOp}),
);
test('PD14-E renders four primary platforms and one catalog action in the agreed order', () => {
  const html=renderMenu();
  const order = ['tebex','pterodactyl','paymenter','websites'].map(s=>html.indexOf('href="/products/'+s+'"'));
  assert.ok(order.every((v,i)=>v>=0 && (i===0||v>order[i-1])));
  assert.equal((html.match(/class="pd14e-category"/g)||[]).length,4);
  assert.equal((html.match(/href="\/products"/g)||[]).length,1);
  assert.match(html,/Find your next design\./);
  assert.match(html,/Explore our websites and themes\./);
  assert.doesNotMatch(html,/Software add-ons|Old description|href="\/products\/addons"/i);
  assert.equal(categories[0].slug,'pterodactyl','must not mutate passed categories');
});

test('dynamic category renames, additional categories and missing records are handled', () => {
  const changed = [
    {...categories[0],name:'My panel designs'},
    {id:'8',slug:'new-templates',name:'New templates',description:'',position:9},
  ];
  const html=renderMenu(changed);
  assert.match(html,/My panel designs/);
  assert.match(html,/href="\/products\/new-templates"/);
  assert.match(html,/New templates/);
  assert.doesNotMatch(html,/href="\/products\/tebex"/);
  assert.equal((html.match(/class="pd14e-category"/g)||[]).length,2);
});

test('empty or add-on-only categories still provide the catalog and mobile links', () => {
  for (const items of [[], [categories[4]]]) {
    const html=renderMenu(items);
    assert.match(html,/pd14e-directory-empty/);
    assert.doesNotMatch(html,/class="pd14e-category"/);
    assert.match(html,/href="\/products"/);
    for(const href of ['/','/blog','/kb','/terms','/privacy','/refunds']) {
      assert.ok(html.includes('href="'+href+'"'),href);
    }
    assert.match(html,/Cookie preferences/);
  }
});

test('all directory and utility links invoke the close callback', () => {
  let closed=0;
  const tree=ProductMegaMenu({categories,onClose:()=>closed++});
  const links=[];
  function walk(node) {
    if(!node || typeof node!=='object')return;
    if(Array.isArray(node)){node.forEach(walk);return;}
    if(node.type===Link)links.push(node);
    walk(node.props?.children);
  }
  walk(tree);
  assert.equal(links.length,11);
  links.forEach(link=>link.props.onClick());
  assert.equal(closed,links.length);
});

test('header renders the dropdown after its trigger only when open, never in the admin header', () => {
  let open=null;
  const {HeaderActions}=loadTs('../components/header-actions.tsx',{
    react:{
      ...React,
      useState:()=>[open,noOp],
      useRef:v=>({current:v}),
      useEffect:noOp,
    },
    'next/link':Link,
    'next/navigation':{useRouter:()=>({refresh:noOp}),usePathname:()=>'/products'},
    '@supabase/ssr':{createBrowserClient:noOp},
    '@/lib/actions':{markNotice:noOp,signOut:noOp},
    '@/components/site-toast':{toast:{error:noOp}},
    '@/lib/cookie-consent':{OPEN_CONSENT_EVENT:'open-consent'},
    './ui/button':{UIButton:props=>React.createElement('button',props)},
    './ui/dropdown':{UIDropdown:props=>React.createElement('div',props)},
    './brand':{Brand:()=>React.createElement('span',null,'EMBERNIX')},
    './cart-context':{useCart:()=>({ids:[]})},
    './user-avatar':{UserAvatar:()=>null},
    './product-mega-menu':{ProductMegaMenu},
    './mobile-header-menu':mobileHeader,
  });
  const render = (adminOnly=false) => renderToStaticMarkup(React.createElement(HeaderActions,{
    username:'',email:'',admin:false,notices:[],unread:0,categories,adminOnly,
  }));
  assert.doesNotMatch(render(),/id="products-menu"|pd14e-open/);
  open='products';
  const visible=render();
  assert.match(visible,/aria-expanded="true" aria-controls="products-menu"/);
  assert.ok(visible.indexOf('aria-controls="products-menu"')<visible.indexOf('id="products-menu"'));
  assert.ok(visible.indexOf('id="products-menu"')<visible.indexOf('href="/support"'));
  assert.match(visible,/class="header-top pd14e-open"/);
  assert.doesNotMatch(render(true),/id="products-menu"|pd14e-open/);
});

test('stylesheet parses and includes full-width positioning, mobile layout and reduced motion', () => {
  const css=source('../components/product-mega-menu.css');
  const ast=postcss.parse(css);
  const menu=ast.nodes.find(n=>n.type==='rule'&&n.selector.endsWith('.pd14e-menu'));
  assert.ok(menu);
  const props=Object.fromEntries(menu.nodes.filter(n=>n.type==='decl').map(n=>[n.prop,n.value]));
  assert.equal(props.position,'absolute');
  assert.equal(props['inset-inline'],'0');
  assert.equal(props.top,'100%');
  assert.equal(props.background,'#fcfcfd');
  assert.match(css,/max-width:480px/);
  assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.doesNotMatch(css,/width\s*:\s*100vw/);
});

test('mobile navigation retains catalog, legal, support and account-specific links', () => {
  const render = userId => renderToStaticMarkup(React.createElement(mobileHeader.MobileHeaderMenu,{
    categories,pathname:'/products/tebex',userId,unread:103,onClose:noOp,
  }));
  const signedIn=render('user');
  assert.match(signedIn,/id="mobile-header-menu"/);
  for(const href of ['/', '/products','/products/addons','/products/tebex','/blog','/kb','/terms','/privacy','/refunds','/support','/account/notifications']) {
    assert.ok(signedIn.includes('href="'+href+'"'),href);
  }
  assert.match(signedIn,/99\+/);
  assert.match(signedIn,/Cookie preferences/);
  assert.match(signedIn,/Discord community/);
  assert.match(signedIn,/aria-current="page">Tebex themes/);
  assert.doesNotMatch(render(undefined),/href="\/account\/notifications"/);
  assert.equal(categories[0].slug,'pterodactyl');
});
