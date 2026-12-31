/* 永恆輪迴配裝器：資料整理與計算（不碰畫面）
 * 資料來源 er.dakgg.io（DAK.GG），由 app.js 抓取後交給 build()。
 */
window.ER = (() => {
  const SLOTS = [['W', '武器'], ['Chest', '胸部'], ['Head', '頭部'], ['Arm', '手臂'], ['Leg', '腿部']];
  const GRADES = { Mythic: '神話', Legend: '傳說', Epic: '英雄', Rare: '稀有', Uncommon: '高級', Common: '一般' };
  const GRADE_ORDER = Object.keys(GRADES);
  const strip = s => s.replace(/<[^>]+>/g, '');
  const num = s => parseFloat(s);

  /* 說明文字 → 能力值清單＋特效。能力值一定在第二段，每行一項 */
  function parseTip(tip) {
    const secs = (tip || '').split('\n\n'), stats = [], fx = [];
    const lines = (secs[1] || '').split('\n').map(strip);
    let ok = false;
    for (const l of lines) {
      const uniq = /^\(獨有\)/.test(l), t = l.replace(/^\(獨有\)\s*/, '');
      let m = t.match(/^(.+?) \+([\d.]+)(%?) 或 (.+?) \+([\d.]+)(%?)$/);
      if (m) { stats.push({ a: [m[1] + m[3], num(m[2])], b: [m[4] + m[6], num(m[5])], txt: t }); ok = true; continue; }
      m = t.match(/^每級別(.+?) \+([\d.]+)~([\d.]+)(%?)$/);
      if (m) { stats.push({ k: m[1] + m[4], per: num(m[2]), uniq, txt: t }); ok = true; continue; }
      m = t.match(/^([^+]+?) \+([\d.]+)(%?)$/);
      if (m) { stats.push({ k: m[1] + m[3], v: num(m[2]), uniq, txt: t }); ok = true; }
    }
    for (const s of secs.slice(ok ? 2 : 1)) {
      const m = s.match(/^<b><color=[^>]+>(.+?)<\/color><\/b>\n?([\s\S]*)$/);
      if (m) fx.push({ n: m[1], d: m[2] });
    }
    return { stats, fx };
  }

  /* 原始資料 → 裝備、角色、統計 */
  function build(raw) {
    const items = raw.items.items, by = {};
    items.forEach(x => by[x.id] = x);
    const stat = {}, cw = {};        // stat[id] 全體；cw['角色-武器'][id]
    const snap = raw.stats && raw.stats.itemStatSnapshot;
    if (snap) for (const s of snap.itemStats) {
      stat[s.key] = { n: s.count, win: s.win, place: s.place };
      for (const c of s.characterWeaponStats || []) (cw[c.key.join('-')] ||= {})[s.key] = { n: c.count, win: c.win, place: c.place };
    }
    const areaName = {}, areaId = {};
    raw.areas.areas.forEach(a => { if (a.id <= 200) { areaName[a.id] = a.name; areaId[a.name] = a.id; } });

    const usedName = new Set(items.filter(x => stat[x.id]).map(x => x.name));
    const eq = items.filter(x => {
      if (x.type !== 'Weapon' && !SLOTS.some(s => s[0] === x.armorType)) return false;
      if (!/^(一般|高級|稀有|英雄|傳說|神話) \//.test(x.tooltip)) return false;            // 沒有中文說明＝已移除的舊道具
      if (stat[x.id]) return true;
      if (x.id >= 600000) return false;                                              // 其他模式專用
      if (snap && usedName.has(x.name)) return false;                                // 同名的停用版本
      return !(x.makeMaterial1 && !x.makeMaterials);                                 // 合成表已移除
    }).map(x => ({
      id: x.id, n: x.name, g: x.grade, slot: x.type === 'Weapon' ? 'W' : x.armorType, wt: x.weaponType || null,
      img: x.imageUrl, st: stat[x.id] || null, ...parseTip(x.tooltip)
    }));
    const eqBy = Object.fromEntries(eq.map(x => [x.id, x]));
    const wName = {}; raw.masteries.masteries.forEach(m => wName[m.key] = m.name);
    const chars = raw.characters.characters.slice().sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
    /* 每個區域有幾個箱子會出（說明文字裡的「碼頭(18)」） */
    const spawn = id => {
      const x = by[id], o = {};
      (x.spawnAreas || []).forEach(a => { if (areaName[a]) o[a] = 1; });
      const m = strip(x.tooltip || '').match(/發現場所 : ([^\n]+)/);
      if (m) for (const p of m[1].split(', ')) { const q = p.match(/^(.+)\((\d+)\)$/); if (q && o[areaId[q[1]]]) o[areaId[q[1]]] = +q[2]; }
      return o;
    };
    return { by, eq, eqBy, chars, charBy: Object.fromEntries(chars.map(c => [c.id, c])), wName, areaName, cw, spawn, meta: (raw.stats && raw.stats.meta) || {} };
  }

  /* 配裝 → 能力值。adapt: auto / ap / sa */
  function calc(D, b) {
    const c = D.charBy[b.c], lv = b.lv, up = lv - 1, sum = {}, uq = {}, adapt = [];
    const add = (k, v) => sum[k] = (sum[k] || 0) + v;
    const list = SLOTS.map(s => D.eqBy[b.it[s[0]]]).filter(Boolean);
    for (const x of list) for (const s of x.stats) {
      if (s.a) { adapt.push(s); continue; }
      const v = s.per != null ? s.per * lv : s.v;
      if (s.uniq) uq[s.k] = Math.max(uq[s.k] || 0, v); else add(s.k, v);
    }
    for (const k in uq) add(k, uq[k]);
    let mode = b.ad;
    if (mode === 'auto') mode = (sum['技能增幅'] || 0) > (sum['攻擊力'] || 0) * 2 ? 'sa' : 'ap';
    adapt.forEach(s => add(...(mode === 'sa' ? s.b : s.a)));
    const ms = {}, w = c.weaponTypes.find(x => x.key === b.w);
    ((c.masteryStats.find(m => m.type === (w && w.key)) || {}).options || []).forEach(o => ms[o.key] = o.value * b.ml);
    const S = k => sum[k] || 0, L = c.levelUpStat;
    const baseAp = c.attackPower + L.attackPower * up;
    const hp = c.maxHp + L.maxHp * up + S('體力上限'), def = c.defense + L.defense * up + S('防禦力');
    const cd = v => 100 * v / (100 + v);
    const saP = S('技能增幅%') + 100 * (ms.SkillAmpRatio || 0);
    const known = ['攻擊力', '技能增幅', '技能增幅%', '體力上限', '防禦力', '攻擊速度%', '普攻增幅%', '體力值再生%', '移動速度', '移動速度%', '冷卻縮減', '終極技能冷卻縮減', '戰術技能冷卻縮減', '暴擊率%'];
    const out = {
      '攻擊力': baseAp + S('攻擊力') + (ms.AttackPower || 0),
      '技能增幅': S('技能增幅') * (1 + saP / 100),
      '攻擊速度加成%': S('攻擊速度%') + 100 * (ms.AttackSpeedRatio || 0),
      '普攻增幅%': S('普攻增幅%') + 100 * (ms.IncreaseBasicAttackDamageRatio || 0),
      '暴擊率%': Math.min(100, S('暴擊率%')),
      '冷卻縮減': S('冷卻縮減'),
      '體力上限': hp, '防禦力': def, '有效體力': hp * (1 + def / 100),
      '體力再生': (c.hpRegen + L.hpRegen * up) * (1 + S('體力值再生%') / 100),
      '移動速度': (c.moveSpeed + S('移動速度')) * (1 + S('移動速度%') / 100)
    };
    for (const k of ['終極技能冷卻縮減', '戰術技能冷卻縮減']) if (S(k)) out[k] = S(k);
    for (const k in sum) if (!known.includes(k)) out[k] = sum[k];
    const x = { ap: out['攻擊力'], bap: out['攻擊力'] - baseAp, sa: out['技能增幅'], hp, bhp: S('體力上限'), def, crit: out['暴擊率%'], ba: out['普攻增幅%'], lv, pen: S('防禦穿透'), penP: S('防禦穿透%'), cdr: S('冷卻縮減'), ucdr: S('終極技能冷卻縮減') };   // 技能倍率用
    return { out, x, mode, hasAdapt: adapt.length > 0, saP, note: { '冷卻縮減': cd(S('冷卻縮減')), '防禦力': cd(def) } };
  }

  /* 某角色＋武器的各部位統計，share＝同部位占比 */
  function charStats(D, cid, wkey) {
    const c = D.charBy[cid], w = c && c.weaponTypes.find(x => x.key === wkey), src = w && D.cw[cid + '-' + w.id], o = {}, tot = {};
    if (!src) return o;
    for (const id in src) { const e = D.eqBy[id]; if (e && (e.slot !== 'W' || e.wt === wkey)) { o[id] = { ...src[id], slot: e.slot }; tot[e.slot] = (tot[e.slot] || 0) + src[id].n; } }
    for (const id in o) { o[id].share = o[id].n / tot[o[id].slot]; o[id].wr = o[id].win / o[id].n; }
    return o;
  }
  /* 推薦：pick＝選擇率最高；win＝同部位占比 5% 以上中勝率最高 */
  function recommend(D, cid, wkey, by) {
    const st = Object.entries(charStats(D, cid, wkey)), r = {};
    for (const [s] of SLOTS) {
      let a = st.filter(x => x[1].slot === s);
      if (by === 'win') a = a.filter(x => x[1].share >= .05);
      a.sort((x, y) => by === 'win' ? y[1].wr - x[1].wr : y[1].n - x[1].n);
      if (a[0]) r[s] = +a[0][0];
    }
    return r;
  }

  /* 合成樹；英雄級特殊材料不再往下拆 */
  function tree(D, id) {
    const x = D.by[id], stop = x.type === 'Misc' && x.grade === 'Epic';
    return { id, kids: !stop && x.makeMaterial1 && x.makeMaterial2 ? [tree(D, x.makeMaterial1), tree(D, x.makeMaterial2)] : [] };
  }
  /* 五件裝備的基礎材料總表 */
  function materials(D, b, ownStart) {
    const cnt = {}, walk = t => t.kids.length ? t.kids.forEach(walk) : cnt[t.id] = (cnt[t.id] || 0) + 1;
    SLOTS.forEach(s => { if (D.eqBy[b.it[s[0]]]) walk(tree(D, b.it[s[0]])); });
    if (ownStart) for (const id in cnt) { const x = D.by[id]; if (x.type === 'Weapon' && x.grade === 'Common' && x.weaponType === b.w) { if (!--cnt[id]) delete cnt[id]; break; } }
    const all = Object.keys(cnt).map(id => ({ id: +id, n: cnt[id], x: D.by[id], sp: D.spawn(id) }));
    const has = m => Object.keys(m.sp).length > 0;
    return { ground: all.filter(has), other: all.filter(m => !has(m) && m.x.grade !== 'Epic'), special: all.filter(m => !has(m) && m.x.grade === 'Epic') };
  }
  /* 能湊齊所有定點材料的最少區域組合（列舉，最多 6 區），同區數比箱子數 */
  function routes(D, ground, ban = []) {
    const A = Object.keys(D.areaName).map(Number).filter(a => !ban.includes(a));
    if (!ground.length) return { list: [], miss: [] };
    const mask = A.map(a => ground.reduce((m, g, i) => g.sp[a] ? m | (1n << BigInt(i)) : m, 0n));
    const reach = mask.reduce((x, y) => x | y, 0n), miss = ground.filter((g, i) => !(reach >> BigInt(i) & 1n)), res = [];
    if (!reach) return { list: [], miss };
    for (let k = 1; k <= 6 && !res.length; k++) (function go(s, left, m, pick) {
      if (m === reach) { res.push(pick); return; }
      if (!left) return;
      for (let i = s; i <= A.length - left; i++) if (mask[i] & ~m) go(i + 1, left - 1, m | mask[i], [...pick, A[i]]);
    })(0, k, 0n, []);
    const score = p => ground.reduce((t, g) => t + Math.min(30, p.reduce((q, a) => q + (g.sp[a] || 0), 0)) / g.n, 0);
    const list = res.map(p => ({ p, s: score(p) })).sort((a, b) => b.s - a.s).slice(0, 6).map(({ p }) => {
      const left = new Set(ground), steps = [];           // 先去能撿最多種的區域
      let rest = [...p];
      while (rest.length) {
        rest.sort((a, b) => ground.filter(g => left.has(g) && g.sp[b]).length - ground.filter(g => left.has(g) && g.sp[a]).length);
        const a = rest.shift(), got = ground.filter(g => left.has(g) && g.sp[a]);
        got.forEach(g => left.delete(g)); steps.push({ a, got });
      }
      return steps;
    });
    return { list, miss };
  }
  return { SLOTS, GRADES, GRADE_ORDER, strip, parseTip, build, calc, charStats, recommend, tree, materials, routes };
})();
