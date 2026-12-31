/* Dota 2 配裝器：技能數值（不碰畫面） */
window.DOTASkill = (() => {
  /* 依屬性換算的數值：技能.欄位 → [屬性, 中文, 是否為技能傷害]；欄位是百分比時先除以 100 */
  const SCALE = {
    'morphling_adaptive_strike_agi.damage_min': ['agi', '敏捷', 1], 'morphling_adaptive_strike_agi.damage_max': ['agi', '敏捷', 1], 'pudge_dismember.strength_damage': ['str', '力量', 1],
    'sven_wrath_of_god.bonus_damage_per_str': ['str', '力量'], 'riki_innate_backstab.damage_multiplier': ['agi', '敏捷'], 'spirit_breaker_greater_bash.damage': ['ms', '移動速度', 1],
    'silencer_glaives_of_wisdom.intellect_damage_pct': ['int', '智力'], 'obsidian_destroyer_arcane_orb.mana_pool_damage_pct': ['mp', '魔力'],
    'ogre_magi_dumb_luck.mana_per_str': ['str', '力量'], 'ogre_magi_dumb_luck.mana_regen_per_str': ['str', '力量'], 'centaur_double_edge.strength_damage': ['str', '力量', 1], 'centaur_return.return_damage_str': ['str', '力量'],
    'centaur_stampede.strength_damage': ['str', '力量', 1], 'skywrath_mage_arcane_bolt.int_multiplier': ['int', '智力', 1], 'morphling_ebb_and_flow.attack_range_per_agi': ['agi', '敏捷'], 'morphling_ebb_and_flow.move_speed_per_agi': ['agi', '敏捷'], 'morphling_ebb_and_flow.cast_range_per_str': ['str', '力量']
  };
  const at = (a, l) => a[Math.min(l, a.length) - 1];

  /* 遊戲檔（Valve KeyValues）→ {技能: {欄位: [各級數值]}}，用來覆蓋內建數值 */
  function parseKV(t) {
    const tok = [...t.replace(/\/\/[^\n]*/g, '').matchAll(/"((?:[^"\\]|\\.)*)"|([{}])/g)], out = {}; let i = 0;
    const nums = s => { const a = String(s).trim().split(/\s+/).map(Number); return a.length && a.every(isFinite) ? (a.every(x => x === a[0]) ? [a[0]] : a) : null; };
    (function block(name) {
      const o = {};
      while (i + 1 < tok.length) {
        if (tok[i][2]) { i++; break; }
        const k = tok[i++][1], v = tok[i++];
        o[k] = v[2] === '{' ? block(k) : v[1];
      }
      if (o.AbilityValues && typeof o.AbilityValues === 'object') {
        const r = out[name] = {}, src = { ...o, ...o.AbilityValues };
        for (const k in src) { const x = src[k], y = nums(x && typeof x === 'object' ? x.value : x); if (y) r[k] = y; }
      }
      return o;
    })('');
    return out;
  }

  /* 英雄的技能清單；kv 有值時以遊戲檔最新數值為準 */
  function list(h, kv) {
    return (h.z.ab || []).map(a => {
      const K = (kv && kv[a.k]) || {}, pick = (n, d) => K[n] || d;
      const v = a.v.map(([n, t, pct, ...x]) => ({ n, t: t.replace(/[：:]\s*$/, ''), pct, x: pick(n, x), f: (a.f || {})[n], sc: SCALE[a.k + '.' + n] })).filter(e => e.x.some(q => q));
      const cd = pick('AbilityCooldown', a.cd), mc = pick('AbilityManaCost', a.mc), cr = pick('AbilityCastRange', a.cr);
      const vals = Object.fromEntries(Object.entries(a.p || {}).concat(a.v.map(([n, , , ...x]) => [n.toLowerCase(), x.join(' / ')]), Object.entries(K).map(([n, x]) => [n.toLowerCase(), x.join(' / ')])));
      const fill = s => s.replace(/%(\w+)%/g, (m, n) => vals[n.toLowerCase()] ?? '').replace(/%%/g, '%').replace(/ {2,}/g, ' ');
      return { k: a.k, n: a.n, d: fill(a.d), nt: (a.nt || []).map(fill), dt: a.dt, u: a.u, in: a.in, g: a.g, v, cd, mc, cr, max: Math.max(1, cd.length, mc.length, cr.length, ...v.map(e => e.x.length)) };
    });
  }
  /* 各項目在某等級、某配裝（core.calc().out）下的數值。mr＝目標魔抗 % */
  function rows(a, l, o, mr = 0) {
    const amp = 1 + (o.amp || 0) / 100, hit = a.dt === 2 ? 1 - mr / 100 : 1, r = [];
    for (const e of a.v) {
      let v = at(e.x, l), why = '';
      if (e.f === 'd') { v *= amp * hit; why = '技能傷害'; } else if (e.f === 'a') { v += o.aoe || 0; why = '範圍'; }
      r.push({ t: e.t, base: e.x, pct: e.pct, v, why });
      if (e.sc) { const [k, n, dmg] = e.sc, q = at(e.x, l) * (e.pct ? .01 : 1) * o[k]; r.push({ t: `└ 換算（${n} ${Math.round(o[k])}）`, base: [], v: dmg ? q * amp * hit : q, why: dmg ? '技能傷害' : '' }); }
    }
    if (at(a.cd, l) > 0) r.push({ t: '冷卻時間（秒）', base: a.cd, v: at(a.cd, l) * (1 - (o.cdr || 0) / 100), low: 1 });
    if (at(a.mc, l) > 0) r.push({ t: '魔力消耗', base: a.mc, v: at(a.mc, l) * (1 - (o.mcr || 0) / 100), low: 1 });
    const cr = at(a.cr, l); if (cr > 0 && cr < 5000) r.push({ t: '施法距離', base: a.cr, v: cr + (o.cr || 0) });
    return r;
  }
  return { parseKV, list, rows };
})();
