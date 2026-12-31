/* 更新繁中文字：開 https://www.dota2.com/items → F12 → Console 貼上執行（約 1 分鐘），
 * 按左上角按鈕下載 dota_zh.json，覆蓋到 dota2/tools/，再執行 python tools/build.py。 */
(async () => {
  const j = async u => (await fetch('https://www.dota2.com/datafeed/' + u + (u.includes('?') ? '&' : '?') + 'language=tchinese')).json();
  const batch = async (a, f) => { for (let i = 0; i < a.length; i += 8) await Promise.all(a.slice(i, i + 8).map(f)); };
  const num = n => +(+n).toFixed(3), Z = { items: {}, heroes: {} };
  const plain = s => (s || '').replace(/<br\s*\/?>/g, '\n').replace(/<\/h1>/g, '\n').replace(/<h1>/g, '\n## ').replace(/<[^>]+>/g, '').replace(/\r/g, '').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{2,}/g, '\n').trim();
  const trim = a => { a = (a || []).map(num); return a.every(x => x === a[0]) ? a.slice(0, 1) : a; };
  const sv = (d, n) => d.special_values.find(s => s.name.toLowerCase() === n.toLowerCase());
  const its = (await j('itemlist')).result.data.itemabilities.filter(x => !/^item_recipe/.test(x.name) && x.name_loc);
  await batch(its, async x => {
    const d = (await j('itemdata?item_id=' + x.id)).result?.data?.items?.[0]; if (!d) return;
    const o = { n: x.name_loc }, desc = plain(d.desc_loc), nt = (d.notes_loc || []).map(plain).filter(Boolean), v = {};
    if (x.neutral_item_tier >= 0) o.t = x.neutral_item_tier + 1;
    if (desc) o.d = desc; if (nt.length) o.nt = nt;
    for (const m of (desc + nt.join()).matchAll(/%(\w+)%/g)) { const s = sv(d, m[1]); if (s) v[m[1]] = s.values_float.map(num).join(' / '); }
    if (Object.keys(v).length) o.v = v;
    Z.items[x.name.slice(5)] = o;
  });
  const fill = (t, a, w) => plain(t).replace(/%(\w+)%/g, (m, n) => { const s = sv(a, n); if (!s) return n === 'abilitycooldown' ? a.cooldowns.join(' / ') : ''; return [...new Set((s[w]?.length ? s[w] : s.values_float).map(num))].join(' / '); }).replace(/%%/g, '%');
  await batch((await j('herolist')).result.data.heroes, async h => {
    const H = (await j('herodata?hero_id=' + h.id)).result.data.heroes[0], o = { n: h.name_loc, sc: [], sh: [] };
    for (const a of H.abilities) for (const [k, w, own] of [['sc', 'scepter', a.ability_is_granted_by_scepter], ['sh', 'shard', a.ability_is_granted_by_shard]]) {
      if (own) o[k].push([a.name_loc, fill(a.desc_loc, a, 'values_' + w), 1]); else if (a[w + '_loc']) o[k].push([a.name_loc, fill(a[w + '_loc'], a, 'values_' + w)]);
    }
    /* 技能：v = [[欄位, 繁中標題, 是否百分比, 各級數值…]]，p = 說明文字用到但沒有標題的欄位 */
    o.ab = H.abilities.filter(a => a.name_loc).map(a => {
      const d = plain(a.desc_loc), nt = (a.notes_loc || []).map(plain).filter(Boolean), used = new Set([...(d + nt.join()).matchAll(/%(\w+)%/g)].map(m => m[1].toLowerCase()));
      const x = { k: a.name, n: a.name_loc, d, dt: a.damage, cd: trim(a.cooldowns), mc: trim(a.mana_costs), cr: trim(a.cast_ranges) };
      x.v = a.special_values.filter(s => s.heading_loc).map(s => [s.name, plain(s.heading_loc), s.is_percentage ? 1 : 0, ...trim(s.values_float)]);
      const p = {}; a.special_values.forEach(s => { if (!s.heading_loc && used.has(s.name.toLowerCase())) p[s.name.toLowerCase()] = trim(s.values_float).join(' / '); });
      if (Object.keys(p).length) x.p = p; if (nt.length) x.nt = nt;
      if (a.ability_is_innate) x.in = 1; if (a.type === 1) x.u = 1; if (a.ability_is_granted_by_scepter) x.g = 1; if (a.ability_is_granted_by_shard) x.g = 2;
      return x;
    });
    o.tal = H.talents.map(t => t.name_loc.replace(/\{s:(\w+)\}/g, (m, n) => {
      const own = sv(t, n); if (own) return trim(own.values_float).join(' / ');
      for (const a of H.abilities) for (const s of a.special_values) for (const b of s.bonuses || []) if (b.name === t.name && (n === 'value' || n.toLowerCase() === 'bonus_' + s.name.toLowerCase())) return String(num(Math.abs(b.value)));
      return '?';
    }));
    Z.heroes[h.id] = o;
  });
  const b = document.createElement('a');
  b.href = URL.createObjectURL(new Blob([JSON.stringify(Z)], { type: 'application/json' })); b.download = 'dota_zh.json'; b.textContent = '下載 dota_zh.json';
  b.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;padding:20px 40px;background:#58c9b9;color:#000;font-size:20px';
  document.body.append(b);
})();
