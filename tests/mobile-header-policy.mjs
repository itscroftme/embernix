import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const header = source('../components/header-actions.tsx');
const menu = source('../components/mobile-header-menu.tsx');
const css = source('../app/globals.css').split('/* MH01 / HM02')[1];

test('desktop and admin keep existing actions; mobile is storefront only', () => {
 assert.match(header,/!adminOnly&&<UIButton type="button" className="mobile-header-toggle"/);
 assert.match(header,/!adminOnly&&open==='mobile'&&<MobileHeaderMenu/);
 assert.match(header,/open==='products'&&<ProductMegaMenu/);
 assert.match(header,/className="icon-link header-cart"/);
 assert.match(header,/className="header-support"/);
 assert.match(header,/className="account-link"/);
 assert.match(header,/className="button secondary header-sign-in"/);
 assert.match(css,/\.mobile-header-toggle,\.mobile-header-menu \{ display:none; \}/);
});

test('breakpoint and menu state are coordinated with keyboard and navigation', () => {
 assert.match(header,/matchMedia\('\(max-width: 1080px\)'\)/);
 assert.match(css,/@media\(max-width:1080px\)/);
 assert.match(header,/setOpen\(null\)\},\[pathname\]/);
 assert.match(header,/e\.key==='Escape'/);
 assert.match(header,/triggers\.current\[open\]\?\.focus\(\)/);
 assert.match(header,/pointerdown/);
 assert.match(header,/aria-expanded=\{open==='mobile'\}/);
 assert.match(menu,/setSection\(old=>old===group\.id\?null:group\.id\)/);
 assert.match(menu,/hidden=\{section!==group\.id\}/);
});

test('compact responsive layout with full-width support and scrollable menu', () => {
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) auto/);
 assert.match(css,/> :is\(\.discord-link,\.notification-wrap,\.header-support\) \{ display:none/);
 assert.match(css,/min-width:44px; min-height:44px/);
 assert.match(css,/\.mobile-header-menu \.mobile-nav-support[\s\S]*?width:100%; min-height:44px/);
 assert.match(css,/overflow-y:auto; overflow-x:hidden/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(menu,/bottom-header\.getBoundingClientRect\(\)\.bottom/);
 assert.match(menu,/observer\.disconnect\(\)/);
});

test('existing destinations and conditional account controls are preserved', () => {
 assert.match(menu,/categories\.slice\(\)\.sort/);
 assert.match(menu,/encodeURIComponent\(category\.slug\)/);
 assert.match(menu,/href:'\/products'/);
 assert.match(menu,/href:'\/blog'/);
 assert.match(menu,/href:'\/kb'/);
 assert.match(menu,/href:'\/terms'/);
 assert.match(menu,/href:'\/privacy'/);
 assert.match(menu,/href:'\/refunds'/);
 assert.match(menu,/OPEN_CONSENT_EVENT/);
 assert.match(menu,/userId&&<Link href="\/account\/notifications"/);
 assert.match(menu,/unread>99\?'99\+'/);
 assert.match(menu,/https:\/\/discord\.com\/invite\/pxFuksFQdX/);
 assert.match(menu,/href="\/support"[\s\S]*?<LifeBuoy/);
});
