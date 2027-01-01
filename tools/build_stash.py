"""Baut die Vorlagen fuer den Truhenwert: app/data/truhe.json.gz und app/data/truhe-bilder.json.gz.

Aufruf: python -I tools/build_stash.py <ordner mit windows.json.gz und items.json.gz>
Quelle: https://github.com/mirodrigom/poeden-overlay, Ordner main/data (MIT, siehe FREMDE-INHALTE.md).
Die Bilder darin gehoeren Grinding Gear Games. Beide Dateien bleiben deshalb auf diesem PC und kommen nicht auf GitHub.
"""
import gzip, json, os, sys

src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'data')
get = lambda n: json.loads(gzip.open(os.path.join(src, n)).read())
def put(name, data):
    with open(os.path.join(out, name), 'wb') as f:
        f.write(gzip.compress(json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf8'), 9, mtime=0))
    print(name, os.path.getsize(os.path.join(out, name)) // 1024, 'KB')

w, i = get('windows.json.gz'), get('items.json.gz')
put('truhe.json.gz', {k: w[k] for k in ('area', 'digits', 'marks', 'tabs')})
# Stapelbares auf einem Feld (Waehrung, Runen, Essenzen, Omen ...) und einzigartige Items. Seltene haben keinen festen Preis
use = [(n, p) for n, kind, b, h, p in i['items'] if kind == 'currency' and b == h == 1]
own = [(n, p, b, h) for n, kind, b, h, p in i['items'] if kind == 'unique' and not n.endswith(' Tablet')]
pics = sorted({p for _, p in use} | {p for _, p, _, _ in own}); at = {p: k for k, p in enumerate(pics)}
put('truhe-bilder.json.gz', {'items': [[n, at[p]] for n, p in use], 'uniques': [[n, at[p], b, h] for n, p, b, h in own], 'pictures': [i['pictures'][p] for p in pics]})
print(len(use), 'Items', len(own), 'einzigartige', len(pics), 'Bilder')
