"""Pasa los personajes de los vídeos (agentes/videos/piezas/dibujar.py) a SVG ligero para la web.
No necesita cairo: pone en su lugar un «papel» que apunta cada trazo y lo escribe como SVG.
Uso: python3 agentes/bar-web/dibujar-svg.py   ->  src/components/bar/: camarero.svg (piezas en <symbol>) y el bar de fondo (pared.svg, jamon.svg, cosas.svg)
"""
import sys, os, math, json, types
AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.join(AQUI, '..', '..')
sys.modules['cairocffi'] = types.SimpleNamespace(LINE_CAP_ROUND=1, FORMAT_ARGB32=0)
sys.path.insert(0, os.path.join(RAIZ, 'agentes', 'videos', 'piezas')); sys.dont_write_bytecode = True
sys.argv = ['x', '/tmp/_dib']
import dibujar as dib
sys.argv = ['x', '/tmp/_fondos']

class Papel:
    """Lo justo de un contexto de cairo que usa dibujar.py."""
    def __init__(s, pre): s.pre = pre; s.m = (1, 0, 0, 1, 0, 0); s.pila = []; s.d = ''; s.col = ('#000', 1); s.w = 1; s.clip_id = None; s.out = []; s.defs = []
    def _t(s, x, y): a, b, c, d, e, f = s.m; return a*x+c*y+e, b*x+d*y+f
    def _p(s, l, x, y): X, Y = s._t(x, y); s.d += f'{l}{round(X)} {round(Y)}'
    def save(s): s.pila.append((s.m, s.clip_id, s.col, s.w))
    def restore(s): s.m, s.clip_id, s.col, s.w = s.pila.pop()
    def translate(s, x, y): X, Y = s._t(x, y); s.m = s.m[:4]+(X, Y)
    def scale(s, x, y): a, b, c, d, e, f = s.m; s.m = (a*x, b*x, c*y, d*y, e, f)
    def move_to(s, x, y): s._p('M', x, y)
    def line_to(s, x, y): s._p('L', x, y)
    def close_path(s): s.d += 'Z'
    def rectangle(s, x, y, w, h): s.move_to(x, y); s.line_to(x+w, y); s.line_to(x+w, y+h); s.line_to(x, y+h); s.close_path()
    def arc(s, x, y, r, a0, a1):
        if r < 12: X, Y = s._t(x, y); s.d += f'M{X-r:.0f} {Y:.0f}a{r:g} {r:g} 0 1 0 {2*r:g} 0a{r:g} {r:g} 0 1 0 {-2*r:g} 0'; return
        n = max(10, int(abs(a1-a0)*8))
        for i in range(n+1):
            t = a0+(a1-a0)*i/n; s._p('L' if s.d else 'M', x+r*math.cos(t), y+r*math.sin(t))
    def set_source_rgba(s, r, g, b, a=1): s.col = ('#%02x%02x%02x' % tuple(round(v*255) for v in (r, g, b)), a)
    set_source_rgb = set_source_rgba
    def set_line_width(s, w): s.w = w
    def set_line_cap(s, _): pass
    def clip(s): i = f'{s.pre}-r{len(s.defs)}'; s.defs.append(f'<clipPath id="{i}"><path d="{s.d}"/></clipPath>'); s.clip_id = i; s.d = ''
    def reset_clip(s): s.clip_id = None
    def _echa(s, at): 
        if s.clip_id: at += f' clip-path="url(#{s.clip_id})"'
        if s.col[1] < 1: at += f' opacity="{s.col[1]:g}"'
        if s.out and s.out[-1][0] == at: s.out[-1][1] += s.d
        else: s.out.append([at, s.d])
        s.d = ''
    def fill(s): s._echa(f'fill="{s.col[0]}"')
    def stroke(s): s._echa(f'fill="none" stroke="{s.col[0]}" stroke-width="{s.w:g}" stroke-linecap="round" stroke-linejoin="round"')
    def svg(s): return ''.join(s.defs)+''.join(f'<path {a} d="{d}"/>' for a, d in s.out)

pers = {d['id']: d for d in json.load(open(os.path.join(RAIZ, 'agentes/videos/piezas/personajes.json'), encoding='utf-8'))}
TOP = dib.HCY+dib.HR-40; BOT = 860
def pieza(ide, fn, seed):
    c = Papel(ide); fn(dib.P(c, seed)); return f'<symbol id="{ide}" overflow="visible">{c.svg()}</symbol>'
def tramo(p, pts, col, w):   # manga: línea gruesa con codo
    p.col(col); p.c.set_line_width(w); p.c.move_to(*pts[0]); [p.c.line_to(*q) for q in pts[1:]]; p.c.stroke()

def lamparones(p, q, cols=('#b5532f', '#c98a3a', '#54452f', '#7a8a3a'), n=None):
    """manchas de comida con su chorretón, como en los vídeos (render.py, ensuciar)"""
    for _ in range(n or q.randint(3, 5)):
        x, y, r = q.uniform(305, 495), q.uniform(660, 815), q.uniform(11, 27); col = q.choice(cols)
        p.blob(x, y, r, r*.8, col, jit=.12)
        if q.random() < .6: p.poly([(x-4, y), (x+5, y), (x+2, y+r*2.1), (x-2, y+r*2.1)], col, jit=1)
def sudor(p, tw):
    for sx in (-1, 1):
        for r in (48, 33):
            p.c.set_source_rgba(.72, .62, .25, .3); p.c.arc(400+sx*(tw-48), TOP+66, r, 0, 2*math.pi); p.c.fill()
DIENTES = {'camarero': 'xxo.xxx.xx', 'cliente-01': 'x..xx.x...', 'clienta-02': 'xxxxxoxxxx', 'cliente-02': 'xxoxxxx.xx', 'clienta-01': 'xx.xx.xxx.', 'clienta-04': 'oxxxxoxxxo', 'clienta-06': 'x.xxxo.xxx'}
def dientes(p, pid, arriba):
    MY = dib.MOUTH_Y; m = DIENTES[pid]; n = len(m); m = m if arriba else m[::-1]
    for i, d in enumerate(m):
        if d == '.': continue
        x = dib.HCX-150+345*i/n; h = p.r.uniform(26, 40)*(1 if arriba else .7); s = 1 if arriba else -1
        b = MY-8 if arriba else MY-1
        p.poly([(x+2, b), (x+33, b), (x+30, MY+s*h), (x+6, MY+s*(h-4))], '#e3b02c' if d == 'o' else p.r.choice(['#e9dca0', '#dccb84', '#efe6bd']), 1.5)
def mosca(p, x=0, y=0):
    p.blob(x-8, y-9, 12, 6, '#c9d6dc', rot=.7); p.blob(x+8, y-9, 12, 6, '#c9d6dc', rot=-.7); p.blob(x, y, 10, 9, '#17171b')

def camarero():
    d = pers['camarero']; tw = 150; bw = tw+30+d['barriga']; piel, tela = d['piel'], d['camisa']
    def torso(p):
        p.poly([(400-tw, TOP), (400+tw, TOP), (400+bw, BOT), (400-bw, BOT)], tela); p.blob(400, BOT-60, bw-10, 90, tela)
        for e in ('chaleco', 'delantal'): dib.ROPA[e](p, d, TOP, BOT, tw, bw)
        sudor(p, tw)
        for x, y, r, col in ((330, 800, 20, '#c98a3a'), (455, 812, 26, '#b5532f'), (470, 765, 10, '#7a8a3a'), (400, 826, 13, '#8a6a3a')): p.blob(x, y, r, r*.8, col, jit=.12); p.poly([(x-4, y), (x+5, y), (x+2, y+r*2.1), (x-2, y+r*2.1)], col, jit=1)
        for i in range(26): x = 400+p.r.uniform(-34, 34); y = TOP+p.r.uniform(38, 74); p.line(x, y, x+p.r.uniform(-9, 9), y-15, '#2a1d14', 3)
    def cabeza(p):
        dib.cabeza(p, d)
        c = p.c; c.save(); c.translate(300, 222)   # tirita
        giro = lambda x, y: (x*math.cos(-.5)-y*math.sin(-.5), x*math.sin(-.5)+y*math.cos(-.5))
        p.poly([giro(*q) for q in ((-42, -13), (42, -13), (42, 13), (-42, 13))], '#d9a679', 1); p.poly([giro(*q) for q in ((-13, -12), (13, -12), (13, 12), (-13, 12))], '#b98256', 1); c.restore()
        p.blob(490, 172, 38, 11, '#fdf3e6', rot=.45)   # brillo de la calva
    def brazo_vaso(p):
        # vaso de caña, sujeto por abajo
        p.poly([(318, 640), (420, 636), (408, 790), (334, 792)], '#dfeef0', jit=1); p.poly([(334, 654), (352, 653), (358, 776), (346, 777)], '#ffffff', jit=1)
        p.poly([(238, 588), (292, 622), (262, 716), (345, 736), (338, 794), (186, 776)], tela); p.blob(352, 768, 32, 30, piel)
        for i in range(3): p.blob(384, 750+i*17, 20, 9, piel)
    def brazo_trapo(p):
        p.poly([(562, 588), (508, 622), (536, 700), (440, 672), (426, 724), (618, 778)], tela)
        p.poly([(352, 612), (398, 596), (452, 622), (446, 700), (414, 742), (366, 716), (344, 668)], '#d94a3a', jit=4)
        for i in range(3): p.line(366+i*24, 622, 372+i*22, 712, '#f4f0e8', 6)
        p.blob(430, 680, 33, 30, piel)
    def boca(p):
        x, y = dib.HCX-dib.HR+10, dib.MOUTH_Y; r = dib.HR-12   # fondo oscuro, por dentro de la cabeza
        p.poly([(x+4, y+3)]+[(dib.HCX+r*math.cos(t), dib.HCY+r*math.sin(t)) for t in [-.25+i*.07 for i in range(11)]]+[(dib.HCX+212, y+3)], '#2a0e10', jit=0)
    ps = [('c-torso', torso, 11), ('c-vaso', brazo_vaso, 17),
          ('c-trapo', brazo_trapo, 19), ('c-boca', boca, 1), ('c-cabeza', cabeza, 1007), ('c-dientes-a', lambda p: dientes(p, 'camarero', True), 31), ('c-dientes-b', lambda p: dientes(p, 'camarero', False), 32), ('c-mosca', mosca, 60)]
    return ''.join(pieza(*x) for x in ps)+f'<clipPath id="c-arriba"><path d="M0 0H800V{dib.MOUTH_Y}H0Z"/></clipPath><clipPath id="c-abajo"><path d="M0 {dib.MOUTH_Y-2}H800V1000H0Z"/></clipPath>'

if __name__ == '__main__':
    sal = os.path.join(RAIZ, 'src/components/bar/camarero.svg')
    open(sal, 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>{camarero()}</defs></svg>\n')
    print(sal, os.path.getsize(sal))

# ---------- EL BAR DE FONDO (mismas piezas que agentes/videos/piezas/fondos.py), a lo ancho ----------
import fondos as f, random
R = f.rect
def escena(nombre, w, h, piezas, css=''):
    out = ''
    for i, (fn, sombra) in enumerate(piezas):
        c = Papel(f'{nombre}{i}'); fn(dib.P(c, 101+i*13)); out += f'<g{" filter=\'url(#s)\'" if sombra else ""}>{c.svg()}</g>'
    r = os.path.join(RAIZ, f'src/components/bar/{nombre}.svg')
    open(r, 'w', encoding='utf-8').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{f"<style>{css}</style>" if css else ""}<filter id="s" x="-5%" y="-5%" width="112%" height="115%"><feDropShadow dx="4" dy="5" stdDeviation="0" flood-opacity=".22"/></filter>{out}</svg>\n')
    print(r, os.path.getsize(r))

def baldosa(p, x, y, verde):
    """alguna amarillenta, alguna rota y alguna que ya se cayó"""
    k = p.r.random()
    if k < .035: R(p, x+1, y+1, 30, 30, '#a08c6a', jit=1.5); return
    if verde: R(p, x+1, y+1, 30, 30, '#4f9a8f' if k < .8 else '#5b8f78', jit=.8)
    elif k > .72: R(p, x+1, y+1, 30, 30, '#e2d3a0', jit=.8)
    if .5 < k < .56: p.line(x+6, y+3, x+15, y+16, '#4a3d2c', 1.5); p.line(x+15, y+16, x+11, y+29, '#4a3d2c', 1.5)
def humedades(p, w, h, n, gotas, y1=None):
    """cercos de grasa y chorretones (render.py, mugre), flojos para que el texto se lea"""
    r = p.r; c = p.c
    for _ in range(n):
        x, y, q = r.uniform(90, w-90), r.uniform(20, y1 or h), r.uniform(24, 78)
        pts = [(x+q*math.cos(i/14*6.283)*r.uniform(.7, 1.1), y+q*.7*math.sin(i/14*6.283)*r.uniform(.7, 1.1)) for i in range(14)]
        for e, a in ((1, .10), (.82, .08)):
            c.move_to(x+(pts[0][0]-x)*e, y+(pts[0][1]-y)*e); [c.line_to(x+(u-x)*e, y+(v-y)*e) for u, v in pts[1:]]; c.close_path(); c.set_source_rgba(.48, .33, .10, a); c.fill()
    for _ in range(gotas):
        x, y, l = r.uniform(10, w-10), r.uniform(-20, 60), r.uniform(50, 190); c.set_source_rgba(.48, .33, .10, .16); c.set_line_width(r.uniform(3, 8)); c.move_to(x, y); c.line_to(x+r.uniform(-4, 4), y+l); c.stroke()
def tubo(p, w):
    R(p, 0, 0, w, 11, '#b9b19c', jit=1); R(p, 6, 8, w-12, 8, '#fffbd0', jit=.6); R(p, 4, 8, 16, 8, '#8c8264', jit=.5); R(p, w-20, 8, 16, 8, '#8c8264', jit=.5)
W, H = 1600, 300   # se repite hacia los lados; abajo está el borde de la barra
def azulejos(p):
    R(p, 0, H-96, W, 96, '#eef0e6', jit=0)
    for j in range(3):
        for i in range(50): baldosa(p, i*32, H-96+j*32, (i+j) % 2 == 0)
def estante(p):
    for x0, x1 in ((20, 760), (840, 1580)):
        R(p, x0, H-168, x1-x0, 9, '#7a5634', jit=1); R(p, x0, H-159, x1-x0, 4, '#5d4026', jit=.5)
        r = random.Random(x0); x = x0+22
        while x < x1-14:
            f.botella(p, x, H-168, r.uniform(74, 104), r.choice(['#2f5d3a', '#6b2a2a', '#c99a3a', '#3a4f6b', '#d9d2b8', '#4a3326']), etiqueta=r.choice(['#f2eadb', '#e8c66a', '#d9e2e6', None])); x += r.uniform(32, 44)
def encimera(p):
    R(p, 0, H-62, W, 12, '#9aa0a6', jit=0); R(p, 0, H-50, W, 7, '#6e747a', jit=0)
    for x in (560, 1420, 60):
        R(p, x, H-138, 138, 76, '#b8bcc0', jit=1); R(p, x, H-138, 138, 14, '#d0d3d6', jit=1)
        for i in range(3): R(p, x+14+i*42, H-104, 18, 24, '#3a3d42', jit=1)
        p.blob(x+22, H-115, 5, 5, '#d24a32'); p.blob(x+38, H-115, 5, 5, '#6fbf5a')
        for i in range(4): R(p, x+154+i*24, H-78, 16, 16, '#fbfaf5', jit=1)
if __name__ == '__main__': escena('pared', W, H, [(lambda p: humedades(p, W, H, 20, 12, 190), 0), (azulejos, 0), (lambda p: R(p, 0, H-106, W, 11, '#2f6b5f', jit=0), 0), (estante, 1), (encimera, 1)])
def jamon(p):
    p.line(60, 0, 60, 36, '#5a3420', 4); p.poly([(46, 34), (74, 34), (70, 56), (50, 56)], '#e8d8a8', jit=1); p.blob(60, 66, 14, 16, '#3a2418')
    p.poly([(51, 76), (69, 76), (78, 116), (45, 116)], '#6b3a24', jit=1); p.blob(62, 185, 48, 78, '#8c3a2a', rot=.12)
    p.blob(58, 216, 32, 43, '#c0584a', rot=.12); p.blob(57, 222, 21, 28, '#f2d9c4', rot=.12)
if __name__ == '__main__': escena('jamon', 124, 274, [(lambda p: (jamon(p), mosca(p, 88, 178), mosca(p, 40, 236)), 1)], '@media (prefers-reduced-motion:no-preference){g{transform-origin:60px 0;animation:mece 5s ease-in-out infinite}}@keyframes mece{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}')
if __name__ == '__main__': escena('cosas', 300, 90, [(lambda p: (p.c.save(), p.c.translate(4, 0), p.c.scale(.62, .62), f.servilletero(p, 60, 128), f.palillero(p, 170, 130), f.plato(p, 300, 122, 72, 'aceitunas'), f.vaso(p, 424, 130, 104), p.c.restore()), 1)])

PARPADEO = '@media (prefers-reduced-motion:no-preference){g+g{animation:p 9s step-end infinite}}@keyframes p{0%,62%,66%,71%,100%{opacity:1}60%,64%,69%{opacity:.25}}'
if __name__ == '__main__':
    escena('tubo', 260, 18, [(lambda p: R(p, 0, 0, 260, 11, '#b9b19c', jit=1), 0), (lambda p: tubo(p, 260), 0)], PARPADEO)
    escena('mugre', 1100, 330, [(lambda p: humedades(p, 1100, 330, 15, 9), 0)])
    escena('mosca', 40, 36, [(lambda p: mosca(p, 20, 21), 0)])
    def bicho(p):
        for i in (-1, 0, 1): p.line(45+i*13, 24, 45+i*13+(7 if i % 2 else -7), 41, '#2a130a', 4)
        p.blob(45, 24, 33, 14, '#4a2412'); p.blob(73, 25, 12, 10, '#351709'); p.line(81, 21, 105, 5, '#2a130a', 3); p.line(81, 24, 109, 16, '#2a130a', 3)
    escena('bicho', 112, 44, [(bicho, 0)])
    def restos(p):   # servilletas, palillos, huesos de aceituna y una cabeza de gamba, por la barra
        for x, a in ((40, 0), (250, 3), (520, -2), (700, 2)): p.poly([(x, 5+a), (x+34, 2), (x+40, 17), (x+8, 20)], '#f6f4ee', 2); p.poly([(x+12, 7), (x+24, 5), (x+28, 13), (x+14, 15)], '#d9924a', 2)
        for x in (120, 330, 440, 610, 830): p.line(x, 15, x+30, 9+x % 9, '#e0b96a', 3)
        for x in (105, 190, 390, 415, 660, 780): p.blob(x, 14, 6, 4, '#6b5a2a')
        for x in (300, 860): p.blob(x, 11, 15, 8, '#e8794a', rot=-.3); p.blob(x-9, 9, 2, 2, '#111111'); p.line(x-13, 7, x-32, 1, '#c9552a', 2); p.line(x-13, 9, x-34, 8, '#c9552a', 2)
    escena('restos', 940, 22, [(restos, 0)])
