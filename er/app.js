/* 永恆輪迴配裝器：抓資料、狀態與畫面 */
(() => {
  const API = 'https://er.dakgg.io/api/v1/', KEEP = 24 * 3600e3, CACHE = 'er-data-v1', LS = 'er_builds_v1';
  const URLS = { items: 'data/items?hl=zh_TW', characters: 'data/characters?hl=zh_TW', masteries: 'data/masteries?hl=zh_TW', areas: 'data/areas?hl=zh_TW', stats: 'item-stats?dt=7', skills: 'data/skills?hl=zh_TW', nums: 'https://raw.githubusercontent.com/PueSeul/eternal-return-item-efficiency/HEAD/data/skills.json' };
  const E = window.ER, K = window.ERSkill, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rich = s => esc(s).replace(/&lt;color=(#[0-9a-f]{6}|[a-z]+)&gt;/gi, '<span style="color:$1">').replace(/&lt;\/color&gt;/g, '</span>')
    .replace(/&lt;(\/?b)&gt;/g, '<$1>').replace(/&lt;[^&]*&gt;/g, '').replace(/#688A08/gi, '#a5c93c').replace(/color:green/g, 'color:#6fd28a').replace(/\n/g, '<br>');
  const f = (v, d = 1) => (+v.toFixed(d)).toLocaleString('en-US');
  const pct = v => (v * 100).toFixed(1) + '%';
  const src = u => (u || '').replace(/^\/\//, 'https://');
  const label = k => k.replace(/%$/, ''), unit = k => k.endsWith('%') ? '%' : '';
  const dec = k => k === '移動速度' ? 2 : 1;
  const ico = (g, u) => `<span class="ico" data-g="${g}"><img src="${esc(src(u))}" alt="" loading="lazy"></span>`;
  const chip = (v, t, on) => `<button class="chip" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(t)}</button>`;

  let D, b = { c: 1, w: '', lv: 20, ml: 20, ad: 'auto', k: 0, it: {} }, cmp = null, tab = 'items', slot = 'W', cst = {};
  const flt = { g: new Set(['Mythic', 'Legend', 'Epic']), s: new Set(), sort: 'cn' };
  let own = true, ban = [];
  const sl = {}, tg = { hp: 0, def: 0 };   // 各技能目前選的等級、目標體力與防禦

  /* ---------- 資料：先用 1 天內的快取；連不到時依序用舊快取、內建備份 data/snapshot.js ---------- */
  async function get(path, force) {
    const url = /^https:/.test(path) ? path : API + path; let c = null, old = null;
    try { c = await caches.open(CACHE); old = await c.match(url); } catch {}
    if (old && !force && Date.now() - +old.headers.get('x-t') < KEEP) return old.json();
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
      const t = await r.text(), j = JSON.parse(t);
      if (c) c.put(url, new Response(t, { headers: { 'x-t': String(Date.now()) } })).catch(() => {});
      return j;
    } catch (e) { if (old) { stale = true; return old.json(); } throw e; }
  }
  let stale = false, snapP = null;
  /* 內建備份只在需要時才載入；用 script 標籤，file:// 也能讀 */
  const snapshot = () => snapP ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'data/snapshot.js';
    s.onload = () => window.ER_SNAPSHOT ? ok(window.ER_SNAPSHOT) : no(new Error('備份檔內容不正確'));
    s.onerror = () => { snapP = null; no(new Error('連不上 DAK.GG，也讀不到內建備份')); };
    document.head.append(s);
  });
  async function load(force) {
    stale = false; let snap = false; $('reload').disabled = true;
    try {
      const raw = {};
      await Promise.all(Object.entries(URLS).map(async ([k, u]) => {
        try { raw[k] = await get(u, force); } catch {
          if (k === 'nums') { raw[k] = null; return; }   // 倍率不內建備份
          try { raw[k] = (await snapshot())[k]; snap = true; } catch (e) { if (!['stats', 'skills', 'nums'].includes(k)) throw e; raw[k] = null; }   // 只缺統計或技能仍可配裝
        }
      }));
      D = E.build(raw); D.sk = K.build(raw.skills, raw.nums);
      const p = D.meta.patch;
      $('ver').textContent = (p ? `版本 ${Math.floor(p / 1000)}.${p % 1000 / 10}　統計更新 ${new Date(D.meta.updatedAt).toLocaleDateString('zh-TW')}` : '統計資料暫時無法取得') + (snap ? '（連不上 DAK.GG，使用內建備份）' : stale ? '（連不上 DAK.GG，使用上次資料）' : '');
      $('msg').hidden = true; $('app').hidden = false;
      stale ||= snap;
      return true;
    } catch (e) {
      if (D) toast('更新失敗，繼續使用目前資料');
      else $('msg').textContent = '抓不到 DAK.GG 的資料，請確認網路後按右上角「更新資料」再試一次。（' + e.message + '）';
      return false;
    } finally { $('reload').disabled = false; }
  }

  /* ---------- 狀態 ---------- */
  const enc = x => `c=${x.c}&w=${x.w}&l=${x.lv}&m=${x.ml}&a=${x.ad}&i=${E.SLOTS.map(s => x.it[s[0]] || 0).join('.')}${x.k ? '&k=' + x.k : ''}`;
  function dec64(h) {
    const p = new URLSearchParams(h), i = (p.get('i') || '').split('.'), n = (k, d) => Math.min(20, Math.max(1, parseInt(p.get(k)) || d));
    return fix({ c: +p.get('c'), w: p.get('w'), lv: n('l', 20), ml: n('m', 20), ad: ['ap', 'sa'].includes(p.get('a')) ? p.get('a') : 'auto', k: parseInt(p.get('k')) || 0, it: Object.fromEntries(E.SLOTS.map((s, k) => [s[0], +i[k] || 0])) });
  }
  /* 角色、武器、裝備都要存在且互相符合 */
  function fix(x) {
    if (!D.charBy[x.c]) x.c = (D.charBy[1] || D.chars[0]).id;
    const ws = D.charBy[x.c].weaponTypes.map(w => w.key);
    if (!ws.includes(x.w)) x.w = ws[0];
    const it = {};
    for (const [s] of E.SLOTS) { const e = D.eqBy[x.it[s]]; if (e && e.slot === s && (s !== 'W' || e.wt === x.w)) it[s] = e.id; }
    if (!(D.charBy[x.c].skins || [])[x.k]) x.k = 0;
    x.it = it; return x;
  }
  const clone = x => ({ ...x, it: { ...x.it } });
  const readAll = () => { try { const a = JSON.parse(localStorage.getItem(LS)); return Array.isArray(a) ? a.filter(x => x && typeof x.h === 'string') : []; } catch { return []; } };
  const writeAll = a => { try { localStorage.setItem(LS, JSON.stringify(a)); return true; } catch { toast('瀏覽器無法儲存'); return false; } };
  let tt; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); }

  function changed() {
    cst = E.charStats(D, b.c, b.w);
    history.replaceState(null, '', '#' + enc(b));
    drawBuild(); drawTab();
  }

  /* ---------- 左側 ---------- */
  function drawBuild() {
    const c = D.charBy[b.c];
    const skin = b.k && c.skins[b.k], face = skin ? skin.imageUrl.replace('CharResult_', 'CharProfile_') : c.imageUrl;
    if ($('pickChar').dataset.u !== face) { $('pickChar').dataset.u = face; $('pickChar').innerHTML = `<img src="${esc(src(face))}" alt="${esc(skin ? skin.name : c.name)}">`; $('pickChar').firstChild.onerror = ev => { ev.target.onerror = null; ev.target.src = src(c.imageUrl); }; }
    $('charName').textContent = c.name;
    $('weapons').innerHTML = c.weaponTypes.map(w => chip(w.key, D.wName[w.key] || w.key, w.key === b.w)).join('');
    $('lv').value = b.lv; $('lvO').textContent = b.lv; $('ml').value = b.ml; $('mlO').textContent = b.ml;
    $('slots').innerHTML = E.SLOTS.map(([s, n]) => {
      const e = D.eqBy[b.it[s]];
      return `<div class="slot ${tab === 'items' && slot === s ? 'on' : ''}"><button class="eq" data-s="${s}" ${e ? `data-id="${e.id}"` : ''}>${e ? ico(e.g, e.img) : '<span class="ico">＋</span>'}<span>${esc(e ? e.n : n)}</span></button>${e ? `<button class="x" data-x="${s}" aria-label="卸下${esc(e.n)}">✕</button>` : ''}</div>`;
    }).join('');
    const r = E.calc(D, b), o = cmp && E.calc(D, cmp).out;
    $('adapt').hidden = !r.hasAdapt;
    $('adaptC').innerHTML = [['auto', '自動（' + (r.mode === 'sa' ? '技能增幅' : '攻擊力') + '）'], ['ap', '攻擊力'], ['sa', '技能增幅']].map(x => chip(x[0], x[1], b.ad === x[0])).join('');
    $('baseX').hidden = !cmp;
    const ks = [...new Set([...Object.keys(r.out), ...Object.keys(o || {})])];
    $('stats').innerHTML = ks.map(k => {
      const v = r.out[k] || 0, d = o ? v - (o[k] || 0) : 0, sm = k in r.note ? `<small>${k === '防禦力' ? '減傷' : '縮短'} ${f(r.note[k])}%</small>` : k === '技能增幅' && r.saP ? `<small>含 +${f(r.saP)}%</small>` : '';
      return `<tr><td>${esc(label(k))}</td><td>${f(v, dec(k))}${unit(k)}${sm}</td>${o ? `<td>${delta(d, k)}</td>` : ''}</tr>`;
    }).join('');
  }
  const delta = (d, k) => Math.abs(d) < .005 ? '<span class="sub">–</span>' : `<span class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${f(Math.abs(d), dec(k))}${unit(k)}</span>`;

  /* ---------- 分頁 ---------- */
  function drawTab() {
    document.querySelectorAll('#tabs button').forEach(x => x.setAttribute('aria-selected', x.dataset.t === tab));
    for (const t of ['items', 'sk', 'skin', 'fx', 'mat', 'saved']) $('t-' + t).hidden = t !== tab;
    ({ items: drawItems, sk: drawSk, skin: drawSkin, fx: drawFx, mat: drawMat, saved: drawSaved })[tab]();
  }
  const pool = () => D.eq.filter(x => x.slot === slot && (slot !== 'W' || x.wt === b.w));
  const val = (x, k) => x.stats.reduce((t, s) => {
    if (s.a) return t + Math.max(s.a[0] === k ? s.a[1] : 0, s.b[0] === k ? s.b[1] : 0);
    return s.k === k ? t + (s.per != null ? s.per * b.lv : s.v) : t;
  }, 0);
  const hasK = (x, k) => x.stats.some(s => s.a ? s.a[0] === k || s.b[0] === k : s.k === k);
  const kName = k => label(k) + (k.endsWith('%') && ['技能增幅%', '移動速度%', '防禦穿透%'].includes(k) ? ' %' : '');

  function drawItems() {
    const P = pool(), keys = {};
    P.filter(x => flt.g.has(x.g)).forEach(x => x.stats.forEach(s => (s.a ? [s.a[0], s.b[0]] : [s.k]).forEach(k => keys[k] = (keys[k] || 0) + 1)));
    flt.s.forEach(k => { if (!keys[k]) flt.s.delete(k); });
    const ks = Object.keys(keys).sort((a, c) => keys[c] - keys[a]);
    $('slotTabs').innerHTML = E.SLOTS.map(([s, n]) => chip(s, s === 'W' ? n + '：' + D.wName[b.w] : n, s === slot)).join('');
    $('grades').innerHTML = E.GRADE_ORDER.map(g => chip(g, E.GRADES[g], flt.g.has(g))).join('');
    $('statF').innerHTML = ks.map(k => chip(k, kName(k), flt.s.has(k))).join('');
    const opts = [['cn', '此角色選擇率'], ['cw', '此角色勝率'], ['an', '全體選擇率'], ...ks.map(k => ['k:' + k, kName(k) + '（高→低）'])];
    if (!opts.some(o => o[0] === flt.sort)) flt.sort = 'cn';
    $('sort').innerHTML = opts.map(o => `<option value="${esc(o[0])}" ${o[0] === flt.sort ? 'selected' : ''}>${esc(o[1])}</option>`).join('');
    const q = $('q').value.trim().toLowerCase();
    const L = P.filter(x => flt.g.has(x.g) && [...flt.s].every(k => hasK(x, k)) && (!q || (x.n + E.strip(D.by[x.id].tooltip)).toLowerCase().includes(q)));
    const an = x => x.st ? x.st.n : 0, cn = x => cst[x.id] ? cst[x.id].n : 0;
    const key = { cn, cw: x => cst[x.id] && cst[x.id].share >= .01 ? cst[x.id].wr : -1, an }[flt.sort] || (x => val(x, flt.sort.slice(2)));
    L.sort((x, y) => key(y) - key(x) || cn(y) - cn(x) || an(y) - an(x) || y.id - x.id);
    $('count').textContent = `${L.length} 件`;
    $('list').innerHTML = L.map(x => {
      const s = cst[x.id];
      return `<button class="it ${b.it[slot] === x.id ? 'on' : ''}" data-id="${x.id}" data-g="${x.g}">${ico(x.g, x.img)}<b>${esc(x.n)}</b>
      <span class="st">${x.stats.map(s => esc((s.uniq ? '(獨有) ' : '') + s.txt)).join('、')}${x.fx.map(e => `<span class="fx">　${esc(e.n)}</span>`).join('')}</span>
      <span class="use">${s ? `選擇 ${pct(s.share)}　勝率 ${pct(s.wr)}　平均 #${(s.place / s.n).toFixed(1)}` : '此角色近 7 日無紀錄'}</span></button>`;
    }).join('') || '<p class="note">沒有符合條件的裝備，請減少篩選條件。</p>';
  }

  /* 技能 */
  const ctx = (x, t = tg) => ({ ...E.calc(D, x).x, thp: t.hp, tdef: t.def });
  const wid = () => D.charBy[b.c].weaponTypes.find(w => w.key === b.w).id;
  const skv = (r, d = 1) => f(r.v, r.pct ? 1 : r.v < 10 ? d : 0) + (r.pct ? '%' : '');
  const skd = (d, pct) => Math.abs(d) < .05 ? '<span class="sub">–</span>' : `<span class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${f(Math.abs(d), pct || Math.abs(d) < 10 ? 1 : 0)}${pct ? '%' : ''}</span>`;
  const cdOf = (s, x) => s.fixed ? s.cd : s.cd * 100 / (100 + x.cdr + (s.slot === 'R' ? x.ucdr : 0));
  function drawSk() {
    const L = D.sk.of(b.c, wid()), x = ctx(b), n = ctx({ ...b, it: {} }), o = cmp && cmp.c === b.c ? ctx(cmp) : null;
    if (!L.length) { $('t-sk').innerHTML = '<p class="note">技能資料暫時抓不到，稍後按右上角「更新資料」再試。</p>'; return; }
    $('t-sk').innerHTML = `<div class="tgt"><label>目標體力上限 <input type="number" id="tHp" min="0" step="100" value="${tg.hp || ''}" placeholder="不計"></label><label>目標防禦力 <input type="number" id="tDef" min="0" step="10" value="${tg.def || ''}" placeholder="不計"></label></div>
      <p class="note">「裝備增加」是和沒穿裝備相比的差。填目標體力後才會算進依目標體力的傷害；填防禦力後，傷害會扣掉減傷並計入防禦穿透。${D.sk.has ? '' : '<br><b>技能倍率暫時抓不到，目前只顯示說明。</b>'}</p>
      <div class="sks">${L.map(s => {
        const lv = Math.min(sl[s.id] || s.max, s.max), key = { T: '被動', D: '武器技能' }[s.slot] || s.slot;
        const cd = s.cd ? `<span class="sub">冷卻（1 級）${f(s.cd)} 秒${s.fixed ? '，固定' : cdOf(s, x) < s.cd ? ` → <b class="up">${f(cdOf(s, x))}</b> 秒` : ''}</span>` : '';
        return `<article class="skc"><header><img src="${esc(src(s.img))}" alt="" loading="lazy"><div><b>${esc(s.n)}</b><span class="key">${key}</span><br>${cd}</div>
          ${s.parts.length ? `<div class="chips lvs">${Array.from({ length: s.max }, (_, i) => `<button class="chip" data-sk="${s.id}" data-l="${i + 1}" aria-pressed="${lv === i + 1}">${i + 1}</button>`).join('')}</div>` : ''}</header>
          ${s.d ? `<p class="skd">${rich(s.d.replace(/<\/?i>/g, ''))}</p>` : ''}
          ${s.parts.length ? `<table class="skt"><tr><th></th><th>數值</th><th>裝備增加</th>${o ? '<th>比較</th>' : ''}</tr>${s.parts.map(p => {
            const r = K.evalEntry(p, lv, x), z = K.evalEntry(p, lv, n), q = o && K.evalEntry(p, lv, o);
            return `<tr><td>${esc(p.zh)}<small>${esc(r.text)}${r.skip.length ? `<br>未計入：${esc([...new Set(r.skip)].join('、'))}` : ''}</small></td><td>${skv(r)}</td><td>${skd(r.v - z.v, r.pct)}</td>${o ? `<td>${skd(r.v - q.v, r.pct)}</td>` : ''}</tr>`;
          }).join('')}</table>` : ''}</article>`;
      }).join('')}</div>`;
  }
  /* 換裝提示用：滿級 Q／W／E／R 的變化 */
  function skDiff(n) {
    const p = ctx(b, { hp: 0, def: 0 }), q = ctx(n, { hp: 0, def: 0 }), r = [];
    for (const s of D.sk.of(b.c, wid())) if (s.slot !== 'T') for (const e of s.parts.slice(0, 2)) { const u = K.evalEntry(e, s.max, p), v = K.evalEntry(e, s.max, q); if (Math.abs(u.v - v.v) >= .5) r.push(`<span>${s.slot} ${esc(e.zh)}</span>${skd(v.v - u.v, v.pct)}`); }
    return r.slice(0, 6).join('');
  }

  /* 造型 */
  function drawSkin() {
    const S = D.charBy[b.c].skins || [];
    $('t-skin').innerHTML = S.length ? `<p class="note">共 ${S.length} 款，點一下換成左上角的頭像，分享連結也會帶著。</p><div class="skins">${S.map((s, i) => `<button data-i="${i}" class="${i === b.k ? 'on' : ''}"><img src="${esc(src(s.imageUrl))}" alt="" loading="lazy"><span>${esc(s.name)}</span></button>`).join('')}</div>` : '<p class="note">沒有造型資料。</p>';
  }

  function drawFx() {
    const m = new Map();
    for (const [s] of E.SLOTS) { const e = D.eqBy[b.it[s]]; if (e) for (const x of e.fx) { if (!m.has(x.n)) m.set(x.n, []); m.get(x.n).push([e, x.d]); } }
    $('t-fx').innerHTML = m.size ? '<div class="fxl">' + [...m].map(([n, a]) => {
      const same = a.every(x => x[1] === a[0][1]);
      return `<div class="fxi"><span class="fxn">${esc(n)}</span>${a.length > 1 ? `　<span class="dn">${a.length} 件裝備都有同名效果</span>` : ''}
        ${(same ? [a[0]] : a).map(x => `<p>${rich(x[1])}</p>`).join('')}<p class="sub">${a.map(x => esc(x[0].n)).join('、')}</p></div>`;
    }).join('') + '</div>' : '<p class="note">目前的配裝沒有附帶特效的裝備。</p>';
  }

  function drawMat() {
    const M = E.materials(D, b, own), any = E.SLOTS.some(s => b.it[s[0]]);
    if (!any) { $('t-mat').innerHTML = '<p class="note">先在裝備庫選好裝備，這裡會列出基礎材料和最少要跑的區域。</p>'; return; }
    const R = E.routes(D, M.ground, ban), g = x => `<span class="g" data-g="${x.grade}">${esc(x.name)}</span>`;
    const card = m => `<div class="m">${ico(m.x.grade, m.x.imageUrl)}<span>${g(m.x)} ×${m.n}</span><span class="sub">${Object.entries(m.sp).sort((p, q) => q[1] - p[1]).map(([a, n]) => D.areaName[a] + (n > 1 ? ' ' + n : '')).join('、')}</span></div>`;
    const li = t => `<li>${g(D.by[t.id])}${t.kids.length ? `<ul class="tree">${t.kids.map(li).join('')}</ul>` : ''}</li>`;
    $('t-mat').innerHTML = `<label class="chk"><input type="checkbox" id="own" ${own ? 'checked' : ''}>起始武器已持有（扣掉一把基礎武器）</label>
      <h2>推薦區域組合</h2><p class="note">能湊齊所有定點材料的最少區域數，依可撿到的箱子數排序。沒有考慮區域相鄰、野怪與禁區時間，實際順序請自行調整。</p>
      ${R.list.map(r => `<div class="route">${r.map((s, i) => `<div><strong>${i + 1}. ${esc(D.areaName[s.a])}</strong>${s.got.map(x => esc(x.x.name) + (x.n > 1 ? '×' + x.n : '')).join('、')}</div>`).join('')}</div>`).join('') || '<p class="note">' + (M.ground.length ? '排除太多區域，或需要跑超過 6 區，找不到組合。' : '不需要定點材料。') + '</p>'}
      ${R.miss.length ? `<p class="dn">排除區域後拿不到：${R.miss.map(m => esc(m.x.name)).join('、')}</p>` : ''}
      <p class="note">點一下排除不想去的區域：</p><div class="chips" id="ban" style="margin-bottom:22px">${Object.entries(D.areaName).map(([i, n]) => chip(i, (ban.includes(+i) ? '✕ ' : '') + n, !ban.includes(+i))).join('')}</div>
      <h2>定點材料</h2><p class="note">區域後面的數字是該區會出現的箱子數。</p><div class="mat">${M.ground.map(card).join('')}</div>
      ${M.other.length ? `<h2>採集、狩獵與其他取得</h2><div class="mat">${M.other.map(card).join('')}</div>` : ''}
      ${M.special.length ? `<h2>特殊材料</h2><div class="mat">${M.special.map(card).join('')}</div>` : ''}
      <h2 style="margin-bottom:8px">合成樹</h2><div class="trees">${E.SLOTS.filter(s => b.it[s[0]]).map(s => `<div><ul class="tree" style="border:0;padding:0">${li(E.tree(D, b.it[s[0]]))}</ul></div>`).join('')}</div>`;
  }

  function drawSaved() {
    const A = readAll();
    $('t-saved').innerHTML = `<form class="svNew" id="svF"><input id="svN" maxlength="40" placeholder="配裝名稱（留空用角色＋武器）" aria-label="配裝名稱"><button class="btn main">儲存目前配裝</button></form>
      ${A.map((s, i) => { const x = dec64(s.h), c = D.charBy[x.c];
        return `<div class="sv" data-i="${i}"><span class="nm"><b>${esc(s.n)}</b><br><span class="sub">${esc(c.name)}・${esc(D.wName[x.w])}</span></span>
        <span class="icons">${E.SLOTS.map(p => { const e = D.eqBy[x.it[p[0]]]; return e ? `<span title="${esc(e.n)}">${ico(e.g, e.img)}</span>` : '<span class="ico">–</span>'; }).join('')}</span>
        <button class="btn" data-a="load">套用</button><button class="btn" data-a="cmp">當比較基準</button><button class="btn" data-a="del">刪除</button></div>`; }).join('') || '<p class="note">還沒有儲存的配裝。配裝存在這個瀏覽器裡，換裝置請用匯出或分享連結。</p>'}
      <p><button class="btn" id="exp">匯出 JSON</button> <button class="btn" id="imp">匯入 JSON</button><input type="file" id="impF" accept=".json,application/json" hidden></p>`;
  }

  /* ---------- 提示框（滑鼠） ---------- */
  const mouse = matchMedia('(hover:hover) and (pointer:fine)').matches;
  function showTip(el, ev) {
    const x = D.eqBy[el.dataset.id]; if (!x) return;
    let h = `<h3 class="g" data-g="${x.g}">${esc(x.n)}</h3><span class="sub">${E.GRADES[x.g]}</span><p>${x.stats.map(s => esc((s.uniq ? '(獨有) ' : '') + s.txt)).join('<br>')}</p>` + x.fx.map(e => `<p><span class="fxn">${esc(e.n)}</span><br>${rich(e.d)}</p>`).join('');
    if (el.classList.contains('it') && b.it[x.slot] !== x.id) {
      const n = clone(b); n.it[x.slot] = x.id;
      const p = E.calc(D, b).out, q = E.calc(D, n).out, cur = D.eqBy[b.it[x.slot]];
      const ks = [...new Set([...Object.keys(p), ...Object.keys(q)])].filter(k => Math.abs((q[k] || 0) - (p[k] || 0)) >= .005);
      if (ks.length) h += `<div class="cmp"><span class="sub">${cur ? '換掉 ' + esc(cur.n) : '裝上後'}</span><span></span>${ks.map(k => `<span>${esc(label(k))}</span>${delta((q[k] || 0) - (p[k] || 0), k)}`).join('')}</div>`;
      const sd = skDiff(n); if (sd) h += `<div class="cmp"><span class="sub">技能（滿級）</span><span></span>${sd}</div>`;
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
    if (mouse) {
      let cur = null;
      document.addEventListener('mouseover', ev => { const t = ev.target.closest('.it,.eq[data-id]'); if (t === cur) return; cur = t; t ? showTip(t, ev) : hideTip(); });
      document.addEventListener('mousemove', ev => { if (!$('tip').hidden) moveTip(ev); });
      addEventListener('scroll', () => { cur = null; hideTip(); }, true);
    }
    const on = (id, fn) => $(id).addEventListener('click', ev => { const t = ev.target.closest('[data-v]'); if (t) fn(t.dataset.v); });
    on('weapons', v => { b.w = v; fix(b); changed(); });
    on('adaptC', v => { b.ad = v; changed(); });
    on('slotTabs', v => { slot = v; flt.s.clear(); drawBuild(); drawItems(); });
    on('grades', v => { flt.g.has(v) ? flt.g.delete(v) : flt.g.add(v); drawItems(); });
    on('statF', v => { flt.s.has(v) ? flt.s.delete(v) : flt.s.add(v); drawItems(); });
    $('q').addEventListener('input', drawItems);
    $('sort').addEventListener('change', ev => { flt.sort = ev.target.value; drawItems(); });
    for (const k of ['lv', 'ml']) $(k).addEventListener('input', ev => { b[k] = +ev.target.value; changed(); });
    $('slots').addEventListener('click', ev => {
      const x = ev.target.closest('[data-x]'), s = ev.target.closest('[data-s]'); hideTip();
      if (x) { delete b.it[x.dataset.x]; changed(); }
      else if (s) { slot = s.dataset.s; tab = 'items'; flt.s.clear(); drawBuild(); drawTab(); if (innerWidth <= 980) $('tabs').scrollIntoView({ block: 'start' }); }
    });
    $('list').addEventListener('click', ev => { const t = ev.target.closest('.it'); if (!t) return; const id = +t.dataset.id; if (b.it[slot] === id) delete b.it[slot]; else b.it[slot] = id; hideTip(); changed(); });
    $('tabs').addEventListener('click', ev => { const t = ev.target.closest('[data-t]'); if (t) { tab = t.dataset.t; drawBuild(); drawTab(); } });
    const rec = by => { const r = E.recommend(D, b.c, b.w, by); if (!Object.keys(r).length) return toast('這個角色與武器近 7 日沒有統計資料'); b.it = r; changed(); };
    $('recPick').onclick = () => rec('pick'); $('recWin').onclick = () => rec('win');
    $('clear').onclick = () => { b.it = {}; changed(); };
    $('share').onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast('已複製連結'); } catch { prompt('複製這個連結', location.href); } };
    $('base').onclick = () => { cmp = clone(b); drawBuild(); if (tab === 'sk') drawSk(); toast('之後的變動會和目前配裝比較'); };
    $('baseX').onclick = () => { cmp = null; drawBuild(); if (tab === 'sk') drawSk(); };
    $('t-mat').addEventListener('change', ev => { if (ev.target.id === 'own') { own = ev.target.checked; drawMat(); } });
    $('t-mat').addEventListener('click', ev => { const t = ev.target.closest('#ban [data-v]'); if (t) { const v = +t.dataset.v; ban = ban.includes(v) ? ban.filter(x => x !== v) : [...ban, v]; drawMat(); } });
    $('t-sk').addEventListener('click', ev => { const t = ev.target.closest('[data-sk]'); if (t) { sl[t.dataset.sk] = +t.dataset.l; drawSk(); } });
    $('t-sk').addEventListener('change', ev => { if (ev.target.type === 'number') { tg[ev.target.id === 'tHp' ? 'hp' : 'def'] = Math.max(0, +ev.target.value || 0); drawSk(); } });
    $('t-skin').addEventListener('click', ev => { const t = ev.target.closest('[data-i]'); if (t) { b.k = +t.dataset.i; changed(); } });
    const S = $('t-saved');
    S.addEventListener('submit', ev => { ev.preventDefault(); const n = $('svN').value.trim() || D.charBy[b.c].name + ' ' + D.wName[b.w]; if (writeAll([{ n, h: enc(b) }, ...readAll()])) { drawSaved(); toast('已儲存'); } });
    S.addEventListener('click', ev => {
      const a = ev.target.dataset.a, i = a && +ev.target.closest('.sv').dataset.i, A = readAll();
      if (a === 'load') { b = dec64(A[i].h); changed(); }
      if (a === 'cmp') { cmp = dec64(A[i].h); drawBuild(); }
      if (a === 'del') { A.splice(i, 1); writeAll(A); drawSaved(); }
      if (ev.target.id === 'exp') { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([JSON.stringify(A, null, 1)], { type: 'application/json' })); l.download = 'er_builds.json'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5e3); }
      if (ev.target.id === 'imp') $('impF').click();
    });
    S.addEventListener('change', async ev => {
      if (ev.target.id !== 'impF' || !ev.target.files[0]) return;
      try {
        const n = JSON.parse(await ev.target.files[0].text()).filter(x => typeof x.n === 'string' && typeof x.h === 'string').map(x => ({ n: x.n, h: x.h }));
        const A = readAll(), k = new Set(A.map(x => x.n + x.h)); if (writeAll([...A, ...n.filter(x => !k.has(x.n + x.h))])) toast(`匯入 ${n.length} 筆`); drawSaved();
      } catch { toast('檔案格式不正確'); }
    });
    const drawChars = () => { const q = $('cq').value.trim().toLowerCase(); $('chars').innerHTML = D.chars.filter(c => !q || (c.name + c.key).toLowerCase().includes(q)).map(c => `<button data-c="${c.id}" class="${c.id === b.c ? 'on' : ''}"><img src="${esc(src(c.communityImageUrl))}" alt="" loading="lazy">${esc(c.name)}</button>`).join(''); };
    $('pickChar').onclick = $('charName').onclick = () => { $('cq').value = ''; drawChars(); $('dlg').showModal(); };
    $('cq').addEventListener('input', drawChars);
    $('dlgX').onclick = () => $('dlg').close();
    $('dlg').addEventListener('click', ev => { if (ev.target === $('dlg')) $('dlg').close(); });
    $('chars').addEventListener('click', ev => { const t = ev.target.closest('[data-c]'); if (t) { b.c = +t.dataset.c; b.k = 0; fix(b); $('dlg').close(); changed(); } });
    addEventListener('hashchange', () => { b = dec64(location.hash.slice(1)); changed(); });
  }
  let ready = false;
  async function start(force) {
    if (!await load(force)) return;
    if (!ready) { ready = true; b = dec64(location.hash.slice(1)); bind(); } else { fix(b); if (cmp) fix(cmp); toast(stale ? '連不上 DAK.GG，使用先前的資料' : '資料已更新'); }
    changed();
  }
  $('reload').onclick = () => start(true);
  start(false);
})();
