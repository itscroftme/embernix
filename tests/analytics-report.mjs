import assert from 'node:assert/strict';
import {parseAnalyticsReport} from '../lib/analytics-report.ts';

const period = {start:'2026-12-23',end:'2026-12-27',
  days:['2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27']};
const fixture = {
  start:period.start,end:period.end,
  totals:{events:564,visitors:14,page_views:459,product_viewers:7,
    checkout_browsers:0,converted_browsers:0,conversion_percent:null,paid_orders:0,revenue_cents:0},
  daily:period.days.map((day,i)=>({day,visitors:[2,2,5,11,8][i],
    page_views:[31,42,36,242,108][i],paid_orders:0,revenue_cents:0})),
  categories:[{path:'/products/tebex',views:27}],
  products:[{path:'/products/tebex/ather-tebex-website',views:43}],
};
assert.deepEqual(parseAnalyticsReport(fixture,period),fixture);
const cases = [
  null, [],
  {...fixture,start:'2026-12-22'},
  {...fixture,totals:{...fixture.totals,conversion_percent:0}},
  {...fixture,totals:{...fixture.totals,visitors:'14'}},
  {...fixture,totals:{...fixture.totals,page_views:-1}},
  {...fixture,totals:{...fixture.totals,converted_browsers:1}},
  {...fixture,daily:fixture.daily.slice(1)},
  {...fixture,daily:[...fixture.daily].reverse()},
  {...fixture,products:[{path:null,views:5}]},
  {...fixture,categories:null},
];
for(const value of cases) assert.equal(parseAnalyticsReport(value,period),null);
const converted = {...fixture,totals:{...fixture.totals,checkout_browsers:4,converted_browsers:1,conversion_percent:25}};
assert.deepEqual(parseAnalyticsReport(converted,period),converted);
console.log('Analytics report contract: 13 checks passed.');
