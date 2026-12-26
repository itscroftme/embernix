import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const require = createRequire(import.meta.url);
let cartIds = [];
let dialogAddon = null;
const nullComponent = () => null;
const noOp = () => {};
function loadTs(relative, mocks) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {compilerOptions:{
    module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX,
    target:ts.ScriptTarget.ES2022, esModuleInterop:true
  }});
  const mod = {exports:{}};
  const localRequire = key => {
    if (key.endsWith('.css')) return {};
    return Object.hasOwn(mocks,key) ? mocks[key] : require(key);
  };
  new Function('require','module','exports',outputText)(localRequire,mod,mod.exports);
  return mod.exports;
}
const {ProductDetail} = loadTs('../components/product-detail.tsx',{
  'react':{...React,useState(initial){return React.useState(initial===null&&dialogAddon?dialogAddon:initial);}},
  'next/link':({children,...props})=>React.createElement('a',props,children),
  'next/navigation':{useRouter:()=>({refresh:noOp})},
  '@/lib/navigation-links':{webLink:()=>null},
  '@/lib/types':{money:c=>'$'+(c/100).toFixed(2)},
  './user-avatar':{UserAvatar:nullComponent},
  './cart-context':{useCart:()=>({ids:cartIds,add:noOp})},
  './rich-render':{RichRender:nullComponent},
  '@/lib/actions':{submitReview:noOp},
  '@/components/site-toast':{toast:{error:noOp,success:noOp}}
});
const product = {id:'base',title:'Base',price_cents:1999,category:{slug:'tebex',name:'Tebex'},rating:0,review_count:0,purchase_count:0};
const addon = {id:'addon',title:'Addon',price_cents:499};
const releases = [{id:'newest',version:'2.0.0'},{id:'older',version:'1.0.0'}];
function render(overrides={}){
  return renderToStaticMarkup(React.createElement(ProductDetail,{
    product,releases,reviews:[],addons:[addon],owned:false,ownedAddonIds:[],...overrides
  }));
}
test('owned product links directly to the newest release only',()=>{
  const html = render({owned:true});
  assert.match(html,/href="\/api\/download\/newest"/);
  assert.match(html,/Download product/);
  assert.doesNotMatch(html,/href="\/api\/download\/older"|My purchases/);
});
test('owned add-on has a download link and no cart action',()=>{
  const html = render({owned:true,ownedAddonIds:['addon']});
  assert.match(html,/href="\/api\/addon-download\/addon"/);
  assert.match(html,/aria-label="Download Addon"/);
  assert.doesNotMatch(html,/aria-label="Add Addon to cart"/);
});
test('the add-on information dialog also links to download',()=>{
  dialogAddon='addon';
  try{
    const html=render({owned:true,ownedAddonIds:['addon']});
    assert.equal((html.match(/href="\/api\/addon-download\/addon"/g)||[]).length,2);
  }finally{dialogAddon=null;}
});
test('unowned items retain their cart actions and no download links',()=>{
  const html=render();
  assert.match(html,/Add to cart/);
  assert.match(html,/aria-label="Add Addon to cart"/);
  assert.doesNotMatch(html,/href="\/api\/(addon-download|download)\//);
});
test('an owned product without releases cannot be downloaded or repurchased',()=>{
  const html=render({owned:true,releases:[]});
  assert.match(html,/disabled=""/);
  assert.match(html,/No release available/);
  assert.doesNotMatch(html,/href="\/api\/download\//);
});
test('owned add-on with revoked base access cannot be downloaded or purchased again',()=>{
  const html=render({owned:false,ownedAddonIds:['addon']});
  assert.match(html,/base product access required/);
  assert.doesNotMatch(html,/href="\/api\/addon-download\/|aria-label="Add Addon to cart"/);
});
test('ownership lookup failure disables the add-on action',()=>{
  const html=render({owned:true,ownedAddonIds:null});
  assert.match(html,/Ownership unavailable. Refresh to retry./);
  assert.doesNotMatch(html,/href="\/api\/addon-download\/|aria-label="Add Addon to cart"/);
});
test('add-on already in cart retains its disabled in-cart state',()=>{
  cartIds=['addon'];
  try {
    const html=render({owned:true});
    assert.match(html,/aria-label="In cart"/);
    assert.doesNotMatch(html,/href="\/api\/addon-download\//);
  }finally{cartIds=[];}
});

async function pageProps(rpcResult) {
  const Marker=()=>null;
  const calls=[];
  const query = {
    select(){return this;},eq(){return this;},
    order(){return Promise.resolve({data:[],error:null});},
    maybeSingle(){return Promise.resolve({data:{id:'purchase'},error:null});}
  };
  const db={from(){return query;},rpc(name){calls.push(name);return Promise.resolve(rpcResult);}};
  const {default:Products}=loadTs('../app/(store)/products/[[...path]]/page.tsx',{
    '@/lib/software-addons':{publicAddons:async()=>[addon]},
    '@/lib/seo':{publicMetadata:noOp,siteOrigin:'https://example.test',breadcrumbs:noOp},
    '@/components/seo-jsonld':{SeoJsonLd:nullComponent},
    '@/components/recently-viewed':{RememberProduct:nullComponent},
    '@supabase/supabase-js':{createClient:noOp},
    '@/lib/catalog':{catalog:async()=>({categories:[],products:[]}),details:async()=>product,releases:async()=>releases},
    '@/components/catalog-view':{CatalogView:nullComponent},
    '@/components/product-detail':{ProductDetail:Marker},
    'next/navigation':{notFound(){throw Error('not found');}},
    '@/lib/supabase':{configured:()=>true,db:async()=>db,currentUser:async()=>({id:'user'})}
  });
  const el=await Products({params:Promise.resolve({path:['tebex','base']}),searchParams:Promise.resolve({})});
  function find(node){
    if(Array.isArray(node))return node.map(find).find(Boolean);
    if(!React.isValidElement(node))return undefined;
    return node.type===Marker?node.props:find(node.props.children);
  }
  assert.deepEqual(calls,['owned_software_addons']);
  const props=find(el);
  assert.ok(props);
  return props;
}
test('the server page passes actual purchased add-on IDs to the product component',async()=>{
  const props=await pageProps({data:['addon'],error:null});
  assert.deepEqual(props.ownedAddonIds,['addon']);
  assert.equal(props.owned,true);
});
test('the server page distinguishes ownership lookup failure from no purchased add-ons',async()=>{
  const props=await pageProps({data:null,error:{message:'Unavailable'}});
  assert.equal(props.ownedAddonIds,null);
});
