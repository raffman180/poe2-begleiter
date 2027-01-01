"""Baut app/data/price.json und app/data/price.bin: das eigene Rechenmodell fuer Preise seltener Items.

Aufruf:  python tools/build_price.py <stashsage-mobile-pack-x.y.z.zip>             baut alles neu
         python tools/build_price.py <zip> "Trap" "Boots"                          rechnet und misst nur diese, schreibt nichts
Braucht: Python 3.12, numpy, scikit-learn. Dauert ein paar Minuten.

Grundlage sind Angebotspreise, die das Projekt StashSage (MIT, Copyright (c) 2026 Budodude, github.com/rheinze08/StashSage)
gesammelt und als reine Zahlentabellen veroeffentlicht hat. Uebernommen werden nur Werte und Preis je Angebot,
nicht das Modell von StashSage. Gerechnet wird in Goettlichen Sphaeren zum Kurs des Sammeltages. Zu jedem Angebot laesst sich
erkennen, in welcher Waehrung es eingestellt war (listed). Das zaehlt, wenn sich die Kurse aendern: Wer 10 Chaossphaeren will, will
sie auch morgen. Wie oft in welcher Preislage welche Waehrung vorkommt, steht in price.json unter coins.

So wird gerechnet, wie es ein Haendler macht:
1. Wertkurven. Fuer jeden Wert eine eigene Kurve: Um wie viel macht er ein Item teurer? Mehr ist nie schlechter.
2. Fantasiepreise raus. Kosten mindestens drei Angebote, die in allem Wichtigen so gut sind, deutlich weniger, dann kauft dieses niemand.
   Das trifft zwei Drittel aller Angebote, bei Dolchen sogar vier von fuenf. Aus dem Rest entstehen die Kurven noch einmal.
3. Preise lernen. Drei Baummodelle lernen aus den uebrigen Angeboten, unter welchem Preis 20, 50 und 80 % davon liegen.
4. Nachsehen. Das Programm sucht in allen Angeboten die billigsten, die in allem Wichtigen mindestens so gut sind, wie auf der
   Handelsseite. Teurer als das dritte davon wird kein Item geschaetzt. Gespeichert werden nur Angebote, die dabei auftauchen koennen.

Gemessen wird an einer getrennten Haelfte der Angebote, die weder zum Lernen noch zum Nachsehen benutzt wurde:
trade  Typische Abweichung von dem, was eine Suche in der anderen Haelfte ergibt: dem dritten Angebot, das mindestens so gut ist.
typ    Typische Abweichung vom Preis eines einzelnen Angebots. Verkaeufer verlangen fuer Gleiches sehr Verschiedenes. Fantasiepreise zaehlen nicht.
near   So oft liegt die Schaetzung zwischen der Haelfte und dem Doppelten.
over   So oft haette man in der anderen Haelfte drei bessere Angebote gefunden, die deutlich billiger sind als die Schaetzung.
pair5  Von zwei Items, deren Preise mindestens fuenffach auseinanderliegen: Wie oft ist das teurere erkannt? Raten waere 50 %.
under  So viele Angebote liegen unter den drei Preisen (schnell weg, Wert, mit Geduld).
"""
import json, os, re, sys, time, warnings, zipfile
os.environ.setdefault('OMP_NUM_THREADS', '2')
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
warnings.filterwarnings('ignore')
if os.name == 'nt':  # nachrangig rechnen, damit das Spiel nicht ruckelt
    import ctypes
    ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x4000)

HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', 'app', 'data')
ARM = ['ar_only', 'ev_only', 'es_only', 'ar_ev_only', 'ar_es_only', 'ev_es_only', 'all_three']
SLOTS = {  # unsere Item-Art: Tabellen in der Datei
    'Body Armour': ['body_armour_' + a for a in ARM], 'Boots': ['boots_' + a for a in ARM], 'Gloves': ['gloves_' + a for a in ARM], 'Helmet': ['helmet_' + a for a in ARM], 'Focus': ['focus_' + a for a in ARM],
    'Shield': ['shield_ar_only', 'shield_ar_ev_only', 'shield_ar_es_only'], 'Buckler': ['buckler_ev_only'],  # shield_ev_only ist dieselbe Tabelle wie buckler_ev_only
    'Belt': ['belt'], 'Ring': ['ring'], 'Amulet': ['amulet'], 'Quiver': ['quiver'], 'Wand': ['wand'], 'Sceptre': ['sceptre'], 'Staff': ['staff'], 'Bow': ['bow'], 'Crossbow': ['crossbow'],
    'One Hand Mace': ['mace_one_hand_mace'], 'Two Hand Mace': ['mace_two_hand_mace'], 'One Hand Sword': ['sword_one_hand_sword'], 'Two Hand Sword': ['sword_two_hand_sword'],
    'Dagger': ['dagger'], 'Trap': ['trap'], 'Quarterstaff': ['quarterstaff'], 'Spear': ['spear'], 'Talisman': ['talisman'],
    'Ruby': ['ruby'], 'Emerald': ['emerald'], 'Sapphire': ['sapphire'], 'Diamond': ['diamond'],
    'Time-Lost Ruby': ['time-lost_ruby'], 'Time-Lost Emerald': ['time-lost_emerald'], 'Time-Lost Sapphire': ['time-lost_sapphire'], 'Time-Lost Diamond': ['time-lost_diamond'],
}
STAT = {'extra_sockets', 'crit_chance', 'skill_value', 'ar_norm', 'ev_norm', 'es_norm', 'block_norm'}
EXTRA = ['~ele', '~res', '~attr', '~mods']  # Summen, die das Programm genauso bildet
TREES = dict(loss='quantile', max_iter=250, learning_rate=.07, max_leaf_nodes=31, min_samples_leaf=25, l2_regularization=2, max_features=.4, random_state=1)
CURVES = dict(max_iter=300, learning_rate=.1, max_leaf_nodes=4, min_samples_leaf=30, l2_regularization=5, interaction_cst='no_interactions', random_state=1)
CUTS = (.2, .5, .8)
SALE = .25             # Der Preis zum Einstellen liegt so weit ueber dem guenstigen Fuenftel, 1 waere die Mitte. Angebote sind Wuensche, verkauft wird am billigen Ende
RANK = (1, 3, 10)      # Teurer als das soundsovielte bessere Angebot wird keiner der drei Preise
SEEN = np.log(1.15)    # Macht ein Wert das Item nicht mindestens 15 % teurer, spielt er beim Nachsehen keine Rolle
NEAR = .95             # So viel von einem Wert muss ein anderes Angebot haben, damit es als mindestens so gut gilt
FANTASY = np.log(.8)   # Kosten drei bessere hoechstens 80 % davon, ist es ein Fantasiepreis
COINS = range(-7, 5)   # Preislagen fuer die Waehrungen: 2 hoch so viel Goettliche
WEAK = .7              # Erkennt das Modell das teurere von zwei Items seltener, gibt es fuer die Item-Art keine Schaetzung
TESTS, HALF = 1500, 20000  # so viele Items werden geprueft, hoechstens so viele Angebote je Haelfte
ELE = ['#% to fire resistance', '#% to cold resistance', '#% to lightning resistance', '#% to all elemental resistances']; ATTR = ['# to strength', '# to dexterity', '# to intelligence', '# to all attributes']


def table(z, root, name):
    """Werte (wie im Spiel), Preis in Erhabenen Sphaeren, Namen der Werte und die Kurse, mit denen er umgerechnet wurde."""
    k = json.loads(z.read(f'{root}{name}/model.json'))['knn']; p = np.frombuffer(z.read(f'{root}{name}/prices.f32'), '<f4').astype(float); s = np.array(k['scale'], float)
    x = np.frombuffer(z.read(f'{root}{name}/knn.f32'), '<f4').reshape(len(p), -1) / np.array(k['sqrt_weights'], float) * np.where(s == 0, 1, s) + np.array(k['mean'], float)
    x = np.round(x, 2); x[np.abs(x) < .02] = 0; c = k['training_conversion_snapshot']
    return x, p, [re.sub(r'\s+', ' ', f).strip() for f in k['features']], c['conversions']


def snapshot(z):
    """Gemeinsame Kurse fuer alle Tabellen (jede wurde zu einer anderen Uhrzeit umgerechnet): Erhabene und Chaossphaeren je Goettliche, Datum, Liga."""
    s = [json.loads(z.read(n))['knn']['training_conversion_snapshot'] for n in z.namelist() if n.endswith('/model.json')]; v = [c['conversions'] for c in s]
    return round(float(np.median([a['divine'] for a in v])), 1), round(float(np.median([a['divine'] / a['chaos'] for a in v])), 1), max(c['captured_at'] for c in s)[:10], v[0]['league']


def listed(p, v, rate, chaos):
    """Preis in Goettlichen zu den gemeinsamen Kursen und die Waehrung des Angebots: 0 Erhabene, 1 Chaossphaeren, 2 Goettliche.
    Verkaeufer verlangen ganze Zahlen. Geteilt durch den richtigen Kurs kommt also eine glatte Zahl heraus."""
    d, c = p / v['divine'], p / v['chaos']; whole = lambda q: (q > .99) & (np.abs(q - np.round(q)) < 1e-6 * q + 1e-5); is_d, is_c, is_e = whole(d), whole(c), whole(p)
    return np.where(is_d, np.round(d), np.where(is_c, np.round(c) / chaos, np.where(is_e, np.round(p) / rate, d))), np.where(is_d, 2, np.where(is_c, 1, np.where(is_e, 0, 2))), float(np.mean(~(is_d | is_c | is_e)))


def load(z, root, names, rate, chaos):
    have = {n.split('/')[-2] for n in z.namelist() if n.endswith('/model.json')}; t = [table(z, root, n) for n in names if n in have]
    f = sorted({g for x in t for g in x[2]}); ix = {g: i for i, g in enumerate(f)}; xs = []
    for x, _, g, *_ in t:
        a = np.zeros((len(x), len(f)), np.float32); np.add.at(a.T, [ix[n] for n in g], x.T.astype(np.float32)); xs.append(a)
    with np.errstate(all='ignore'): price = [listed(a[1], a[3], rate, chaos) for a in t]; y = np.log(np.concatenate([a[0] for a in price]))
    x = np.vstack(xs); coin = np.concatenate([a[1] for a in price]); ok = np.isfinite(y); x, y, coin = x[ok], y[ok], coin[ok]; assert max(a[2] for a in price) < .01, 'Waehrung nicht erkannt'
    col = lambda n: x[:, ix[n]] if n in ix else np.zeros(len(x), np.float32)
    ele = col('#% to fire resistance') + col('#% to cold resistance') + col('#% to lightning resistance') + 3 * col('#% to all elemental resistances')
    mods = [i for i, n in enumerate(f) if n not in STAT and not n.startswith('dps_')]
    more = [ele, ele + col('#% to chaos resistance')]
    if 'dps_total' not in ix:  # bei Waffen mit Schaden machten diese zwei die Schaetzung nicht genauer, nur sprunghaft
        more += [col('# to strength') + col('# to dexterity') + col('# to intelligence') + 3 * col('# to all attributes'), (x[:, mods] != 0).sum(1)]
    x = np.column_stack([x, *more]).astype(np.float32)
    return x, y, f + EXTRA[:len(more)], coin


def free(n):
    """Hier ist mehr nicht immer besser: Abzuege, Schmiedezeichen und Beschraenkungen."""
    return n.startswith('-#') or 'reduced' in n or 'forgemark' in n or 'modifier allowed' in n or 'modifiers allowed' in n


class Curves:
    """Logarithmus des Preises = Grundpreis + je Wert eine Stufenkurve. Ein Wert, der fehlt, zaehlt null."""
    def __init__(o, x, y, f):
        weapon = 'dps_total' in f  # Elementarwiderstaende zaehlen zusammen, ausser bei Waffen auch die Attribute
        o.f = f; o.at = [i for i, n in enumerate(f) if n not in ELE and n not in ('~res', '~mods') and (weapon or n not in ATTR)]
        m = HistGradientBoostingRegressor(**CURVES, monotonic_cst=[0 if free(f[i]) else 1 for i in o.at]).fit(x[:, o.at], y)
        o.base = float(np.ravel(m._baseline_prediction)[0]); th = [set() for _ in o.at]; tr = []
        for (t,) in m._predictors:
            n = t.nodes
            if len(n) == 1:
                o.base += float(n['value'][0]); continue
            k = int(n['feature_idx'][0]); th[k] |= {float(a) for a in n['num_threshold'][n['is_leaf'] == 0]}; tr.append((k, n))
        o.cut = [np.array(sorted(a)) for a in th]; o.val = [np.zeros(len(a) + 1) for a in o.cut]
        for k, n in tr:  # alle Baeume eines Werts zu einer Kurve zusammenlegen
            for j, v in enumerate(np.append(o.cut[k], np.inf)):
                i = 0
                while not n['is_leaf'][i]: i = int(n['left'][i]) if v <= n['num_threshold'][i] else int(n['right'][i])
                o.val[k][j] += n['value'][i]
        for k in range(len(o.at)):
            z = float(o.val[k][np.searchsorted(o.cut[k], 0, 'left')]); o.val[k] = np.round(o.val[k] - z, 4); o.cut[k] = np.round(o.cut[k], 4); o.base += z
        o.base = round(o.base, 5)

    def effect(o, k, v): return o.val[k][np.searchsorted(o.cut[k], v, 'left')]
    def __call__(o, x): return o.base + sum(o.effect(k, x[:, i].astype(float)) for k, i in enumerate(o.at))


class Offers:
    """Alle Angebote nach Preis sortiert, jeder zaehlende Wert als Stufe von 1 bis 255 (0 = hat er nicht)."""
    def __init__(o, x, y, c):
        o.by = np.argsort(y, kind='stable'); o.p = y[o.by]; o.c = c; o.use = []; o.lev = []; o.code = []
        for k, i in enumerate(c.at):
            big = np.flatnonzero(c.val[k] >= SEEN); dps = c.f[i] == 'dps_total'
            if not dps and not len(big): continue
            low = 0. if dps or big[0] == 0 else NEAR * c.cut[k][big[0] - 1]; v = x[o.by, i].astype(float); v = np.where((v > 0) & (v >= low), v, 0); u = np.unique(v[v > 0])
            if not len(u): continue
            if len(u) > 255: u = np.unique(u[np.linspace(0, len(u) - 1, 255).astype(int)])
            o.use.append(k); o.lev.append(u); o.code.append(np.where(v > 0, np.maximum(1, np.searchsorted(u, v, 'right')), 0).astype(np.uint8))

    def need(o, a):
        """Was ein anderes Angebot mindestens haben muss. None, wenn es das nirgends gibt."""
        r = []
        for j, k in enumerate(o.use):
            i = o.c.at[k]; v = float(a[i])
            if not v > 0 or (o.c.f[i] != 'dps_total' and o.c.effect(k, v) < SEEN): continue
            n = int(np.searchsorted(o.lev[j], NEAR * v, 'left')) + 1
            if n > len(o.lev[j]): return None
            r.append((j, n))
        return r

    def scan(o, r, k, end, skip=-1):
        out = []; at = 0; step = 1500
        while at < end and len(out) < k:
            e = min(end, at + step); m = np.ones(e - at, bool)
            for j, n in r: m &= o.code[j][at:e] >= n
            out += [i for i in np.flatnonzero(m) + at if o.by[i] != skip][:k - len(out)]; at = e; step *= 3
        return out

    def cheap(o, a, k=10, skip=-1, upto=None):
        r = o.need(a); return [] if r is None else [float(o.p[i]) for i in o.scan(r, k, len(o.p) if upto is None else int(np.searchsorted(o.p, upto, 'right')), skip)]

    def fantasy(o, x, y): return np.array([len(o.cheap(x[i], 3, i, y[i] + FANTASY)) >= 3 for i in range(len(y))])

    def shrink(o):
        """Gibt es zehn billigere Angebote, die in allem mindestens gleich gut sind, taucht dieses nie auf."""
        ok = np.ones(len(o.p), bool); all_ = np.array(o.code) if o.code else np.zeros((0, len(o.p)), np.uint8)
        for i in range(len(o.p)): ok[i] = len(o.scan([(j, all_[j, i]) for j in np.flatnonzero(all_[:, i])], RANK[-1], i)) < RANK[-1]
        o.by, o.p, o.code = o.by[ok], o.p[ok], [c[ok] for c in o.code]; return o

    def pack(o):
        """Stufen, Preise, Zahl der Werte je Angebot, dann Wert und Stufe hintereinander."""
        m = np.array(o.code).T if o.code else np.zeros((len(o.p), 0), np.uint8); r, c = np.nonzero(m)
        return np.concatenate(o.lev or [[]]).astype('<f4'), np.round((o.p + 7) * 5000).clip(0, 65535).astype('<u2'), (m > 0).sum(1).astype(np.uint8), c.astype(np.uint8), m[r, c]


def learn(x, y, f):
    """Kurven, Angebote und die drei Baummodelle. Dazu, welche Angebote marktueblich sind."""
    c = Curves(x, y, f); ok = ~Offers(x, y, c).fantasy(x, y); c = Curves(x[ok], y[ok], f); o = Offers(x, y, c); ok = ~o.fantasy(x, y)
    up = [0 if free(n) or n == '~mods' else 1 for n in f] + [1]; z = np.column_stack([x, c(x).astype(np.float32)])[ok]
    return c, o, [HistGradientBoostingRegressor(**TREES, quantile=q, monotonic_cst=up).fit(z, y[ok]) for q in CUTS], ok


def three(c, o, ms, x):
    """Guenstige, mittlere und teure Angebote. Dazu, was die Modelle allein sagen, und die gefundenen Angebote."""
    z = np.column_stack([x, c(x).astype(np.float32)]); m = np.array([m.predict(z) for m in ms]); found = [o.cheap(a) for a in x]; top = np.array([[u[r - 1] if len(u) >= r else np.inf for u in found] for r in RANK])
    v = np.minimum(m, top); v[0] = np.minimum(v[0], v[1]); v[2] = np.maximum(v[2], v[1]); return v, m, found


def sale(m, found):
    """Der eine Preis, der auf der Karte steht: nahe am billigen Ende und nie ueber einem Angebot, das mindestens so gut ist."""
    low = np.minimum(m[0], m[1]); return np.minimum(low + SALE * (m[1] - low), [u[0] if u else np.inf for u in found])


def measure(x, y, f, fold):
    """Lernt aus der einen Haelfte und prueft an der anderen, mit einer eigenen Suche dort."""
    r = np.random.RandomState(3); pick = lambda i, n: i if len(i) <= n else r.choice(i, n, False)
    a = pick(np.flatnonzero(fold % 2 == 0), HALF); b = np.flatnonzero(fold % 2 == 1); t = pick(b, TESTS); b = np.concatenate([t, pick(np.setdiff1d(b, t), HALF - len(t))])
    c, o, ms, _ = learn(x[a], y[a], f); (lo, v, hi), m, found = three(c, o, ms, x[t]); s = sale(m, found); p = y[t]
    c = Curves(x[b], y[b], f); ok = ~Offers(x[b], y[b], c).fantasy(x[b], y[b]); o = Offers(x[b], y[b], Curves(x[b][ok], y[b][ok], f)); best = np.array([(o.cheap(x[i], 3, n) + [np.inf] * 3)[:3] for n, i in enumerate(t)]); first, best = best[:, 0], best[:, 2]
    ok = best > p + FANTASY; d = np.abs(v - p)[ok]; q = p[ok]; w = v[ok]; i, j = np.random.RandomState(5).randint(0, len(q), (2, 200000)); k = np.abs(q[i] - q[j]) >= np.log(5); hit = np.isfinite(best)
    if k.sum() < 200: return dict(n=len(y), pair5=0)  # fast nur Fantasiepreise, daraus laesst sich nichts lernen
    return dict(n=len(y), trade=round(float(np.exp(np.median(np.abs(v - best)[hit]))), 2), typ=round(float(np.exp(np.median(d))), 2), near=round(float(np.mean(d < np.log(2))), 3), over=round(float(np.mean(v > best + np.log(1.25))), 3), pair5=round(float(np.mean((w[i] > w[j])[k] == (q[i] > q[j])[k])), 3), under=[round(float(np.mean(q < u[ok] - .01)), 2) for u in (lo, v, hi)],
                sale=[round(float(np.mean(s[ok] < q - .01)), 3), round(float(np.mean(s > first + .05)), 3), round(float(np.mean(v > first + .05)), 3)])  # billiger als so viele aehnliche, trotzdem gab es etwas Gleichgutes billiger, dasselbe bei der Mitte


def trees(m):
    """Baeume hintereinander: Merkmal (255 = Blatt), Sprung nach rechts, Schwelle oder Wert."""
    fe, ri, va = [], [], []
    for (t,) in m._predictors:
        n = t.nodes; leaf = n['is_leaf'].astype(bool); at = np.arange(len(n)); assert (n['left'][~leaf] == at[~leaf] + 1).all()
        jump = np.where(leaf, 0, n['right'].astype(int) - at); assert jump.max() < 256 and len(n) < 256
        fe.append(np.where(leaf, 255, n['feature_idx']).astype(np.uint8)); ri.append(jump.astype(np.uint8)); va.append(np.where(leaf, n['value'], n['num_threshold']).astype('<f4'))
    return np.concatenate(fe), np.concatenate(ri), np.concatenate(va), [len(a) for a in fe], round(float(np.ravel(m._baseline_prediction)[0]), 5)


def one(job):
    path, slot, names, write, rate, chaos = job; t0 = time.time()
    with zipfile.ZipFile(path) as z:
        root = next(n for n in z.namelist() if n.endswith('/manifest.json')).rsplit('/', 1)[0] + '/'; x, y, f, coin = load(z, root, names, rate, chaos)
    assert len(f) < 254, slot
    # Gleiche Items (auch zu anderem Preis eingestellt) landen immer in derselben Haelfte
    r = np.ascontiguousarray(np.round(x, 1)); _, g = np.unique(r.view(np.dtype((np.void, r.dtype.itemsize * r.shape[1]))).ravel(), return_inverse=True); fold = np.random.RandomState(7).randint(0, 4, g.max() + 1)[g.ravel()]
    test = measure(x, y, f, fold)
    if not write or test['pair5'] < WEAK: return slot, test, time.time() - t0, None
    c, o, ms, ok = learn(x, y, f); n = len(y); test['junk'] = round(float(1 - ok.mean()), 3); at = np.round(y[ok] / np.log(2)).clip(COINS[0], COINS[-1]) - COINS[0]; coins = np.histogram2d(at, coin[ok], (np.arange(len(COINS) + 1) - .5, [-.5, .5, 1.5, 2.5]))[0]
    o.shrink(); take = np.random.RandomState(4).choice(n, 4, replace=False); v, m, found = three(c, o, ms, x[take])
    probe = [{'slot': slot, 'x': {f[i]: round(float(x[t, i]), 2) for i in np.flatnonzero(x[t])}, 'model': [round(float(a), 4) for a in m[:, j]], 'found': [round(a, 3) for a in found[j]], 'out': [round(float(a), 4) for a in v[:, j]]} for j, t in enumerate(take)]
    lev, price, count, col, code = o.pack(); t = [trees(a) for a in ms]
    block = b''.join([*(a[2].tobytes() for a in t), lev.tobytes(), price.tobytes(), *(a[0].tobytes() for a in t), *(a[1].tobytes() for a in t), count.tobytes(), col.tobytes(), code.tobytes()]); block += b'\0' * (-len(block) % 4)
    meta = {'f': f, 'test': test, 'm': [{'base': a[4], 'sizes': a[3]} for a in t], 'c': {'base': c.base, 'at': c.at, 'cut': [a.tolist() for a in c.cut], 'val': [a.tolist() for a in c.val]}, 'o': {'n': len(price), 'of': n, 'all': len(col), 'use': o.use, 'lev': [len(a) for a in o.lev]}, 'size': len(block)}
    return slot, test, time.time() - t0, (meta, block, coins, probe)


def main():
    path, *only = sys.argv[1:]; weak = []; blob = []; at = 0; meta = {}; probes = []; coins = 0
    with zipfile.ZipFile(path) as z: rate, chaos, when, league = snapshot(z)
    jobs = [(path, s, n, not only, rate, chaos) for s, n in SLOTS.items() if not only or s in only]
    jobs.sort(key=lambda j: j[1] not in ('Body Armour', 'Helmet', 'Gloves', 'Boots'))  # die grossen zuerst, dann sind am Ende alle zugleich fertig
    with ProcessPoolExecutor(10) as ex:
        for slot, test, sec, r in ex.map(one, jobs):
            print(f'{slot:18} {sec:4.0f}s', json.dumps(test), flush=True)
            if test['pair5'] < WEAK: weak.append(slot)
            if not r: continue
            m, block, n, probe = r; meta[slot] = {**m, 'pos': at}; blob.append(block); at += len(block); probes += probe; coins = coins + n
    if only: return
    w = lambda k: round(float(np.average([m['test'][k] for m in meta.values()], weights=[m['test']['n'] for m in meta.values()])), 3); part = np.round(coins / coins.sum(1, keepdims=True), 3)
    assert (np.abs(np.diff(part[:, :2], axis=0)).sum(1) < .95).all(), 'Waehrung wechselt zu schnell'  # sonst koennte ein teureres Item nach dem Umrechnen billiger sein
    info = {'date': when, 'league': league, 'rate': rate, 'chaos': chaos, 'coins': {'from': COINS[0], 'ex': part[:, 0].tolist(), 'chaos': part[:, 1].tolist()}, 'count': sum(m['test']['n'] for m in meta.values()), 'size': at, 'seen': round(float(SEEN), 5), 'near': NEAR, 'rank': RANK, 'sale': SALE, 'test': {k: w(k) for k in ('trade', 'typ', 'near', 'over', 'pair5', 'junk')} | {'sale': [round(float(np.average([m['test']['sale'][i] for m in meta.values()], weights=[m['test']['n'] for m in meta.values()])), 3) for i in range(3)]}, 'weak': weak, 'source': 'StashSage, github.com/rheinze08/StashSage', 'slots': {s: meta[s] for s in SLOTS if s in meta}}
    json.dump(info, open(os.path.join(DATA, 'price.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    open(os.path.join(DATA, 'price.bin'), 'wb').write(b''.join(blob))
    json.dump(probes, open(os.path.join(HERE, '..', 'test', 'preis-proben.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print({k: v for k, v in info.items() if k != 'slots'})


if __name__ == '__main__':
    main()
