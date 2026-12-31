/* 更新內建備份：在已上線的配裝器頁面按 F12 → Console 貼上執行，按下畫面左上角的按鈕，
 * 把下載到的 snapshot.js 覆蓋到 er/data/snapshot.js。 */
(async () => {
  const A = 'https://er.dakgg.io/api/v1/', g = async u => { const r = await fetch(A + u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
  const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const [items, characters, masteries, areas, stats, skills] = await Promise.all(['data/items?hl=zh_TW', 'data/characters?hl=zh_TW', 'data/masteries?hl=zh_TW', 'data/areas?hl=zh_TW', 'item-stats?dt=7', 'data/skills?hl=zh_TW'].map(g));
  const n = ['key', 'count', 'win', 'place'];
  const S = {
    items: { items: items.items.filter(x => ['Weapon', 'Armor', 'Misc'].includes(x.type)).map(x => pick(x, ['id', 'name', 'tooltip', 'imageUrl', 'type', 'grade', 'weaponType', 'armorType', 'makeMaterial1', 'makeMaterial2', 'makeMaterials', 'spawnAreas'])) },
    characters: { characters: characters.characters.map(x => ({ ...pick(x, ['id', 'key', 'name', 'imageUrl', 'communityImageUrl', 'maxHp', 'attackPower', 'defense', 'hpRegen', 'moveSpeed', 'levelUpStat', 'weaponTypes', 'masteryStats']), skins: (x.skins || []).map(s => pick(s, ['name', 'grade', 'imageUrl'])) })) },
    masteries, areas,
    skills: { skills: skills.skills.map(x => pick(x, ['id', 'name', 'slot', 'maxLevel', 'tooltip', 'imageUrl', 'characterId', 'characterIds', 'weaponTypeId'])) },
    stats: { meta: stats.meta, itemStatSnapshot: { itemStats: stats.itemStatSnapshot.itemStats.map(x => ({ ...pick(x, n), characterWeaponStats: (x.characterWeaponStats || []).map(c => pick(c, n)) })) } }
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['window.ER_SNAPSHOT=' + JSON.stringify(S) + ';\n'], { type: 'text/javascript' }));
  a.download = 'snapshot.js'; a.textContent = '下載 snapshot.js';
  a.style.cssText = 'position:fixed;left:0;top:0;z-index:99;padding:20px 40px;background:#58c9b9;color:#000;font-size:20px';
  document.body.append(a);
})();
