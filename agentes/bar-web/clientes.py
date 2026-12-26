"""Los clientes del bar para las páginas de dentro: un SVG por cliente, con su movimiento dentro (CSS, sin JavaScript).
Mismos personajes que los vídeos (personajes.json). Sin perfil claro por fuera (Sergio, 26 dic 2026).
Uso: python3 agentes/bar-web/clientes.py   ->  src/components/bar/clientes/<id>-<qué hace>.svg, zocalo.svg y estante.svg
"""
import importlib.util, math, os, random
AQUI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('web', os.path.join(AQUI, 'dibujar-svg.py')); web = importlib.util.module_from_spec(spec); spec.loader.exec_module(web)
dib, f, Papel, tramo, pers = web.dib, web.f, web.Papel, web.tramo, web.pers
TOP, BOT, SAL = web.TOP, web.BOT, os.path.join(web.RAIZ, 'src/components/bar/clientes')
os.makedirs(SAL, exist_ok=True)
HI, HD = (262, 612), (538, 612)   # hombros
n = [0]
def g(fn, seed=7):
    n[0] += 1; c = Papel(f'p{n[0]}'); fn(dib.P(c, seed+n[0])); return c.svg()

def actos(d):
    piel, tela = d['piel'], d.get('manga', d['camisa'])
    def brazo(p, pts, w=62):
        tramo(p, pts, tela, w); x, y = pts[-1]; p.blob(x, y, 31, 29, piel)
        if 'rayas' in d.get('ropa', []): tramo(p, pts[:-1]+[((pts[-2][0]+x*2)/3, (pts[-2][1]+y*2)/3)], '#ffffff', 8)
    descansa_i = lambda p: brazo(p, [HI, (192, 735), (290, 812)])
    descansa_d = lambda p: brazo(p, [HD, (608, 735), (510, 812)])
    def vaso(p, x, base, giro=0):
        p.c.save(); p.c.translate(x, base); p.c.scale(1, 1); f.vaso(p, 0, 0, 140); p.c.restore()
    def inclinado(p, x, y, h=130):   # caña volcada hacia la boca
        p.poly([(x-20, y-34), (x+18, y+30), (x+125, y-8), (x+100, y-70)], '#dfeef0', jit=1); p.poly([(x+8, y-34), (x+30, y+20), (x+118, y-12), (x+98, y-62)], '#e9a63a', jit=1); p.blob(x+2, y-2, 18, 34, '#fbf8ef')
    def taza(p, x, y):
        p.blob(x+48, y, 22, 24, '#fbfaf5'); p.blob(x+48, y, 11, 13, tela); p.poly([(x-46, y-36), (x+46, y-36), (x+36, y+40), (x-36, y+40)], '#fbfaf5', jit=1); p.blob(x, y-36, 44, 8, '#4a2c1c')
    F = {}
    F['bebe'] = dict(fijo=[descansa_i], a=[lambda p: (vaso(p, 455, 840), brazo(p, [HD, (614, 735), (490, 782)]))], b=[lambda p: (inclinado(p, 418, 478), brazo(p, [HD, (640, 590), (530, 470)]))])
    F['cafe'] = dict(fijo=[descansa_i], a=[lambda p: (taza(p, 440, 785), brazo(p, [HD, (614, 735), (505, 795)]))], b=[lambda p: (taza(p, 415, 505), brazo(p, [HD, (636, 630), (482, 515)]))])
    F['tapa'] = dict(fijo=[lambda p: f.plato(p, 330, 832, 100, 'aceitunas'), descansa_i],
        a=[lambda p: (p.line(425, 742, 396, 812, '#f0d49a', 7), brazo(p, [HD, (620, 720), (440, 730)]))],
        b=[lambda p: (p.line(470, 500, 412, 486, '#f0d49a', 7), p.blob(410, 485, 24, 19, '#6f8a2a'), brazo(p, [HD, (640, 610), (486, 505)]))])
    def movil(p):
        p.poly([(338, 640), (446, 636), (450, 812), (342, 816)], '#23262d', jit=1); p.blob(364, 664, 9, 9, '#9fc4d8'); p.blob(388, 663, 9, 9, '#9fc4d8')
        brazo(p, [HI, (196, 740), (335, 768)]); brazo(p, [HD, (604, 740), (455, 765)])
    F['movil'] = dict(mueve=[movil], css='.m{animation:tec 1.6s step-end infinite}')
    def periodico(p):
        p.poly([(178, 628), (398, 652), (400, 872), (170, 850)], '#ecebe4'); p.poly([(402, 652), (622, 628), (630, 850), (400, 872)], '#dedcd2')
        for s in (0, 1):
            x = 205+s*225; p.poly([(x, 662), (x+165, 664), (x+165, 694), (x, 690)], '#3a3d42', jit=1); p.poly([(x, 710), (x+72, 712), (x+72, 780), (x, 778)], '#9aa0a6', jit=1)
            for i in range(5): p.line(x+88, 716+i*16, x+165, 717+i*16, '#9a9a9a', 5)
        p.blob(176, 760, 28, 30, piel); p.blob(624, 760, 28, 30, piel)
    F['periodico'] = dict(mueve=[periodico], css='.m{animation:hoja 5s step-end infinite;transform-origin:400px 870px}')
    F['saluda'] = dict(fijo=[descansa_d], mueve=[lambda p: brazo(p, [HI, (160, 566), (112, 414)])], css='.m{animation:adios 3.6s step-end infinite;transform-origin:262px 612px}')
    F['habla'] = dict(habla=1, a=[lambda p: (brazo(p, [HI, (160, 690), (108, 590)]), brazo(p, [HD, (640, 690), (692, 590)]))], b=[lambda p: (brazo(p, [HI, (180, 720), (300, 760)]), brazo(p, [HD, (620, 720), (500, 760)]))])
    F['apunta'] = dict(fijo=[lambda p: (p.poly([(268, 690), (446, 672), (464, 818), (286, 838)], '#fbfaf5', jit=1), *[p.line(292, 718+i*22, 430, 704+i*22, '#9fc4d8', 4) for i in range(5)], p.poly([(262, 676), (446, 658), (448, 680), (266, 698)], '#b0472f', jit=1), brazo(p, [HI, (190, 735), (282, 800)]))],
        mueve=[lambda p: (p.line(418, 742, 470, 672, '#e8b820', 13), brazo(p, [HD, (612, 740), (462, 716)]))], css='.m{animation:letra 2.4s step-end infinite}')
    F['portatil'] = dict(mueve=[lambda p: brazo(p, [HI, (184, 730), (262, 812)])], mueve2=[lambda p: brazo(p, [HD, (616, 730), (538, 812)])],
        fin=[lambda p: (p.poly([(244, 676), (556, 676), (570, 872), (230, 872)], '#b8bcc0', jit=1.5), p.blob(400, 764, 26, 26, '#e8ecef'))], css='.m{animation:tec .5s step-end infinite}.m2{animation:tec .5s step-end -.25s infinite}')
    def camara(p, x, y):
        p.poly([(x-95, y-55), (x+95, y-55), (x+95, y+62), (x-95, y+62)], '#2b2e35', jit=2); p.poly([(x-40, y-78), (x+30, y-78), (x+36, y-52), (x-46, y-52)], '#2b2e35', jit=1); p.blob(x, y+4, 46, 46, '#9aa0a6'); p.blob(x, y+4, 34, 34, '#1d2533'); p.blob(x-10, y-6, 9, 9, '#bfd6d8')
    F['fotos'] = dict(a=[lambda p: (camara(p, 400, 745), brazo(p, [HI, (190, 735), (300, 768)]), brazo(p, [HD, (610, 735), (500, 768)]))], b=[lambda p: (camara(p, 400, 355), brazo(p, [HI, (170, 560), (300, 385)]), brazo(p, [HD, (630, 560), (500, 385)]))],
        flash=[lambda p: p.poly([(400+(r*math.cos(i*math.pi/8)), 290+(r*math.sin(i*math.pi/8))) for i in range(16) for r in [(130 if i % 2 else 55)]], '#fffbe0', jit=0)])
    def lupa(p):
        x, y = 485, 352; p.line(x+52, y+62, x+92, y+122, '#7a5634', 24); p.c.arc(x, y, 78, 0, 2*math.pi); p.col('#c9ccd0'); p.c.fill(); p.blob(x, y, 66, 66, '#fbfaf5'); p.blob(x-6, y+4, 24, 25, '#111111'); p.blob(x+3, y-6, 7, 7, '#ffffff')
        brazo(p, [HD, (650, 610), (x+100, y+132)])
    F['lupa'] = dict(fijo=[descansa_i], mueve=[lupa], css='.m{animation:busca 4.4s step-end infinite}')
    return F

def cliente(ide, que):
    n[0] = 0; d = pers[ide]; i = list(pers).index(ide); a = actos(d)[que]; tw = d.get('ancho', 150); bw = tw+30+d.get('barriga', 0); fx, fy = d.get('forma', (1, 1)); T = 5.2+(i % 5)*.7
    def torso(p):
        p.poly([(400-tw, TOP), (400+tw, TOP), (400+bw, BOT), (400-bw, BOT)], d['camisa'])
        if d.get('barriga'): p.blob(400, BOT-60, bw-10, 90, d['camisa'])
        for e in d.get('ropa', []):
            if e == 'periodico': continue
            if e == 'rayas': p.line(400, TOP+5, 400, BOT, '#d9d9d9', 5); continue
            dib.ROPA[e](p, d, TOP, BOT, tw, bw)
        web.sudor(p, tw)
        if ide != 'clienta-02': web.lamparones(p, random.Random(ide))
    x, y = dib.HCX-dib.HR+10, dib.MOUTH_Y; rx, ry = dib.HR*fx-14, dib.HR*fy-14
    boca = lambda p: p.poly([(x+18, y+3)]+[(dib.HCX+rx*math.cos(t), dib.HCY+ry*math.sin(t)) for t in [-.25+k*.07 for k in range(10)]]+[(dib.HCX+rx*.86, y+3)], '#2a0e10', jit=0)
    ex = d.get('sep_ojos', 85); parpado = '' if d.get('gafas') == 'sol' or que in ('lupa', 'fotos') else '<g class="ojo">'+g(lambda p: [(p.blob(dib.HCX+s*ex, dib.HCY-18, 33, 37, d['piel']), p.line(dib.HCX+s*ex-26, dib.HCY-6, dib.HCX+s*ex+26, dib.HCY-6, '#2b2420', 5)) for s in (-1, 1)])+'</g>'
    gota = '<g class="go">'+g(lambda p: (p.blob(255, 268, 11, 15, '#a9d3e6'), p.poly([(246, 262), (264, 262), (255, 240)], '#a9d3e6', .5)))+'</g>' if que in ('habla', 'portatil', 'movil', 'apunta') else ''
    ps = lambda k, clase='': ''.join(f'<g class="{clase}">{g(q)}</g>' if clase else g(q) for q in a.get(k, []))
    habla = a.get('habla')
    cab = f'<clipPath id="ar"><path d="M-100-200H900V{y}H-100Z"/></clipPath><clipPath id="ab"><path d="M-100 {y-2}H900V1000H-100Z"/></clipPath><defs><g id="cz">{g(lambda p: dib.cabeza(p, d), 1000)}</g></defs>'
    cuerpo = f'<g class="cu">{g(torso, 11)}<g class="ca">{g(boca)+'<g class="ta">'+g(lambda p: web.dientes(p, ide, True), 31)+'</g>' if habla else ""}<g clip-path="url(#ab)"><use href="#cz"/></g>{g(lambda p: web.dientes(p, ide, False), 32) if habla else ""}<g class="ta"><g clip-path="url(#ar)"><use href="#cz"/></g>{parpado}{gota}</g></g>{ps("fijo")}{ps("a","fa")}{ps("b","fb")}{ps("mueve","m")}{ps("mueve2","m2")}{ps("fin")}{ps("flash","fl")}</g>'
    css = f'''.ojo,.fb,.fl{{opacity:0}}.go{{opacity:.95}}.ca{{transform-origin:400px 600px}}.ta{{transform-origin:160px 470px}}.cu{{transform-origin:400px 850px}}
@media (prefers-reduced-motion:no-preference){{.go{{animation:go {T*.9:.1f}s linear infinite}}.ojo{{animation:ojo {T*.71:.1f}s step-end infinite}}.ca{{animation:{"asiente" if que in ("movil","periodico","apunta","portatil") else "mira"} {T:.1f}s step-end infinite}}'''
    if habla: css += f'.ta{{animation:habla {T:.1f}s step-end infinite}}.cu{{animation:bota {T:.1f}s step-end infinite}}.fa,.fb{{animation:gesto {T:.1f}s step-end infinite}}.fb{{animation-name:gesto2}}'
    elif 'b' in a: css += f'.fa{{animation:fa {T:.1f}s step-end infinite}}.fb{{animation:fb {T:.1f}s step-end infinite}}.fl{{animation:fl {T:.1f}s step-end infinite}}'
    if que in ('bebe', 'cafe'): css += f'.ca{{animation:trago {T:.1f}s step-end infinite}}'
    css += a.get('css', '')+'}'
    css += '''@keyframes go{0%,25%{transform:none;opacity:0}32%{opacity:.95}80%{transform:translateY(170px);opacity:.95}88%,100%{transform:translateY(190px);opacity:0}}@keyframes ojo{0%,94%{opacity:0}90%{opacity:1}}@keyframes fa{0%,86%{opacity:1}58%{opacity:0}}@keyframes fb{0%,86%{opacity:0}58%{opacity:1}}@keyframes fl{0%,75%{opacity:0}71%{opacity:1}}
@keyframes mira{0%,88%{transform:none}22%{transform:rotate(-4deg)}50%{transform:rotate(3deg)}}@keyframes asiente{0%,30%,80%{transform:none}15%{transform:rotate(2deg) translateY(8px)}45%{transform:rotate(-3deg) translateY(10px)}}@keyframes trago{0%,86%{transform:none}20%{transform:rotate(-3deg)}58%{transform:rotate(-7deg)}}
@keyframes tec{0%{transform:none}50%{transform:translateY(-9px)}}@keyframes hoja{0%,60%{transform:none}30%{transform:rotate(-1.5deg) translateY(-6px)}80%{transform:rotate(1.5deg)}}@keyframes adios{0%,20%,40%{transform:rotate(-9deg)}10%,30%{transform:rotate(12deg)}50%,100%{transform:none}}
@keyframes letra{0%,40%{transform:none}10%{transform:translate(9px,4px)}20%{transform:translate(16px,-3px)}30%{transform:translate(26px,4px)}50%{transform:translate(4px,20px)}60%{transform:translate(14px,16px)}70%{transform:translate(24px,22px)}80%{transform:translate(-6px,-8px)}}@keyframes busca{0%,75%{transform:none}25%{transform:translate(-14px,8px)}50%{transform:translate(10px,-10px)}}'''
    pasos = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40]
    if habla:
        css += '@keyframes habla{'+''.join(f'{q}%{{transform:rotate({[-4, -19, -8, 0, -15][k % 5]}deg)}}' for k, q in enumerate(pasos))+'44%,100%{transform:none}}@keyframes bota{'+''.join(f'{q}%{{transform:translateY({-12*(k % 2)}px)}}' for k, q in enumerate(pasos))+'44%,100%{transform:none}}'
        css += '@keyframes gesto{0%,16%,32%{opacity:1}8%,24%,44%{opacity:0}}@keyframes gesto2{0%,16%,32%{opacity:0}8%,24%,44%{opacity:1}}'
        # quieto: brazos abajo
        css = css.replace('.ojo,.fb,.fl{opacity:0}', '.ojo,.fa,.fl{opacity:0}')
    r = os.path.join(SAL, f'{ide}-{que}.svg')
    open(r, 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="30 0 740 850"><style>{css}</style>{cab}{cuerpo}</svg>\n')
    return os.path.getsize(r)

# Quién hace qué. Lo usa src/components/bar/Parroquia.astro.
REPARTO = ['cliente-01-periodico', 'cliente-02-habla', 'cliente-02-bebe', 'cliente-03-lupa', 'cliente-03-bebe', 'cliente-04-lupa', 'cliente-05-movil', 'cliente-05-saluda', 'cliente-06-lupa', 'cliente-06-cafe', 'cliente-07-portatil', 'cliente-08-bebe', 'cliente-08-periodico',
    'clienta-01-habla', 'clienta-01-cafe', 'clienta-02-movil', 'clienta-02-saluda', 'clienta-03-apunta', 'clienta-03-lupa', 'clienta-04-habla', 'clienta-04-tapa', 'clienta-05-portatil', 'clienta-05-apunta', 'clienta-06-tapa', 'clienta-06-habla', 'clienta-07-fotos']
if __name__ == '__main__':
    for x in REPARTO:
        i, q = x.rsplit('-', 1); print(x, cliente(i, q))
    def zoc(p):
        web.R(p, 0, 11, 640, 64, '#eef0e6', jit=0)
        for j in range(2):
            for i in range(20):
                web.baldosa(p, i*32, 11+j*32, (i+j) % 2 == 0)
        web.R(p, 0, 0, 640, 11, '#2f6b5f', jit=0)
    web.escena('zocalo', 640, 75, [(zoc, 0)])
    def est(p):
        web.R(p, 6, 116, 408, 9, '#7a5634', jit=1); web.R(p, 6, 125, 408, 4, '#5d4026', jit=.5); r = random.Random(9); x = 26
        while x < 404:
            if 150 < x < 185: # trofeo del campeonato de mus, torcido
                p.poly([(x-14, 116), (x+16, 116), (x+12, 104), (x-10, 104)], '#5d4026', 1); p.poly([(x-20, 58), (x+22, 62), (x+8, 98), (x-5, 98)], '#d9a92c', 1); p.line(x-19, 64, x-30, 74, '#d9a92c', 5); p.line(x+20, 68, x+31, 80, '#d9a92c', 5); x += 48; continue
            f.botella(p, x, 116, r.uniform(70, 98), r.choice(['#2f5d3a', '#6b2a2a', '#c99a3a', '#3a4f6b', '#a89f82', '#4a3326']), etiqueta=r.choice(['#e3d3a6', '#d9b24e', None])); x += r.uniform(33, 44)
        for x in (330, 392):   # ristra de ajos
            p.line(x, 118, x, 190, '#c9b27a', 4); [p.blob(x+(-9 if i % 2 else 9), 134+i*11, 11, 10, '#f1ead6' if i % 3 else '#e3d3d6') for i in range(6)]
    web.escena('estante', 420, 206, [(est, 1)])
