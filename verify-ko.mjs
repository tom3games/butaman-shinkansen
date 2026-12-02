// 韓国語の通し検査（2026-12-02）: node verify-ko.mjs（VPORT でポート指定）
import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
const PORT = Number(process.env.VPORT || 6900)
const sv = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(PORT) } })
for (let i = 0; i < 60; i++) { try { if ((await (await fetch(`http://localhost:${PORT}/`)).text()).includes('butaman')) break } catch (e) {} await new Promise(r => setTimeout(r, 100)) }
let ok = 0, ng = 0
const chk = (c, m) => { if (c) ok++; else { ng++; console.log('NG', m) } }
const JP = /[぀-ヿ一-鿿「」、-〿]/
async function open(B, o = {}, q = '') {
  const b = await B.launch(B === chromium ? MUTE_LAUNCH : {})
  const ctx = await b.newContext({ locale: o.locale || 'ko-KR', viewport: o.vp || { width: 360, height: 640 }, hasTouch: true }); await muteContext(ctx)
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ResizeObserver|Failed to load resource/.test(m.text())) p.errs.push(m.text()) })
  await p.goto(`http://localhost:${PORT}/${q}`); await p.waitForFunction(() => window.__bsReady && !document.getElementById('loading'), null, { timeout: 20000 }); p.b = b; return p
}
// 見えている文字を全部集める（hidden の画面は除く）
const vis = p => p.evaluate(() => { const o = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; n = w.nextNode();) { const e = n.parentElement; if (!e || !n.textContent.trim() || ['SCRIPT', 'STYLE'].includes(e.tagName)) continue; const r = e.getBoundingClientRect(); if (e.closest('[hidden]') || r.width === 0 || getComputedStyle(e).visibility === 'hidden') continue; o.push(n.textContent.trim()) } return o.join(' | ') })
const labels = p => p.evaluate(() => [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join(' | '))
async function pass(p, tag, w, h) {
  const shot = n => p.screenshot({ path: `shots/ko-${tag}-${n}.png` })
  const text = async (n) => { const t = await vis(p) + ' ' + await labels(p); chk(!JP.test(t), `${tag} ${n} に日本語: ${(t.match(/.{0,12}[぀-ヿ一-鿿「」].{0,12}/) || [''])[0]}`); chk(/[가-힣]/.test(t), `${tag} ${n} に韓国語が無い`) }
  chk(await p.evaluate(() => document.documentElement.lang) === 'ko', tag + ' html lang=ko')
  await text('title'); await shot('title')
  await p.click('#bHow'); await p.waitForTimeout(200); await text('how'); await shot('how'); await p.click('#bHowClose')
  // 言語の一覧
  await p.click('#bLang'); chk(await p.evaluate(() => !document.getElementById('langMenu').hidden && document.querySelectorAll('#langMenu [data-l]').length === 3), tag + ' 一覧3つ'); await shot('menu')
  chk(await p.evaluate(() => document.querySelector('#langMenu [data-l=ko]').getAttribute('aria-checked')) === 'true', tag + ' ko に印')
  await p.mouse.click(5, 5); chk(await p.evaluate(() => document.getElementById('langMenu').hidden), tag + ' 外で閉じる')
  chk((await p.textContent('#bLang')).includes('한국'), tag + ' ボタン表示 한국')
  await p.click('#bStart'); await p.waitForTimeout(500)
  const SC = {
    play: "d.start(4242);d.pause();d.step(60*2);d.render()",
    bite: "S.hold=true;d.step(50);d.render()",
    tell: "S.hold=false;d.step(30);S.nb.st='tell';S.nb.tt=5;d.render()",
    sleep: "S.t=S.events.find(e=>e.k==='sleep').t+0.5;d.step(2);d.render()",
    kid: "S.t=S.events.find(e=>e.k==='kid').t+1.2;S.nb.st='phone';S.nb.tt=9;d.step(2);d.render()",
    fuji: "S.t=S.events.find(e=>e.k==='fuji').t+1;d.step(2);d.render()",
    shumai: "S.t=S.events.find(e=>e.k==='shumai').t+1.5;d.step(2);d.render()",
    door: "S.t=S.events.find(e=>e.k==='door').t+0.5;d.step(2);d.render()",
    caught: "S.t=30;S.nb.st='look';S.nb.tt=5;S.hold=true;S.raise=1;d.step(30);d.render()",
  }
  for (const [n, js] of Object.entries(SC)) {
    await p.evaluate(js => { const d = butaman.dbg, S = butaman.S; new Function('d', 'S', js)(d, S) }, js).catch(e => { chk(false, tag + ' ' + n + ' ' + e.message) })
    await p.waitForTimeout(n === 'kid' ? 450 : 250); await text(n); await shot(n)
  }
  await p.evaluate(() => butaman.dbg.pause(false)); await p.waitForTimeout(3800)
  chk(await p.evaluate(() => butaman.S.view) === 'vRes', tag + ' 結果に行く')
  await text('res'); await shot('res')
  chk(await p.evaluate(() => { const a = document.getElementById('tmSupport'); return !!a && /[가-힣]/.test(a.textContent) }), tag + ' 支援リンクが韓国語')
  chk(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), tag + ' 結果が画面に収まる')
  const bad = await p.evaluate(() => [...document.querySelectorAll('#vRes button, #vRes a, #vRes .agRow')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1) }).map(e => e.id || e.className))
  chk(bad.length === 0, tag + ' 結果のはみ出し ' + bad)
  const btnH = await p.evaluate(() => [...document.querySelectorAll('#vRes button')].map(b => b.id + ':' + Math.round(b.getBoundingClientRect().height)))
  console.log(tag, 'result buttons', btnH.join(' '))
  chk(p.errs.length === 0, tag + ' errors ' + p.errs.slice(0, 3))
}
// 辞書の抜け
{
  const p = await open(chromium)
  const miss = await p.evaluate(() => { const o = [], j = BS_TXT.ja, k = BS_TXT.ko; const walk = (a, b, path) => { if (path === '.lang') return; if (typeof a === 'function') { if (typeof b !== 'function') o.push(path); else { const r = String(b(2, 4, 3)); if (/[぀-ヿ一-鿿]/.test(r.replace(/#新幹線で豚まん/, ''))) o.push(path + ' かな漢字') } } else if (Array.isArray(a)) { if (!Array.isArray(b) || a.length !== b.length) o.push(path + ' 長さ'); else a.forEach((x, i) => walk(x, b[i], path + i)) } else if (a && typeof a === 'object') { for (const key of Object.keys(a)) walk(a[key], b && b[key], path + '.' + key) } else if (typeof a === 'string') { if (path === '.lang') return; if (typeof b !== 'string') o.push(path); else if (/[぀-ヿ一-鿿]/.test(b)) o.push(path + ' かな漢字') } }; walk(j, k, ''); BS_DATA.stations.forEach(s => { if (!s.ko) o.push('station ' + s.ja) }); return o })
  chk(miss.length === 0, '辞書の抜け ' + miss.join(','))
  await p.b.close()
}
// ko-KR の端末・360x640
{ const p = await open(chromium, {}); await pass(p, 'c360', 360, 640)
  // 一覧から英語・日本語に切り替わり、もう一度 한국語へ
  await p.reload(); await p.waitForFunction(() => window.__bsReady && !document.getElementById('loading'))
  await p.click('#bLang'); await p.click('#langMenu [data-l=en]'); chk((await p.textContent('#tStart')) === 'Board', '英語に切替'); chk(await p.evaluate(() => document.documentElement.lang) === 'en', 'lang=en')
  await p.click('#bLang'); await p.click('#langMenu [data-l=ja]'); chk((await p.textContent('#tStart')) === '乗車する', '日本語に切替')
  await p.click('#bLang'); await p.click('#langMenu [data-l=ko]'); chk((await p.textContent('#tStart')) === '탑승하기', '韓国語に切替')
  await p.reload(); await p.waitForFunction(() => window.__bsReady && !document.getElementById('loading')); chk((await p.textContent('#tStart')) === '탑승하기', '保存値で韓国語')
  await p.b.close() }
// ?lang=ko（日本語の端末）・英語の端末は英語・日本語の端末は日本語
{ const p = await open(chromium, { locale: 'ja-JP' }, '?lang=ko'); chk((await p.textContent('#tStart')) === '탑승하기', '?lang=ko'); await p.b.close() }
{ const p = await open(chromium, { locale: 'en-US' }); chk((await p.textContent('#tStart')) === 'Board', 'en-US は英語'); await p.b.close() }
{ const p = await open(chromium, { locale: 'ja-JP' }); chk((await p.textContent('#tStart')) === '乗車する', 'ja-JP は日本語'); await p.b.close() }
// WebKit 390x844 一周
{ const p = await open(webkit, { vp: { width: 390, height: 844 } }); await pass(p, 'w390', 390, 844); await p.b.close() }
// Chromium 390x844
{ const p = await open(chromium, { vp: { width: 390, height: 844 } }); await pass(p, 'c390', 390, 844); await p.b.close() }
sv.kill(); console.log(`ok ${ok} ng ${ng}`)
