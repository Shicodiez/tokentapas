"""Hace los QR y los PDF del cartel de clase en todos los idiomas (Claude, 31 dic 2026).
Uso, con la web ya compilada (npm run build):  python3 agentes/cartel/hacer.py qr   |   python3 agentes/cartel/hacer.py pdf   |   python3 agentes/cartel/hacer.py pack
Necesita: pip install segno playwright. «qr» va antes de compilar; «pdf», después (y luego se compila otra vez para que entren)."""
import functools, http.server, json, pathlib, sys, threading

RAIZ = pathlib.Path(__file__).resolve().parents[2]
FUERA = RAIZ / 'public/cartel'
CODIGOS = ['es'] + [x['codigo'] for x in json.loads((RAIZ / 'src/idiomas/lista.json').read_text('utf8')) if x['codigo'] != 'es']

def ruta(codigo, pagina):
    if codigo == 'es':
        return f'/{pagina}/'
    d = json.loads((RAIZ / f'src/idiomas/rutas/{codigo}.json').read_text('utf8'))
    def busca(o):
        if isinstance(o, dict):
            if isinstance(o.get(pagina), str): return o[pagina]
            for v in o.values():
                r = busca(v)
                if r: return r
    return f'/{codigo}/{busca(d)}/'

def qr():
    import segno
    for c in CODIGOS:
        segno.make('https://tokentapas.com' + ruta(c, 'que-ia-uso'), error='m').save(FUERA / f'qr-{c}.svg', scale=8, border=1, dark='#1B1410', light='#FFFDF7')

def pdf(pack=False):
    from playwright.sync_api import sync_playwright
    manejador = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(RAIZ / 'dist'))
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), manejador)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch()
        for c in CODIGOS:
            g = b.new_page()
            g.goto(f'http://127.0.0.1:{s.server_port}{ruta(c, "cartel")}', wait_until='networkidle')
            g.emulate_media(media='print')
            g.evaluate('document.fonts.ready')
            if pack:   # las tres hojas de clase: si en ese idioma no caben, se encoge la letra
                sobra = g.evaluate("""() => [...document.querySelectorAll('.hojaclase.ficha')].map((e) => {
                  let pt = 12; const falta = () => e.scrollHeight - e.clientHeight;
                  while (falta() > 0 && pt > 10) { pt -= .25; e.style.fontSize = pt + 'pt'; }
                  const t = e.querySelector('h2'); let h = 36; while ((falta() > 0 || t.scrollWidth > t.clientWidth) && h > 22) t.style.fontSize = --h + 'pt';
                  return [falta(), pt, h];
                })""")
                if len(sobra) == 3: g.pdf(path=str(FUERA / f'pack-{c}.pdf'), prefer_css_page_size=True, print_background=True, page_ranges='2-4')
                print(c, 'SIN HOJAS' if len(sobra) != 3 else 'SOBRA TEXTO' if any(x[0] > 2 for x in sobra) else 'cabe', sobra)
                g.close(); continue
            # Si en ese idioma no cabe, se encoge el título hasta que quepa
            alto = g.evaluate("""() => {
              const e = document.querySelector('.hojaclase'), t = e.querySelector('h2');
              t.style.hyphens = 'none';
              let pt = 68;
              const falta = () => Math.max(e.scrollHeight - e.clientHeight, t.scrollWidth - t.clientWidth);
              while (falta() > 0 && pt > 30) t.style.fontSize = --pt + 'pt';
              return falta();
            }""")
            g.pdf(path=str(FUERA / f'cartel-{c}.pdf'), prefer_css_page_size=True, print_background=True, page_ranges='1')
            print(c, 'sobra texto' if alto > 2 else 'cabe', alto)
            g.close()
        b.close()

if __name__ == '__main__':
    FUERA.mkdir(parents=True, exist_ok=True)
    {'qr': qr, 'pdf': pdf, 'pack': lambda: pdf(True)}[sys.argv[1]]()
