/* Dota 2 配裝器：抓資料、狀態與畫面 */
(() => {
  const OD = 'https://raw.githubusercontent.com/odota/dotaconstants/master/build/', KEEP = 24 * 3600e3, CACHE = 'dota2-data-v1', LS = 'dota2_builds_v1';
  const LIVE = { items: OD + 'items.json', heroes: OD + 'heroes.json', patch: OD + 'patch.json', neutral: 'https://raw.githubusercontent.com/SteamDatabase/GameTracking-Dota2/master/game/dota/pak01_dir/scripts/npc/neutral_items.txt' };
  const POP = id => `https://api.opendota.com/api/heroes/${id}/itemPopularity`;
  const CDN = 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/';
  const KV = n => 'https://raw.githubusercontent.com/SteamDatabase/GameTracking-Dota2/master/game/dota/pak01_dir/scripts/npc/heroes/' + n + '.txt';
  const WIKI = 'https://dota2.fandom.com/api.php?origin=*&format=json&';
  const W = window.DOTA, K = window.DOTASkill, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f = (v, d = 1) => (+v.toFixed(d)).toLocaleString('en-US');
  const chip = (v, t, on) => `<button class="chip" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(t)}</button>`;
  const ATTR = { str: '力量', agi: '敏捷', int: '智力', all: '全能' };
  const g = x => x.tier ? ['', 'Uncommon', 'Rare', 'Epic', 'Mythic'][x.tier] || 'Mythic' : /^enhancement_/.test(x.k) ? 'Rare' : { artifact: 'Legend', epic: 'Epic', rare: 'Rare', common: 'Uncommon' }[x.q] || 'Common';
  const img = x => CDN + 'items/' + x.k + '.png';
  const ico = x => `<span class="ico" data-g="${g(x)}"><img src="${esc(img(x))}" alt="" loading="lazy"></span>`;
  const himg = h => CDN + 'heroes/' + h.name.replace('npc_dota_hero_', '') + '.png';
  /* 面板顯示：[鍵, 名稱, 小數, 單位] */
  const ROW = [['hp', '生命', 0], ['hpr', '生命恢復', 1], ['mp', '魔力', 0], ['mpr', '魔力恢復', 1], ['dmg', '攻擊力', 0], ['as', '攻擊速度', 0], ['aps', '每秒攻擊次數', 2], ['dps', '每秒普攻傷害', 0], ['arm', '護甲', 1], ['mr', '魔法抗性', 1, '%'], ['ehp', '有效生命（物理）', 0], ['ehm', '有效生命（魔法）', 0], ['ms', '移動速度', 0], ['ar', '攻擊距離', 0]];
  const row = k => ROW.find(r => r[0] === k) || [k, W.NAME[k] || k, 1, W.PCT.has(k) ? '%' : ''];

  let D, b = null, cmp = null, tab = 'items', sel = null, pops = {}, use = {};
  const kvs = {}, skins = {}, sl = {}; let tmr = 0;   // 遊戲檔技能數值、造型、各技能等級、目標魔抗
  const flt = { kind: 'up', s: new Set(), sort: 'pop' };

  /* ---------- 資料：內建一份，每天嘗試抓一次最新數值 ---------- */
  async function get(url, force, text, keep = KEEP) {
    let c = null, old = null; const rd = r => text ? r.text() : r.json();
    try { c = await caches.open(CACHE); old = await c.match(url); } catch {}
    if (old && !force && Date.now() - +old.headers.get('x-t') < keep) return rd(old);
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
      const t = await r.text(), v = text ? t : JSON.parse(t);
      if (c) c.put(url, new Response(t, { headers: { 'x-t': String(Date.now()) } })).catch(() => {});
      return v;
    } catch (e) { if (old) return rd(old); throw e; }
  }
  async function load(force) {
    const live = {}; let miss = 0;
    await Promise.all(Object.keys(LIVE).map(async k => { try { live[k] = await get(LIVE[k], force, k === 'neutral'); } catch { miss++; } }));
    if (live.patch) live.patch = live.patch[live.patch.length - 1].name;
    if (live.neutral && !live.neutral.includes('"neutral_tiers"')) delete live.neutral;
    try { D = W.build(window.DOTA_DATA, live); } catch { miss = 9; D = W.build(window.DOTA_DATA, {}); }   // 線上格式改變時退回內建資料
    $('ver').textContent = `版本 ${D.patch}` + (miss ? '（部分資料連不上，使用內建備份）' : '');
    return !miss;
  }
  async function loadPop(id, force) {
    if (pops[id] && !force) return;
    try { pops[id] = W.phases(D, await get(POP(id), force)); } catch { pops[id] = null; }
    if (b.h === id) { use = pops[id] ? W.usage(pops[id]) : {}; if (tab === 'items' || tab === 'pop') drawTab(); }
  }

  /* 目前英雄的最新技能數值；抓不到就用內建的 */
  async function loadKV(id, force) {
    if (kvs[id] && !force) return;
    try { kvs[id] = K.parseKV(await get(KV(D.heroes[id].name), force, true)); } catch { return; }
    if (b.h === id && tab === 'sk') drawSk();
  }
  /* wiki 的造型清單：只取 Personas／Arcana／Sets 的名稱與連結（wiki 擋圖片外連，所以不顯示圖） */
  async function loadSkins(id) {
    if (skins[id]) return;
    const n = D.heroes[id].localized_name, wk = 7 * KEEP;
    try {
      const r = await get(WIKI + new URLSearchParams({ action: 'parse', page: n + '/Equipment', prop: 'text' }), false, false, wk);
      if (!r.parse) { skins[id] = { none: 1 }; return; }
      const d = new DOMParser().parseFromString(r.parse.text['*'], 'text/html'), L = new Map(), w = d.createTreeWalker(d.body, 5); let e, sec = '';
      while (e = w.nextNode()) {
        if (e.nodeType === 3) { const t = e.textContent.trim(); if (/^[A-Z][\w &/'-]{2,30}$/.test(t) && !e.parentElement.closest('.cosmetic-label')) sec = t; }
        else if (e.tagName === 'IMG' && /^(Personas?|Arcanas?|Sets?|Bundles?)$/i.test(sec) && e.closest('.cosmetic-label')) {
          const a = e.closest('a'); if (a && !L.has(a.title)) L.set(a.title, { t: a.title, sec, a: 'https://dota2.fandom.com' + a.getAttribute('href') });
        }
      }
      skins[id] = { list: [...L.values()] };
    } catch { if (!skins[id]) skins[id] = { err: 1 }; }
  }

  /* ---------- 狀態 ---------- */
  const enc = x => `h=${x.h}&l=${x.lv}&a=${x.ab}&s=${x.sel}&m=${x.moon ? 1 : 0}&i=${x.it.map(k => k || '').join('.')}&n=${x.nt || ''}&e=${x.en || ''}`;
  function decode(h) {
    const p = new URLSearchParams(h), n = (k, lo, hi, d) => { const v = parseInt(p.get(k)); return isNaN(v) ? d : Math.min(hi, Math.max(lo, v)); }, i = (p.get('i') || '').split('.');
    return fix({ h: +p.get('h'), lv: n('l', 1, 30, 25), ab: n('a', 0, 7, 0), sel: p.get('s'), moon: p.get('m') === '1', it: [0, 1, 2, 3, 4, 5].map(k => i[k] || null), nt: p.get('n'), en: p.get('e') });
  }
  function fix(x) {
    if (!D.heroes[x.h]) x.h = 1;
    const h = D.heroes[x.h];
    x.it = x.it.map(k => D.items[k] && !D.items[k].tier && !/^enhancement_/.test(k) ? k : null);
    if (!(D.items[x.nt] && D.items[x.nt].tier)) x.nt = null;
    if (!x.nt || !(x.en in W.enhFor(D, h, D.items[x.nt].tier))) x.en = null;
    if (!['str', 'agi', 'int'].includes(x.sel)) x.sel = h.primary_attr === 'all' ? 'str' : h.primary_attr;
    return x;
  }
  const clone = x => ({ ...x, it: [...x.it] });
  const readAll = () => { try { const a = JSON.parse(localStorage.getItem(LS)); return Array.isArray(a) ? a.filter(x => x && typeof x.h === 'string') : []; } catch { return []; } };
  const writeAll = a => { try { localStorage.setItem(LS, JSON.stringify(a)); return true; } catch { toast('瀏覽器無法儲存'); return false; } };
  let tt; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); }
  function changed() { history.replaceState(null, '', '#' + enc(b)); drawBuild(); drawTab(); }
  function setHero(id) { b.h = id; b.sel = null; fix(b); use = pops[id] ? W.usage(pops[id]) : {}; changed(); loadPop(id); }

  /* 放進配裝：回傳新的配裝；滿格時回傳 null */
  function put(x, src) {
    const n = clone(src);
    if (x.tier) { n.nt = x.k; return fix(n); }
    if (/^enhancement_/.test(x.k)) { n.en = x.k; return fix(n); }
    const i = typeof sel === 'number' ? sel : n.it.indexOf(null); if (i < 0) return null;
    n.it[i] = x.k; return n;
  }
  function equip(k) {
    const x = D.items[k];
    if (x.tier && b.nt === k) b.nt = b.en = null; else if (b.en === k) b.en = null;
    else { const n = put(x, b); if (!n) return toast('六格已滿，先點左側要替換的格子'); b = n; }
    sel = null; hideTip(); changed();
  }

  /* ---------- 左側 ---------- */
  const delta = (d, k) => { const r = row(k); return Math.abs(d) < .5 / 10 ** r[2] ? '<span class="sub">–</span>' : `<span class="${d > 0 === (k !== 'inc') ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${f(Math.abs(d), r[2])}${r[3] || ''}</span>`; };
  function drawBuild() {
    const h = D.heroes[b.h], r = W.calc(D, b), o = cmp && W.calc(D, cmp).out;
    $('pickChar').innerHTML = `<img src="${esc(himg(h))}" alt="${esc(h.n)}">`; $('charName').textContent = h.n;
    $('attrs').innerHTML = ['str', 'agi', 'int'].map(a => `<span class="${h.primary_attr === a || h.primary_attr === 'all' ? 'p' : ''}">${ATTR[a]} <b>${f(r.out[a], 0)}</b></span>`).join('') + `<span>${h.attack_type === 'Melee' ? '近戰' : '遠程'}・${ATTR[h.primary_attr]}</span>`;
    $('lv').value = b.lv; $('lvO').textContent = b.lv; $('ab').value = b.ab; $('abO').textContent = b.ab; $('moon').checked = b.moon;
    const slot = (k, s, lab) => { const x = D.items[k]; return `<div class="slot ${sel === s ? 'on' : ''}"><button class="eq" data-s="${s}" ${x ? `data-k="${x.k}"` : ''}>${x ? ico(x) : '<span class="ico">＋</span>'}<span>${esc(x ? x.n : lab)}</span></button>${x ? `<button class="x" data-x="${s}" aria-label="移除${esc(x.n)}">✕</button>` : ''}</div>`; };
    $('slots').innerHTML = b.it.map((k, i) => slot(k, i, '空格')).join('') + slot(b.nt, 'nt', '中立道具') + slot(b.en, 'en', '附魔');
    $('cost').textContent = f(r.cost, 0) + ' 金';
    $('selBox').hidden = !r.hasSel; $('selC').innerHTML = ['str', 'agi', 'int'].map(a => chip(a, ATTR[a], b.sel === a)).join('');
    $('baseX').hidden = !cmp;
    const ks = [...ROW.map(x => x[0]), ...new Set([...Object.keys(r.out), ...Object.keys(o || {})].filter(k => !['str', 'agi', 'int'].includes(k) && !ROW.some(x => x[0] === k)))];
    $('stats').innerHTML = (o ? ['str', 'agi', 'int'] : []).concat(ks).map(k => { const w = row(k), v = r.out[k] || 0; return `<tr><td>${esc(ATTR[k] || w[1])}</td><td>${f(v, w[2])}${w[3] || ''}${k === 'arm' ? `<small>減傷 ${f(r.red)}%</small>` : ''}</td>${o ? `<td>${delta(v - (o[k] || 0), k)}</td>` : ''}</tr>`; }).join('');
  }

  /* ---------- 分頁 ---------- */
  const TABS = ['items', 'pop', 'sk', 'skin', 'fx', 'agh', 'mat', 'saved'];
  function drawTab() {
    document.querySelectorAll('#tabs button').forEach(x => x.setAttribute('aria-selected', x.dataset.t === tab));
    for (const t of TABS) $('t-' + t).hidden = t !== tab;
    ({ items: drawItems, pop: drawPop, sk: drawSk, skin: drawSkin, fx: drawFx, agh: drawAgh, mat: drawMat, saved: drawSaved })[tab]();
  }
  const KIND = [['up', '合成道具'], ['base', '基礎配件'], ['use', '消耗品'], ['nt', '中立道具'], ['en', '附魔']];
  function pool() {
    if (flt.kind === 'nt') return D.tiers.flatMap(t => t.items.map(k => D.items[k]));
    if (flt.kind === 'en') { const nt = D.items[b.nt]; return nt ? Object.keys(W.enhFor(D, D.heroes[b.h], nt.tier)).map(k => D.items[k]) : []; }
    return D.shop.filter(x => (x.q === 'consumable' && x.k !== 'moon_shard' && x.k !== 'branches' ? 'use' : x.comp.length || /^(aghanims_shard)$/.test(x.k) ? 'up' : 'base') === flt.kind);
  }
  const elv = x => /^enhancement_/.test(x.k) && b.nt ? W.enhFor(D, D.heroes[b.h], D.items[b.nt].tier)[x.k] || 1 : x.lv;
  const at = (s, l) => s.v[Math.min(l, s.v.length) - 1];
  const melee = s => !s.only || s.only === D.heroes[b.h].attack_type;
  const line = (x, l = elv(x)) => x.st.filter(s => melee(s) && at(s, l)).map(s => `${W.NAME[s.k].replace(/ %$/, '')} ${at(s, l) > 0 ? '+' : '−'}${f(Math.abs(at(s, l)), 2)}${W.PCT.has(s.k) ? '%' : ''}`);
  const MAIN = { str: ['str', 'all'], agi: ['agi', 'all'], int: ['int', 'all'] };
  const val = (x, k) => x.st.reduce((t, s) => t + (melee(s) && (MAIN[k] || [k]).includes(s.k) ? at(s, elv(x)) : 0), 0);
  const titles = x => [...(x.z.d || '').matchAll(/^## (.+)$/gm)].map(m => m[1].replace(/^[^：]*：/, ''));

  function drawItems() {
    const P = pool(), keys = {}; P.forEach(x => new Set(x.st.map(s => s.k)).forEach(k => keys[k] = (keys[k] || 0) + 1));
    flt.s.forEach(k => { if (!keys[k]) flt.s.delete(k); });
    const ks = Object.keys(keys).sort((a, c) => keys[c] - keys[a]);
    $('kinds').innerHTML = KIND.map(k => chip(k[0], k[1], flt.kind === k[0])).join('');
    $('statF').innerHTML = ks.map(k => chip(k, W.NAME[k], flt.s.has(k))).join('');
    const opts = [['pop', '職業賽熱門度'], ['hi', '價格（高→低）'], ['lo', '價格（低→高）'], ...ks.map(k => ['k:' + k, W.NAME[k] + '（高→低）'])];
    if (!opts.some(o => o[0] === flt.sort)) flt.sort = 'pop';
    $('sort').innerHTML = opts.map(o => `<option value="${esc(o[0])}" ${o[0] === flt.sort ? 'selected' : ''}>${esc(o[1])}</option>`).join('');
    const q = $('q').value.trim().toLowerCase(), AL = { bkb: 'black_king_bar', mkb: 'monkey_king_bar', aghs: 'scepter' };
    const L = P.filter(x => [...flt.s].every(k => x.st.some(s => s.k === k)) && (!q || (x.n + ' ' + x.en + ' ' + x.k + ' ' + (x.z.d || '')).toLowerCase().includes(AL[q] || q)));
    const u = x => use[x.k] || 0, key = { pop: u, hi: x => x.cost, lo: x => -x.cost }[flt.sort] || (x => val(x, flt.sort.slice(2)));
    if (!(flt.sort === 'pop' && ['nt', 'en'].includes(flt.kind))) L.sort((x, y) => key(y) - key(x) || u(y) - u(x) || y.cost - x.cost);
    $('count').textContent = flt.kind === 'en' && !b.nt ? '' : `${L.length} 件` + (typeof sel === 'number' ? `　→ 放到第 ${sel + 1} 格` : '');
    $('list').innerHTML = L.map(x => `<button class="it ${b.it.includes(x.k) || b.nt === x.k || b.en === x.k ? 'on' : ''}" data-k="${x.k}" data-g="${g(x)}">${ico(x)}<b>${esc(x.n)}<em>${esc(x.en)}</em></b>
      <span class="st">${esc(line(x).join('、'))}${titles(x).map(t => `<span class="fx">　${esc(t)}</span>`).join('')}</span>
      <span class="use">${x.tier ? `第 ${x.tier} 階` : flt.kind === 'en' ? `附魔 ${elv(x)} 級` : `<span class="gold">${f(x.cost, 0)} 金</span>${u(x) ? `　職業賽 ${u(x)} 次` : ''}`}</span></button>`).join('')
      || `<p class="note">${flt.kind === 'en' && !b.nt ? '附魔的種類與等級由中立道具階級和英雄主屬性決定，請先選一件中立道具。' : '沒有符合條件的道具，請減少篩選條件。'}</p>`;
  }

  function drawPop() {
    const p = pops[b.h];
    $('t-pop').innerHTML = p === undefined ? '<p class="note">載入統計中…</p>' : !p ? '<p class="note">OpenDota 統計暫時抓不到，稍後按右上角「更新資料」再試。</p>' :
      `<p class="note">${esc(D.heroes[b.h].n)}在職業比賽各階段最常購買的道具，數字是次數。點一下放進配裝。</p>` + p.map(s => `<h2>${s.n}</h2><div class="ph">${s.list.slice(0, 14).map(e => `<button data-k="${e.x.k}">${ico(e.x)}${esc(e.x.n)}<small>${e.n} 次</small></button>`).join('') || '<span class="sub">沒有紀錄</span>'}</div>`).join('');
  }
  function descHtml(x) {
    const t = W.text(x);
    return `<div class="desc">${t.d.split('\n').map(l => l.startsWith('## ') ? `<h4>${esc(l.slice(3))}</h4>` : l ? `<p>${esc(l)}</p>` : '').join('')}${[].concat(x.cd || []).filter(Boolean).length ? `<p class="sub">冷卻 ${esc([].concat(x.cd).join(' / '))} 秒${x.mc ? `　魔耗 ${esc([].concat(x.mc).join(' / '))}` : ''}</p>` : ''}${t.nt.length ? `<div class="nt">${t.nt.map(n => '・' + esc(n)).join('<br>')}</div>` : ''}</div>`;
  }
  /* 技能 */
  const DT = { 1: '物理', 2: '魔法', 4: '純粹' };
  const skd = (d, r) => Math.abs(d) < .05 ? '<span class="sub">–</span>' : `<span class="${d > 0 === !r.low ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${f(Math.abs(d), Math.abs(d) < 10 ? 1 : 0)}${r.pct ? '%' : ''}</span>`;
  function drawSk() {
    const h = D.heroes[b.h], L = K.list(h, kvs[b.h]), x = W.calc(D, b).out, z = W.calc(D, { ...b, it: b.it.map(() => null), nt: null, en: null, moon: false }).out, o = cmp && cmp.h === b.h ? W.calc(D, cmp).out : null;
    loadKV(b.h);
    if (!L.length) { $('t-sk').innerHTML = '<p class="note">這位英雄還沒有繁中技能資料，更新方式見 README。</p>'; return; }
    $('t-sk').innerHTML = `<div class="tgt"><label>目標魔法抗性 % <input type="number" id="tMr" min="0" max="100" value="${tmr || ''}" placeholder="不計"></label></div>
      <p class="note">「道具增加」是和沒帶道具相比的差。會計入技能增強、施法距離、作用範圍、冷卻縮減、魔耗降低，以及依屬性換算的傷害。</p>
      <div class="sks">${L.map(a => {
        const lv = Math.min(sl[a.k] || a.max, a.max), R = K.rows(a, lv, x, tmr), Z = K.rows(a, lv, z, tmr), O = o && K.rows(a, lv, o, tmr);
        const tags = [a.u && '大招', a.in && '先天', a.g === 1 && '神杖新增', a.g === 2 && '魔晶新增', DT[a.dt] && R.some(r => r.why === '技能傷害') && DT[a.dt] + '傷害'].filter(Boolean);
        return `<article class="skc"><header><img src="${CDN}abilities/${esc(a.k)}.png" alt="" loading="lazy"><div><b>${esc(a.n)}</b>${tags.map(t => `<span class="key">${t}</span>`).join('')}</div>
          ${a.max > 1 ? `<div class="chips lvs">${Array.from({ length: a.max }, (_, i) => `<button class="chip" data-sk="${esc(a.k)}" data-l="${i + 1}" aria-pressed="${lv === i + 1}">${i + 1}</button>`).join('')}</div>` : ''}</header>
          <p class="skd">${a.d.split('\n').filter(Boolean).map(l => l.startsWith('## ') ? `<b class="fxn">${esc(l.slice(3))}</b>` : esc(l)).join('<br>')}</p>
          ${R.length ? `<table class="skt"><tr><th></th><th>數值</th><th>道具增加</th>${o ? '<th>比較</th>' : ''}</tr>${R.map((r, i) => `<tr><td>${esc(r.t)}${r.base.length > 1 ? `<small>${r.base.map(v => f(v, 2)).join(' / ')}${r.pct ? ' %' : ''}</small>` : ''}</td><td>${f(r.v, r.v < 20 ? 2 : 0)}${r.pct ? '%' : ''}</td><td>${skd(r.v - Z[i].v, r)}</td>${o ? `<td>${skd(r.v - O[i].v, r)}</td>` : ''}</tr>`).join('')}</table>` : ''}
          ${a.nt.length ? `<details><summary>備註</summary><p class="skd sub">${a.nt.map(n => '・' + esc(n)).join('<br>')}</p></details>` : ''}</article>`;
      }).join('')}</div>
      ${h.z.tal && h.z.tal.length >= 8 ? `<h2 style="margin:20px 0 8px">天賦</h2><table class="tal">${[3, 2, 1, 0].map(i => `<tr><td>${esc(h.z.tal[i * 2 + 1])}</td><th>${10 + i * 5}</th><td>${esc(h.z.tal[i * 2])}</td></tr>`).join('')}</table>` : ''}`;
  }
  /* 換裝提示用：滿級技能傷害與換算傷害的變化 */
  function skDiff(p, q) {
    const r = [];
    for (const a of K.list(D.heroes[b.h], kvs[b.h])) { const u = K.rows(a, a.max, p), v = K.rows(a, a.max, q); const i = u.findIndex((e, i) => (e.why === '技能傷害' || e.t[0] === '└') && Math.abs(e.v - v[i].v) >= .5); if (i >= 0) r.push(`<span>${esc(a.n)}</span>${skd(v[i].v - u[i].v, u[i])}`); }
    return r.slice(0, 6).join('');
  }

  /* 造型 */
  function drawSkin() {
    const h = D.heroes[b.h], S = skins[b.h], id = b.h, G = {};
    const name = h.name.replace('npc_dota_hero_', ''), wiki = 'https://liquipedia.net/dota2/' + encodeURIComponent(h.localized_name.replace(/ /g, '_')) + '/Equipment';
    if (!S) loadSkins(id).then(() => { if (b.h === id && tab === 'skin') drawSkin(); });
    ((S && S.list) || []).forEach(s => (G[s.sec] ||= []).push(s));
    const T = { Persona: '人格面具', Arcana: '至寶', Set: '套裝', Bundle: '組合包' };
    $('t-skin').innerHTML = `<div class="hero"><img src="https://cdn.cloudflare.steamstatic.com/apps/dota2/videos/dota_react/heroes/renders/${esc(name)}.png" alt="${esc(h.n)} 立繪"></div>`
      + (!S ? '<p class="note">載入造型清單中…</p>' : S.err ? '<p class="note">造型清單暫時抓不到，請稍後再試。</p>' : S.none || !S.list.length ? '<p class="note">Fandom wiki 還沒有這位英雄的造型清單。</p>'
        : `<p class="note">點名稱到 wiki 看造型圖（wiki 不允許其他網站直接顯示圖片）。</p>` + Object.keys(G).map(k => `<h2>${T[k.replace(/s$/, '')] || esc(k)}</h2><div class="chips">${G[k].map(s => `<a class="chip" href="${esc(s.a)}" target="_blank" rel="noopener">${esc(s.t)}</a>`).join('')}</div>`).join(''))
      + `<p class="note">完整飾品清單見 <a href="${wiki}" target="_blank" rel="noopener">Liquipedia</a>。</p>`;
  }

  const mine = () => [...new Set([...b.it, b.nt, b.en].filter(Boolean))].map(k => D.items[k]);
  function drawFx() {
    const L = mine().filter(x => x.z.d);
    $('t-fx').innerHTML = L.length ? `<div class="fxl">${L.map(x => `<div class="fxi"><b class="g" data-g="${g(x)}">${esc(x.n)}</b>${descHtml(x)}</div>`).join('')}</div>` : '<p class="note">目前的配裝沒有附帶效果的道具。</p>';
  }
  function drawAgh() {
    const h = D.heroes[b.h], S = (n, a) => `<div class="fxi"><b class="fxn">${n}</b><div class="desc">${a.map(x => `<h4>${esc(x[0])}${x[2] ? '（新技能）' : ''}</h4>${x[1].split('\n').map(l => `<p>${esc(l.replace(/^## /, ''))}</p>`).join('')}`).join('') || '<p>沒有資料</p>'}</div></div>`;
    $('t-agh').innerHTML = `<div class="fxl">${S('阿哈利姆神杖', h.z.sc)}${S('阿哈利姆碎晶（魔晶）', h.z.sh)}</div>`;
  }
  function drawMat() {
    const L = b.it.filter(Boolean).map(k => D.items[k]);
    const li = (x, top) => { const r = D.rec[x.k], has = x.comp.length; return `<li><span class="g" data-g="${g(x)}">${esc(x.n)}</span> <span class="gold">${f(x.cost, 0)}</span>${has ? `<ul class="tree">${x.comp.map(c => D.items[c] ? li(D.items[c]) : '').join('')}${r ? `<li>設計圖 <span class="gold">${f(r, 0)}</span></li>` : ''}</ul>` : ''}</li>`; };
    $('t-mat').innerHTML = L.length ? `<p class="note">六格總價 <span class="gold">${f(L.reduce((t, x) => t + x.cost, 0), 0)}</span> 金。</p><div class="trees">${L.map(x => `<div><ul class="tree" style="border:0;padding:0">${li(x)}</ul></div>`).join('')}</div>` : '<p class="note">先在道具庫選好道具，這裡會列出配件與設計圖價格。</p>';
  }
  function drawSaved() {
    const A = readAll();
    $('t-saved').innerHTML = `<form class="svNew" id="svF"><input id="svN" maxlength="40" placeholder="配裝名稱（留空用英雄名）" aria-label="配裝名稱"><button class="btn main">儲存目前配裝</button></form>
      ${A.map((s, i) => { const x = decode(s.h); return `<div class="sv" data-i="${i}"><span class="nm"><b>${esc(s.n)}</b><br><span class="sub">${esc(D.heroes[x.h].n)}・${x.lv} 級</span></span>
        <span class="icons">${[...x.it, x.nt].map(k => { const e = D.items[k]; return e ? `<span title="${esc(e.n)}">${ico(e)}</span>` : '<span class="ico">–</span>'; }).join('')}</span>
        <button class="btn" data-a="load">套用</button><button class="btn" data-a="cmp">當比較基準</button><button class="btn" data-a="del">刪除</button></div>`; }).join('') || '<p class="note">還沒有儲存的配裝。配裝存在這個瀏覽器裡，換裝置請用匯出或分享連結。</p>'}
      <p><button class="btn" id="exp">匯出 JSON</button> <button class="btn" id="imp">匯入 JSON</button><input type="file" id="impF" accept=".json,application/json" hidden></p>`;
  }

  /* ---------- 提示框（滑鼠） ---------- */
  function showTip(el, ev) {
    const x = D.items[el.dataset.k]; if (!x) return;
    let h = `<h3 class="g" data-g="${g(x)}">${esc(x.n)}</h3><span class="sub">${esc(x.en)}${x.cost ? `　<span class="gold">${f(x.cost, 0)} 金</span>` : ''}</span><p>${line(x).map(esc).join('<br>')}</p>${descHtml(x)}`;
    const on = (x.tier && b.nt === x.k) || b.en === x.k;
    if (el.classList.contains('it') && !on) {
      const n = put(x, b);
      if (n) {
        const p = W.calc(D, b).out, q = W.calc(D, n).out, ks = [...new Set([...Object.keys(p), ...Object.keys(q)])].filter(k => Math.abs((q[k] || 0) - (p[k] || 0)) >= .5 / 10 ** row(k)[2]);
        const old = x.tier ? D.items[b.nt] : typeof sel === 'number' ? D.items[b.it[sel]] : null;
        if (ks.length) h += `<div class="cmp"><span class="sub">${old ? '換掉 ' + esc(old.n) : '裝上後'}</span><span></span>${ks.map(k => `<span>${esc(ATTR[k] || row(k)[1])}</span>${delta((q[k] || 0) - (p[k] || 0), k)}`).join('')}</div>`;
        const sd = skDiff(p, q); if (sd) h += `<div class="cmp"><span class="sub">技能（滿級）</span><span></span>${sd}</div>`;
      }
    }
    $('tip').innerHTML = h; $('tip').hidden = false; moveTip(ev);
  }
  function moveTip(ev) {
    const t = $('tip'), w = t.offsetWidth, h = t.offsetHeight; let x = ev.clientX + 16, y = ev.clientY + 16;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 16;
    if (y + h > innerHeight - 8) y = innerHeight - h - 8;
    t.style.left = Math.max(8, x) + 'px'; t.style.top = Math.max(8, y) + 'px';
  }
  const hideTip = () => { $('tip').hidden = true; };

  /* ---------- 事件 ---------- */
  function bind() {
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      let cur = null;
      document.addEventListener('mouseover', ev => { const t = ev.target.closest('.it,.eq[data-k],.ph [data-k]'); if (t === cur) return; cur = t; t ? showTip(t, ev) : hideTip(); });
      document.addEventListener('mousemove', ev => { if (!$('tip').hidden) moveTip(ev); });
      addEventListener('scroll', () => { cur = null; hideTip(); }, true);
    }
    const on = (id, fn) => $(id).addEventListener('click', ev => { const t = ev.target.closest('[data-v]'); if (t) fn(t.dataset.v); });
    on('selC', v => { b.sel = v; changed(); });
    on('kinds', v => { flt.kind = v; flt.s.clear(); drawItems(); });
    on('statF', v => { flt.s.has(v) ? flt.s.delete(v) : flt.s.add(v); drawItems(); });
    $('q').addEventListener('input', drawItems);
    $('sort').addEventListener('change', ev => { flt.sort = ev.target.value; drawItems(); });
    for (const k of ['lv', 'ab']) $(k).addEventListener('input', ev => { b[k] = +ev.target.value; changed(); });
    $('moon').addEventListener('change', ev => { b.moon = ev.target.checked; changed(); });
    $('slots').addEventListener('click', ev => {
      const x = ev.target.closest('[data-x]'), s = ev.target.closest('[data-s]'); hideTip();
      if (x) { const v = x.dataset.x; if (v === 'nt') b.nt = b.en = null; else if (v === 'en') b.en = null; else b.it[v] = null; changed(); }
      else if (s) {
        const v = s.dataset.s, n = v === 'nt' || v === 'en' ? v : +v; sel = sel === n ? null : n; tab = 'items'; flt.s.clear();
        if (typeof n === 'string') flt.kind = n; else if (['nt', 'en'].includes(flt.kind)) flt.kind = 'up';
        drawBuild(); drawTab(); if (innerWidth <= 980) $('tabs').scrollIntoView({ block: 'start' });
      }
    });
    $('list').addEventListener('click', ev => { const t = ev.target.closest('.it'); if (t) equip(t.dataset.k); });
    $('t-pop').addEventListener('click', ev => { const t = ev.target.closest('[data-k]'); if (t) equip(t.dataset.k); });
    $('tabs').addEventListener('click', ev => { const t = ev.target.closest('[data-t]'); if (t) { tab = t.dataset.t; drawTab(); } });
    $('rec').onclick = async () => {
      const id = b.h; if (!pops[id]) await loadPop(id, true); if (b.h !== id) return;
      const r = pops[id] ? W.recommend(D, pops[id]) : [];
      if (!r.length) return toast('OpenDota 統計暫時抓不到'); b.it = [0, 1, 2, 3, 4, 5].map(i => r[i] || null); sel = null; changed();
    };
    $('clear').onclick = () => { b.it = b.it.map(() => null); b.nt = b.en = null; b.moon = false; sel = null; changed(); };
    $('share').onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast('已複製連結'); } catch { prompt('複製這個連結', location.href); } };
    $('base').onclick = () => { cmp = clone(b); drawBuild(); if (tab === 'sk') drawSk(); toast('之後的變動會和目前配裝比較'); };
    $('baseX').onclick = () => { cmp = null; drawBuild(); if (tab === 'sk') drawSk(); };
    $('t-sk').addEventListener('click', ev => { const t = ev.target.closest('[data-sk]'); if (t) { sl[t.dataset.sk] = +t.dataset.l; drawSk(); } });
    $('t-sk').addEventListener('change', ev => { if (ev.target.id === 'tMr') { tmr = Math.min(100, Math.max(0, +ev.target.value || 0)); drawSk(); } });
    const S = $('t-saved');
    S.addEventListener('submit', ev => { ev.preventDefault(); const n = $('svN').value.trim() || D.heroes[b.h].n; if (writeAll([{ n, h: enc(b) }, ...readAll()])) { drawSaved(); toast('已儲存'); } });
    S.addEventListener('click', ev => {
      const a = ev.target.dataset.a, i = a && +ev.target.closest('.sv').dataset.i, A = readAll();
      if (a === 'load') { b = decode(A[i].h); setHeroKeep(); }
      if (a === 'cmp') { cmp = decode(A[i].h); drawBuild(); }
      if (a === 'del') { A.splice(i, 1); writeAll(A); drawSaved(); }
      if (ev.target.id === 'exp') { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([JSON.stringify(A, null, 1)], { type: 'application/json' })); l.download = 'dota2_builds.json'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5e3); }
      if (ev.target.id === 'imp') $('impF').click();
    });
    S.addEventListener('change', async ev => {
      if (ev.target.id !== 'impF' || !ev.target.files[0]) return;
      try {
        const n = JSON.parse(await ev.target.files[0].text()).filter(x => typeof x.n === 'string' && typeof x.h === 'string').map(x => ({ n: x.n, h: x.h }));
        const A = readAll(), k = new Set(A.map(x => x.n + x.h)); if (writeAll([...A, ...n.filter(x => !k.has(x.n + x.h))])) toast(`匯入 ${n.length} 筆`); drawSaved();
      } catch { toast('檔案格式不正確'); }
    });
    const drawChars = () => {
      const q = $('cq').value.trim().toLowerCase();
      $('chars').innerHTML = Object.keys(ATTR).map(a => { const L = Object.values(D.heroes).filter(h => h.primary_attr === a && (!q || (h.n + ' ' + h.localized_name).toLowerCase().includes(q))).sort((x, y) => x.localized_name.localeCompare(y.localized_name)); return L.length ? `<h3>${ATTR[a]}</h3>` + L.map(h => `<button data-c="${h.id}" class="${h.id === b.h ? 'on' : ''}" title="${esc(h.localized_name)}"><img src="${esc(himg(h))}" alt="" loading="lazy">${esc(h.n)}</button>`).join('') : ''; }).join('');
    };
    $('pickChar').onclick = $('charName').onclick = () => { $('cq').value = ''; drawChars(); $('dlg').showModal(); };
    $('cq').addEventListener('input', drawChars);
    $('dlgX').onclick = () => $('dlg').close();
    $('dlg').addEventListener('click', ev => { if (ev.target === $('dlg')) $('dlg').close(); });
    $('chars').addEventListener('click', ev => { const t = ev.target.closest('[data-c]'); if (t) { $('dlg').close(); setHero(+t.dataset.c); } });
    addEventListener('hashchange', () => { b = decode(location.hash.slice(1)); setHeroKeep(); });
  }
  /* 換成另一份配裝（保留其中的屬性選擇） */
  function setHeroKeep() { sel = null; use = pops[b.h] ? W.usage(pops[b.h]) : {}; changed(); loadPop(b.h); }

  (async () => {
    if (!window.DOTA_DATA) { $('msg').textContent = '讀不到 data/dota.js，請確認檔案完整。'; return; }
    await load(false);
    $('msg').hidden = true; $('app').hidden = false;
    b = decode(location.hash.slice(1)); bind(); setHeroKeep();
    $('reload').onclick = async () => {
      $('reload').disabled = true; const ok = await load(true); fix(b); if (cmp) fix(cmp); pops = {}; await Promise.all([loadPop(b.h, true), loadKV(b.h, true)]); changed(); $('reload').disabled = false;
      toast(ok ? '資料已更新' : '部分資料連不上，使用先前的資料');
    };
  })();
})();
