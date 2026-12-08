// owner-model.js 의 월별 표 — v0.2.6 '확인하지 못한 달' 가드 검증.
// 실행: node test/owner-model-v026.mjs
import { readFileSync } from 'node:fs';
// 사이트는 브라우저용 ESM(owner-model.js)을 쓴다. Node 는 .js 를 CommonJS 로 보므로 소스를 그대로 모듈로 읽는다.
const source = readFileSync(new URL('../owner-model.js', import.meta.url), 'utf8');
const { monthRows } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const cell = (rows, provider, month) => rows.find(r => r.provider === provider).months[Number(month) - 1];

const YEAR = 2026;
const base = {
  statuses: [{ provider: 'nexon', slot: 'a', status: 'ok' }],
  months: [{ provider: 'nexon', slot: 'a', month: '2026-03', net: 230800, count: 1 }],
  coverage: [
    { provider: 'nexon', slot: 'a', month: '2026-01' },
    { provider: 'nexon', slot: 'a', month: '2026-02' },
    { provider: 'nexon', slot: 'a', month: '2026-03' },
    { provider: 'nexon', slot: 'a', month: '2026-11' },
  ],
};

/* 1. 확장 결과가 없을 때(기존 동작): 확인된 달은 0원 */
{
  const rows = monthRows(base, YEAR);
  check('1. 확인된 빈 달은 0원', cell(rows, 'nexon', 1).net === 0 && cell(rows, 'nexon', 1).state === 'confirmed_empty', JSON.stringify(cell(rows, 'nexon', 1)));
  check('1. 결제가 있는 달은 금액', cell(rows, 'nexon', 3).net === 230800, JSON.stringify(cell(rows, 'nexon', 3)));
  check('1. 확인 안 된 달은 미확인', cell(rows, 'nexon', 5).net === null, JSON.stringify(cell(rows, 'nexon', 5)));
}

/* 2. 이번 조회에서 '적용되지 않았다'고 알린 달은 예전 확인 기록이 있어도 미확인 */
{
  const results0612 = [{ id: 'nexon', payment: { status: 'ok', months: ['2026-03'], unverifiedMonths: ['2026-01', '2026-02', '2026-11'] } }];
  const rows = monthRows(base, YEAR, results0612);
  check('2. 적용 안 된 1월은 0원 대신 미확인', cell(rows, 'nexon', 1).net === null && cell(rows, 'nexon', 1).state === 'unknown', JSON.stringify(cell(rows, 'nexon', 1)));
  check('2. 적용 안 된 11월도 미확인', cell(rows, 'nexon', 11).net === null, JSON.stringify(cell(rows, 'nexon', 11)));
  check('2. 이번에 확인한 결제는 그대로', cell(rows, 'nexon', 3).net === 230800, JSON.stringify(cell(rows, 'nexon', 3)));
}

/* 3. 다른 게임사의 결과는 이 게임사 표를 건드리지 않는다 */
{
  const rows = monthRows(base, YEAR, [{ id: 'riot', payment: { unverifiedMonths: ['2026-01'] } }]);
  check('3. 다른 게임사 결과는 무시', cell(rows, 'nexon', 1).net === 0, JSON.stringify(cell(rows, 'nexon', 1)));
}

/* 4. 슬롯이 둘인 매장: 두 줄 모두 그린다 */
{
  const data = { ...base, statuses: [{ provider: 'nexon', slot: 'a' }, { provider: 'nexon', slot: 'b' }] };
  const rows = monthRows(data, YEAR, []);
  check('4. 장부 2개를 각각 그린다', rows.filter(r => r.provider === 'nexon').length === 2, JSON.stringify(rows.filter(r => r.provider === 'nexon').map(r => r.name)));
}

let fail = 0;
for (const r of results) {
  if (!r.ok) fail++;
  console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.detail ? '  [' + r.detail + ']' : ''));
}
console.log(`\n${results.length - fail}/${results.length} 통과`);
process.exit(fail ? 1 : 0);
