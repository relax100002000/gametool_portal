/* Dota 2 配裝器：資料整理與計算（不碰畫面） */
window.DOTA = (() => {
  /* 屬性公式（7.42）：每點力量 20 生命／0.1 回血、敏捷 1/6 護甲／1 攻速、智力 12 魔力／0.05 回魔／0.125% 魔抗；全能英雄每點屬性 0.45 攻擊 */
  const K = { hp: 20, hpr: .1, arm: 1 / 6, as: 1, mp: 12, mpr: .05, mr: .125, uni: .45, asMax: 700, asMin: 20, msMax: 550 };
  /* 英文標籤 → [鍵, 中文, 疊加方式]。sum 相加、mul 遞減相乘（1-(1-a)(1-b)）。「%」代表百分比版本 */
  const L = {
    'Strength': ['str', '力量'], 'Agility': ['agi', '敏捷'], 'Intelligence': ['int', '智力'], 'Intelligence%': ['intP', '智力 %'],
    'All Attributes': ['all', '全屬性'], 'Selected Attribute': ['sel', '所選屬性'], 'Primary Attribute': ['pri', '主屬性'],
    'Health': ['hp', '生命'], 'Max Health Increase': ['hp', '生命'], 'Health%': ['hpP', '生命 %'], 'Mana': ['mp', '魔力'], 'Max Mana': ['mp', '魔力'], 'Max Mana%': ['mpP', '魔力 %'],
    'Health Regeneration': ['hpr', '生命恢復'], 'Max Health Regen%': ['hprM', '最大生命恢復 %'], 'Mana Regeneration': ['mpr', '魔力恢復'], 'Mana Regen Amplification%': ['mprP', '魔力恢復增強'],
    'Armor': ['arm', '護甲'], 'Damage': ['dmg', '攻擊力'], 'Attack Damage': ['dmg', '攻擊力'], 'Base Attack Damage%': ['dmgP', '基礎攻擊力 %'],
    'Attack Speed': ['as', '攻擊速度'], 'Attack Speed%': ['asP', '攻擊速度 %'], 'Base Attack Time%': ['bat', '基礎攻擊間隔 %'],
    'Movement Speed': ['ms', '移動速度'], 'Move Speed': ['ms', '移動速度'], 'Movement Speed%': ['msP', '移動速度 %'],
    'Magic Resistance%': ['mr', '魔法抗性', 'mul'], 'Evasion%': ['eva', '閃避', 'mul'], 'Status Resistance%': ['sr', '狀態抗性', 'mul'], 'Slow Resistance%': ['slr', '緩速抗性', 'mul'],
    'Cooldown Reduction%': ['cdr', '冷卻縮減', 'mul'], 'Lifesteal%': ['ls', '吸血'], 'Spell Lifesteal%': ['sls', '技能吸血'], 'Spell Amplification%': ['amp', '技能增強'],
    'Health Restoration%': ['hra', '生命恢復增強'], 'Health Regen and Lifesteal Amp%': ['hra', '生命恢復增強'], 'Heal Amplification%': ['heal', '治療增強'],
    'Mana Cost/Mana Loss Reduction%': ['mcr', '魔耗降低', 'mul'], 'Manacost Reduction%': ['mcr', '魔耗降低', 'mul'],
    'Attack Range': ['ar', '攻擊距離'], 'Cast Range': ['cr', '施法距離'], 'Area of Effect': ['aoe', '作用範圍'], 'Night Vision': ['nv', '夜間視野'], 'Bonus Night Vision': ['nv', '夜間視野'],
    'Debuff Duration%': ['deb', '減益持續時間'], 'Cast Speed Bonus%': ['cs', '施法速度'], 'Knockback Resistance%': ['kb', '擊退抗性'], 'Magic Attack Damage': ['mad', '魔法攻擊傷害'], 'Magic Damage Attack': ['mad', '魔法攻擊傷害'],
    'Projectile Speed': ['ps', '彈道速度'], 'Attack Projectile Speed%': ['psP', '彈道速度 %'], 'Item Potency%': ['pot', '道具效力'], 'Artifact Potency%': ['pot', '道具效力'], 'Incoming Damage%': ['inc', '承受傷害'], 'Vision%': ['vis', '視野 %']
  };
  const NAME = {}, MUL = new Set(), PCT = new Set();
  for (const k in L) { NAME[L[k][0]] ||= L[k][1]; if (L[k][2]) MUL.add(L[k][0]); if (k.endsWith('%')) PCT.add(L[k][0]); }
  /* 官方註明不可疊加的能力：同一來源家族（該道具與其升級品）只取最高 */
  const FAM = { msP: ['yasha'], hra: ['sange'], slr: ['sange'], sr: ['sange'], amp: ['kaya'], mprP: ['kaya'], mcr: ['kaya'], ar: ['dragon_lance'], cr: ['aether_lens', 'dagon'], aoe: ['chasm_stone'] };

  /* 一條 attrib → {k, v[各級], melee/ranged} */
  function stat(a) {
    if (!a.display) return null;
    const m = a.display.replace(/\s+/g, ' ').trim().match(/^([+-]) ?\{value\}(%?) (.+?)(?: \((.+)\))?$/); if (!m) return null;
    const l = L[m[3] + m[2]]; if (!l) return null;
    const v = String(a.value).split('/').map(x => parseFloat(x)).map(x => m[1] === '-' ? -Math.abs(x) : x);
    if (v.some(x => !isFinite(x))) return null;
    const only = /^Melee (Only|Heroes)$/.test(m[4] || '') ? 'Melee' : /^Ranged (Only|Heroes)$/.test(m[4] || '') ? 'Ranged' : null;
    return { k: l[0], v, only };
  }
  const lvOf = k => +(k.match(/^dagon_(\d)$/) || [])[1] || 1;

  function build(raw, live) {
    const z = raw.zh, off = new Set(raw.off), src = { ...raw.items, ...(live.items || {}) }, items = {};
    for (const k in src) {
      const x = src[k]; if (!x.dname || /^(recipe_|river_painter)/.test(k)) continue;
      const Z = z.items[k] || {}, st = (x.attrib || []).map(stat).filter(Boolean);
      items[k] = { k, id: x.id, n: Z.n || x.dname, en: x.dname, cost: +x.cost || 0, q: x.qual || '', st, at: x.attrib || [], comp: (x.components || []).filter(c => c && !/^recipe_/.test(c)),
        boots: /pairs of boots/i.test(String(x.hint)) || k === 'enhancement_fleetfooted', cd: x.cd, mc: x.mc, z: Z, lv: lvOf(k) };
    }
    const kids = k => { const o = new Set(), w = q => (items[q] ? items[q].comp : []).forEach(c => { if (!o.has(c)) { o.add(c); w(c); } }); w(k); return o; };
    for (const k in items) { items[k].all = kids(k); items[k].fam = Object.keys(FAM).filter(s => FAM[s].some(f => k === f || items[k].all.has(f))); }
    for (let i = 2; i <= 5; i++) if (items['dagon_' + i]) items['dagon_' + i].n += ' ' + i;
    /* 中立道具分級與附魔 */
    const tiers = [], enh = {}, nt = live.neutral || raw.neutral;
    const parts = nt.slice(nt.indexOf('"neutral_tiers"')).split(/"(\d)"\s*\{\s*"start_time"/).slice(1);
    for (let i = 0; i < parts.length; i += 2) {
      const t = +parts[i], [a, b] = parts[i + 1].split('"enhancements"');
      tiers.push({ t, items: [...a.matchAll(/"item_(\w+)"/g)].map(m => m[1]).filter(k => items[k]) });
      for (const g of (b || '').matchAll(/"(global|strength|agility|intelligence|universal)"\s*\{([^}]*)\}/g))
        for (const m of g[2].matchAll(/"item_(\w+)"\s+"(\d)"/g)) if (items[m[1]]) (enh[m[1]] ||= []).push({ t, lv: +m[2], g: g[1] });
    }
    tiers.forEach(t => t.items.forEach(k => items[k].tier = t.t));
    const shop = Object.values(items).filter(x => x.cost > 0 && !off.has(x.k) && !x.tier && !/^enhancement_/.test(x.k) && (x.q || raw.items[x.k]));
    const heroes = {}, hs = { ...raw.heroes, ...(live.heroes || {}) };
    for (const id in hs) heroes[id] = { ...hs[id], n: (z.heroes[id] || {}).n || hs[id].localized_name, z: z.heroes[id] || { sc: [], sh: [] } };
    return { items, shop, tiers, enh, heroes, byId: Object.fromEntries(Object.values(items).map(x => [x.id, x])), rec: raw.recipes, patch: live.patch || raw.patch };
  }
  /* 某英雄某階中立道具能拿到的附魔 → {key: 等級} */
  function enhFor(D, h, t) {
    const g = { str: 'strength', agi: 'agility', int: 'intelligence', all: 'universal' }[h.primary_attr], o = {};
    for (const k in D.enh) for (const e of D.enh[k]) if (e.t === t && (e.g === 'global' || e.g === g)) o[k] = e.lv;
    return o;
  }

  /* b: {h, lv, ab(屬性強化), it[6], nt, en, sel(動力鞋), moon} */
  function calc(D, b) {
    const h = D.heroes[b.h], S = {}, M = {}, fam = {}; let boots = 0;
    const add = (k, v) => { if (MUL.has(k)) M[k] = 1 - (1 - (M[k] || 0)) * (1 - v / 100); else S[k] = (S[k] || 0) + v; };
    const use = (x, lv) => {
      for (const s of x.st) {
        if (s.only && s.only !== h.attack_type) continue;
        const v = s.v[Math.min(lv, s.v.length) - 1];
        if (x.boots && s.k === 'ms') { boots = Math.max(boots, v); continue; }
        if (x.fam.includes(s.k)) { fam[s.k] = Math.max(fam[s.k] || 0, v); continue; }
        add(s.k, v);
      }
    };
    b.it.forEach(k => { const x = D.items[k]; if (x) use(x, x.lv); });
    const nt = D.items[b.nt], en = D.items[b.en];
    if (nt) use(nt, 1);
    if (en) use(en, enhFor(D, h, nt ? nt.tier : 0)[b.en] || 1);
    for (const k in fam) add(k, fam[k]);
    add('ms', boots); if (b.moon) add('as', 60);
    const s = k => S[k] || 0, up = b.lv - 1, A = {}, pri = h.primary_attr;
    for (const a of ['str', 'agi', 'int']) A[a] = h['base_' + a] + h[a + '_gain'] * up + 2 * b.ab + s(a) + s('all') + (b.sel === a ? s('sel') : 0) + (pri === a ? s('pri') : 0) + (pri === 'all' ? s('pri') * .6 : 0);
    A.int *= 1 + s('intP') / 100;
    const hp = (h.base_health + A.str * K.hp + s('hp')) * (1 + s('hpP') / 100), mp = (h.base_mana + A.int * K.mp + s('mp')) * (1 + s('mpP') / 100);
    const arm = h.base_armor + A.agi * K.arm + s('arm'), mr = 100 * (1 - (1 - (h.base_mr + A.int * K.mr) / 100) * (1 - (M.mr || 0)));
    const base = (h.base_attack_min + h.base_attack_max) / 2 + (pri === 'all' ? (A.str + A.agi + A.int) * K.uni : A[pri]);
    const dmg = base * (1 + s('dmgP') / 100) + s('dmg');
    const as = Math.max(K.asMin, Math.min(K.asMax, (h.base_attack_time + A.agi * K.as + s('as')) * (1 + s('asP') / 100)));
    const aps = as / 100 / (h.attack_rate * (1 + s('bat') / 100));
    const red = .06 * arm / (1 + .06 * Math.abs(arm));
    const o = { str: A.str, agi: A.agi, int: A.int, hp, mp, hpr: (h.base_health_regen + A.str * K.hpr + s('hpr') + hp * s('hprM') / 100) * (1 + s('hra') / 100),
      mpr: (h.base_mana_regen + A.int * K.mpr + s('mpr')) * (1 + s('mprP') / 100), dmg, as, aps, dps: dmg * aps, arm, mr, ehp: hp / (1 - red), ehm: hp / (1 - mr / 100),
      ms: Math.min(K.msMax, (h.move_speed + s('ms')) * (1 + s('msP') / 100)), ar: h.attack_range + s('ar') };
    for (const k in M) if (k !== 'mr') o[k] = 100 * M[k];
    for (const k in S) if (!(k in o) && !['all', 'sel', 'pri', 'intP', 'hpP', 'mpP', 'hprM', 'mprP', 'dmgP', 'asP', 'bat', 'msP'].includes(k) && S[k]) o[k] = S[k];
    return { out: o, red: red * 100, hasSel: 'sel' in S, cost: b.it.reduce((t, k) => t + (D.items[k] ? D.items[k].cost : 0), 0) };
  }

  /* OpenDota 統計 → 各階段 [{x, n}] */
  function phases(D, pop) {
    return [['start_game_items', '出門裝'], ['early_game_items', '前期'], ['mid_game_items', '中期'], ['late_game_items', '後期']].map(([k, n]) =>
      ({ n, list: Object.entries(pop[k] || {}).map(([id, c]) => ({ x: D.byId[id], n: c })).filter(e => e.x).sort((a, b) => b.n - a.n) }));
  }
  const usage = ph => { const o = {}; ph.slice(1).forEach(p => p.list.forEach(e => o[e.x.k] = (o[e.x.k] || 0) + e.n)); return o; };
  /* 熱門六格：中後期成品由多到少，鞋子最多一雙，已被升級的配件不重複 */
  function recommend(D, ph) {
    const u = usage(ph), shop = new Set(D.shop.map(x => x.k)); let r = [];
    for (const k of Object.keys(u).sort((a, b) => u[b] - u[a])) {
      const x = D.items[k]; if (!shop.has(k) || x.q === 'consumable' || /^(aghanims_shard|ultimate_scepter_2|moon_shard)$/.test(k) || !(x.comp.length || /blink/.test(k)) || x.cost < 900) continue;
      if (r.some(q => D.items[q].all.has(k)) || (x.boots && r.some(q => D.items[q].boots && !x.all.has(q)))) continue;
      const i = r.findIndex(q => x.all.has(q)); if (i >= 0) { r[i] = k; r = r.filter((q, n) => n === i || !x.all.has(q)); } else if (r.length < 6) r.push(k);
    }
    return r;
  }
  /* 官方說明用了不存在的欄位名稱時的對應 */
  const ALIAS = { tooltip_illusion_duration: 'illusion_duration', bash_chance: 'bonus_chance', disarm_melee: 'disarm_duration' };
  function text(x) {
    const at = Object.fromEntries(x.at.map(a => [a.key.toLowerCase(), a.value])), v = Object.fromEntries(Object.entries(x.z.v || {}).map(([k, y]) => [k.toLowerCase(), y]));
    const f = s => s.replace(/%(\w+)%/g, (m, n) => { n = n.toLowerCase(); return String(at[n] ?? v[n] ?? at[ALIAS[n]] ?? ''); }).replace(/%%/g, '%').replace(/ {2,}/g, ' ');
    return { d: f(x.z.d || ''), nt: (x.z.nt || []).map(f) };
  }
  return { NAME, PCT, build, calc, enhFor, phases, usage, recommend, text, stat };
})();
