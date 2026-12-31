"""產生 dota2/data/dota.js（內建資料）。用法：python tools/build.py

數值來自 odota/dotaconstants，商店／停用狀態與中立道具分級來自 SteamDatabase/GameTracking-Dota2，
繁中文字來自 tools/dota_zh.json（由 tools/export_zh_console.js 在 dota2.com 匯出）。
"""
import json, re, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
OD = 'https://raw.githubusercontent.com/odota/dotaconstants/master/build/'
GT = 'https://raw.githubusercontent.com/SteamDatabase/GameTracking-Dota2/master/game/dota/pak01_dir/scripts/npc/'


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read().decode('utf-8', 'replace')


items, heroes, patch = (json.loads(get(OD + f + '.json')) for f in ('items', 'heroes', 'patch'))
kv = get(GT + 'items.txt')
flags = {m[1]: m[2] for m in re.finditer(r'^\t"item_(\w+)"\s*\n\t\{(.*?)^\t\}', kv, re.S | re.M)}
off = [k for k, b in flags.items() if re.search(r'"IsObsolete"\s+"1"|"ItemPurchasable"\s+"0"', b)]
off += [k for k in items if k not in flags]


def parse_kv(t):
    """Valve KeyValues → dict"""
    tok, i = re.findall(r'"((?:[^"\\]|\\.)*)"|([{}])', re.sub(r'//[^\n]*', '', t)), 0

    def block():
        nonlocal i
        o = {}
        while i + 1 < len(tok):
            k, end = tok[i]
            i += 1
            if end:
                return o
            v, brace = tok[i]
            i += 1
            if brace == '{':
                v = block()
                if isinstance(o.get(k), dict):
                    v = {**o[k], **v}
            o[k] = v
        return o
    return block()


def abilities(d, out):
    for k, v in d.items():
        if isinstance(v, dict):
            if 'AbilityValues' in v:
                out[k] = v
            else:
                abilities(v, out)
    return out


NOT_SPELL = re.compile(r'pct|percent|attack|illusion|incoming|outgoing|penalty|reduction|resist|absorb|block|threshold|duration|cooldown|radius|interval|crit|stack_cap|instances|count')


def flags(ab, kv):
    """哪些數值吃技能增強 (d)、哪些吃作用範圍加成 (a)"""
    out = {}
    for name, head, pct, *_ in ab['v']:
        v = kv.get('AbilityValues', {}).get(name)
        v = v if isinstance(v, dict) else {}
        if v.get('affected_by_aoe_increase') == '1':
            out[name] = 'a'
        elif v.get('CalculateSpellDamageTooltip') == '1' and not pct:
            out[name] = 'd'
        elif (v.get('CalculateSpellDamageTooltip') != '0' and not pct and ab['dt'] in (2, 4) and '傷害' in head and '%' not in head
              and v.get('DamageTypeTooltip') not in ('DAMAGE_TYPE_NONE', 'DAMAGE_TYPE_PHYSICAL')
              and re.search(r'damage|dmg|dps|burn|nuke', name) and not NOT_SPELL.search(name)):
            out[name] = 'd'
    return out


IK = ('id', 'dname', 'qual', 'cost', 'attrib', 'components', 'hint', 'cd', 'mc')
HK = ('id', 'name', 'localized_name', 'primary_attr', 'attack_type', 'base_health', 'base_health_regen', 'base_mana', 'base_mana_regen',
      'base_armor', 'base_mr', 'base_attack_min', 'base_attack_max', 'base_str', 'base_agi', 'base_int', 'str_gain', 'agi_gain', 'int_gain',
      'attack_range', 'attack_rate', 'base_attack_time', 'move_speed')
zh = json.loads((HERE / 'dota_zh.json').read_text('utf-8'))
missing = []
for hid, h in zh['heroes'].items():
    kvs = abilities(parse_kv(get(GT + 'heroes/' + heroes[hid]['name'] + '.txt')), {})
    for a in h['ab']:
        if a['k'] not in kvs:
            missing.append(a['k'])
        f = flags(a, kvs.get(a['k'], {}))
        if f:
            a['f'] = f
print('no KV:', missing)
out = {
    'items': {k: {f: v[f] for f in IK if v.get(f)} for k, v in items.items() if v.get('dname') and not k.startswith(('recipe_', 'river_painter'))},
    'recipes': {k[7:]: v['cost'] for k, v in items.items() if k.startswith('recipe_') and v.get('cost')},
    'heroes': {k: {f: v[f] for f in HK if f in v} for k, v in heroes.items()},
    'neutral': re.sub(r'\s+', ' ', get(GT + 'neutral_items.txt')),
    'off': sorted(set(off) & set(items)), 'zh': zh, 'patch': patch[-1]['name'],
}
p = HERE.parent / 'data' / 'dota.js'
p.write_text('window.DOTA_DATA=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n', 'utf-8')
print(p, p.stat().st_size, 'bytes, patch', out['patch'])
