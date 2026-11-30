/* 서류 3종 현황 표시 E2E — node test/doc-status.e2e.mjs
   입금정보·서류 보기 버튼 옆에 계약서·신분증·통장 업로드 현황(드라이브 기준)이 뜬다. 빠진 것만 '없음'. 계약서 없는 제품은 계약서 칸 없음 */
/* (아래 줄은 no-contract 시절 설명) 
   휘핑크림 차렵이불(제품만 제공·원고료 없음)은 진행 단계·영상검수에서 계약서 단계가 빠진다(2026-10-14) */
import fs from 'fs';
import http from 'http';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';

const REPO = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\//, ''));
const TMP = path.join(os.tmpdir(), 'pa-doc-status-e2e');

const S1 = (id, name, u, x = {}) => ({ id, date: '26.09.01', name, link: `https://www.instagram.com/${u}/`, username: u, followers: '1000', pa: '', persona: '', feedMemo: '', hypothesis: '', reviewStatus: '검수대기', rejectReason: '', promotedToStep2: false, memo: '', ...x });
const S2 = (id, name, u, x = {}) => ({ id, step1Id: '', date: '26.09.01', name, link: `https://www.instagram.com/${u}/`, username: u, followers: '1000', pa: '', contactStatus: '컨택 완료', dmSent: 'Y', dealDone: 'N', finalDone: 'N', rate: '', shipDate: '', expectedPost: '', shippingDone: '미완료', contractDone: '미완료', contractUrl: '', memo: '', ...x });
const EMPTY = { nameHandleMig: 'test', memoReqMig: 'test', pendRejMig2: 'test', step1Rows: [], claudeStep1Rows: [], claudeStep2Rows: [], step2Rows: [], shippingRows: [], reviewRows: [], privacyRows: [] };
let savedData;
const DOCMAP = { hatke: { 'r:홍길동': { c: 1, i: 1 }, 'c:비채널': { c: 1, i: 1, b: 1 }, 'c:씨채널': { i: 1, b: 1 } } };
let rev = 1;
const PORT = 8964, FPORT = 8965;

// PA(목 백엔드)
const server = http.createServer((req, res) => {
  if (req.method === 'GET') {
    let html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
    html = html.replace('<div id="root"></div>',
      `<div id="root"></div><script>window.PA_API='http://127.0.0.1:${PORT}/api';
       localStorage.setItem('pa_finder_url','http://127.0.0.1:${FPORT}');
       localStorage.setItem('pa_mgr_auth', JSON.stringify({token:'T',username:'테스터',role:'manager',brand:'all'}));</script>`);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); return;
  }
  let body = ''; req.setEncoding('utf8'); req.on('data', (c) => body += c);
  req.on('end', () => {
    const b = JSON.parse(body || '{}');
    const send = (o) => { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(o)); };
    if (b.action === 'users' || b.action === 'logs') return send({ ok: true, users: [], logs: [] });
    if (b.action === 'docStatus') return send({ ok: true, map: DOCMAP });
    if (b.action === 'get') return send({ ok: true, data: savedData, rev });
    if (b.action === 'rev') return send({ ok: true, rev });
    if (b.action === 'save') { savedData = b.data; rev++; return send({ ok: true, rev }); }
    return send({ ok: true });
  });
});
// 가짜 리스트업 창 — PA가 넘겨준 주소를 기억하고, 'go' 를 받으면 리스트업 창처럼 pa-add 를 보낸다
const finder = http.createServer((req, res) => {
  const h = { 'Access-Control-Allow-Origin': '*' };
  if (req.url.startsWith('/api/ping')) { res.writeHead(200, { ...h, 'Content-Type': 'application/json' }); res.end(JSON.stringify({ app: 'listup-window' })); return; }
  res.writeHead(200, { ...h, 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><script>
    window.__got=[];
    addEventListener('message',e=>{ if(e.data&&e.data.type==='go') parent.postMessage({type:'pa-add',to:e.data.to,rows:e.data.rows,product:e.data.product},'*');
      if(e.data&&e.data.type==='pa-added') window.__got.push(e.data); });
    parent.postMessage({type:'finder-ready'},'*');
  </script>`);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
await new Promise((r) => finder.listen(FPORT, '127.0.0.1', r));

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const UD = path.join(TMP, 'chrome-prof'); fs.rmSync(UD, { recursive: true, force: true });
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=9362', '--user-data-dir=' + UD, 'about:blank'], { stdio: 'ignore' });
async function wsUrl() {
  for (let i = 0; i < 60; i++) { try { return (await (await fetch('http://127.0.0.1:9362/json/version')).json()).webSocketDebuggerUrl; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  throw new Error('크롬 기동 실패');
}
const ws = new WebSocket(await wsUrl());
await new Promise((r) => ws.addEventListener('open', r));
let msgId = 0; const waiters = new Map();
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data);
  if (m.id && waiters.has(m.id)) { const w = waiters.get(m.id); waiters.delete(m.id); m.error ? w.rej(new Error(JSON.stringify(m.error))) : w.res(m.result); } });
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const id = ++msgId; waiters.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p = {}) => send(m, p, sessionId);
await S('Page.enable'); await S('Runtime.enable');
const evalJs = async (expr) => {
  const r = await S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('JS 오류: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails));
  return r.result.value;
};
async function waitFor(expr, label, ms = 25000) {
  const t0 = Date.now();
  for (;;) { if (await evalJs(`(()=>{try{return !!(${expr})}catch(e){return false}})()`)) return;
    if (Date.now() - t0 > ms) throw new Error('시간초과: ' + label);
    await new Promise((r) => setTimeout(r, 250)); }
}
let fail = 0;
const chk = (c, m, extra) => { console.log((c ? '  PASS ' : '  FAIL ') + m + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); if (!c) fail++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const J = JSON.stringify;
const H = () => savedData.brands.find((b) => b.id === 'hatke');
const click = (sel, txt) => evalJs(`(()=>{const b=[...document.querySelectorAll(${J(sel)})].find(x=>x.textContent.includes(${J(txt)}));if(!b)throw new Error('없음: '+${J(sel + ' / ' + txt)});b.click();return 1})()`);
const iframeSrc = () => evalJs(`(document.querySelector('iframe[title="리스트업"]')||{}).src||''`);
const go = (to, rows, product) => evalJs(`(()=>{document.querySelector('iframe[title="리스트업"]').contentWindow.postMessage({type:'go',to:${J(to)},rows:${J(rows)},product:${J(product)}},'*');return 1})()`);


const st5 = { dealDone: 'Y', contactStatus: '진행중', shippingDone: '✅ 완료', shipDate: '26.10.10', contractDone: '✅ 완료', finalDone: 'Y' };
savedData = { paList: ['박민선'], brands: [
  { ...EMPTY, id: 'hatke', name: '해트케', products: ['해트케 압력이불', '휘핑크림 차렵이불'],
    step2Rows: [S2('s1', '에이채널', 'a_ch', { product: '해트케 압력이불', pa: '박민선', realName: '홍길동', ...st5 }),
      S2('s2', '비채널', 'b_ch', { product: '해트케 압력이불', pa: '박민선', ...st5 }),
      S2('s3', '씨채널', 'c_ch', { product: '휘핑크림 차렵이불', pa: '박민선', ...st5 })],
    reviewRows: [] },
], settlements: {} };
const srch = (v) => evalJs(`(()=>{const el=document.querySelector('.srch');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${J(v)});el.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
const openCh = async (n) => { await srch(n); await wait(400); return evalJs(`(()=>{const s=[...document.querySelectorAll('.ch-link')].find(x=>x.textContent===${J(n)});if(!s)throw new Error('채널명 없음 '+${J(n)});s.click();return 1})()`); };
const closeP = () => evalJs(`(()=>{const b=[...document.querySelectorAll('.s2p button')].find(x=>x.textContent.includes('닫기'));b&&b.click();return 1})()`);
const bar = () => evalJs(`(()=>{const b=[...document.querySelectorAll('.s2p .s2p-btns')].find(x=>x.textContent.includes('입금정보'));return b?b.innerText.replace(/\s+/g,' ').trim():null})()`);
const btnSize = () => evalJs(`(()=>{const b=[...document.querySelectorAll('.s2p button')].find(x=>x.textContent.includes('입금정보'));return b?Math.round(b.getBoundingClientRect().height):0})()`);

await S('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
await waitFor(`[...document.querySelectorAll('.step-tab')].some(b=>b.textContent.includes('자동리스트업'))`, '앱 로딩');
await click('.brand-tab', '해트케'); await wait(400);
await click('.step-tab', '대시보드'); await wait(800);
console.log(await evalJs(`[...document.querySelectorAll('.step-tab')].map(x=>x.textContent).join('|')+' // '+document.body.innerText.slice(0,200)`));
await click('.step-tab', '더보기'); await wait(400);
await evalJs(`(()=>{const e=[...document.querySelectorAll('button,div,span,a')].filter(x=>x.children.length===0&&x.textContent.includes('수기리스트업')).pop();if(!e)throw new Error('수기리스트업 메뉴 없음');e.click();return 1})()`); await wait(800);

console.log('\n[에이채널] 계약서·신분증 있고 통장 없음');
await openCh('에이채널'); await waitFor(`document.querySelector('.s2p')`, '상세 창'); await wait(900);
let t1 = await bar();
chk(t1 && t1.includes('계약서') && t1.includes('신분증') && t1.includes('통장 없음'), '통장만 없음 표시', t1);
chk(t1 && !t1.includes('계약서 없음') && !t1.includes('신분증 없음'), '계약서·신분증은 없음 표시 안 함', t1);
chk((await btnSize()) <= 30, '버튼 높이 작게 ' + (await btnSize()) + 'px');
await closeP(); await wait(300);

console.log('\n[비채널] 채널명으로 3종 다 있음');
await openCh('비채널'); await waitFor(`document.querySelector('.s2p')`, '상세 창 2'); await wait(600);
let t2 = await bar();
chk(t2 && !t2.includes('없음'), '없음 표시 없음', t2);
chk(t2 && t2.includes('계약서') && t2.includes('신분증') && t2.includes('통장'), '3종 모두 표시', t2);
await closeP(); await wait(300);

console.log('\n[씨채널] 휘핑크림 차렵이불 — 입금 없는 건');
await openCh('씨채널'); await waitFor(`document.querySelector('.s2p')`, '상세 창 3'); await wait(600);
let t3 = await bar();
chk(t3 === null, '무가 시딩(입금 없음)은 입금정보 버튼 자체가 없다 — 기존 그대로', t3);

console.log(fail ? `\n❌ ${fail}건 실패` : '\n✅ 전부 통과');
try { chrome.kill(); } catch {}
server.close(); finder.close();
process.exit(fail ? 1 : 0);
