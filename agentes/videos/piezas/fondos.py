"""Fondos del bar de barrio en estilo de papel recortado (mismo trazo que dibujar.py).
Vertical 1080x1920. Cada plano sale en dos capas: el fondo (detrás de los personajes)
y la barra de delante (encima de los personajes), más una muestra montada.
Uso: python fondos.py <carpeta_salida>
"""
import cairocffi as cairo, math, os, sys, random, importlib.util
AQUI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('dib', os.path.join(AQUI, 'dibujar.py'))
_a = sys.argv; sys.argv = ['x', '/tmp/_dib']; dib = importlib.util.module_from_spec(spec); spec.loader.exec_module(dib); sys.argv = _a
P, hexc = dib.P, dib.hexc
W, H = 1080, 1920
OUT = sys.argv[1] if len(sys.argv) > 1 else 'fondos'
os.makedirs(OUT, exist_ok=True)
FUENTE = 'DejaVu Sans'

def lienzo(): return cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)

class Escena:
    """Pinta recorte a recorte: cada pieza en su capa, con su sombra de papel."""
    def __init__(s, seed, fondo=None):
        s.surf = lienzo(); s.c = cairo.Context(s.surf); s.seed = seed; s.n = 0
        if fondo: s.c.set_source_rgb(*hexc(fondo)); s.c.paint()
    def pieza(s, fn, sombra=(7, 9, 0.22)):
        s.n += 1
        t = lienzo(); p = P(cairo.Context(t), s.seed + s.n * 13); fn(p)
        if sombra:
            dx, dy, a = sombra
            s.c.save(); s.c.translate(dx, dy); s.c.set_source_rgba(0, 0, 0, a); s.c.mask_surface(t); s.c.restore()
        s.c.set_source_surface(t); s.c.paint()
    def textura(s):
        """grano de papel muy suave, solo donde ya hay dibujo"""
        r = random.Random(s.seed)
        g = lienzo(); c = cairo.Context(g)
        for _ in range(9000):
            x, y = r.uniform(0, W), r.uniform(0, H); v = r.choice((0, 1))
            c.set_source_rgba(v, v, v, 0.045); c.arc(x, y, r.uniform(0.8, 2.2), 0, 2 * math.pi); c.fill()
        s.c.save(); s.c.set_operator(cairo.OPERATOR_ATOP); s.c.set_source_surface(g); s.c.paint(); s.c.restore()
    def guardar(s, nombre): s.surf.write_to_png(os.path.join(OUT, nombre))

def rect(p, x, y, w, h, col, jit=2.5): p.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], col, jit=jit)

def texto(p, txt, x, y, tam, col, ang=0.0, negrita=True):
    c = p.c; c.save(); c.translate(x, y); c.rotate(ang)
    c.select_font_face(FUENTE, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if negrita else cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(tam); e = c.text_extents(txt)
    c.move_to(-e[2] / 2 - e[0], e[3] / 2); p.col(col); c.show_text(txt); c.restore()

# ---------- PIEZAS SUELTAS ----------
def botella(p, x, base, h, col, tapon='#c9b26a', etiqueta=None):
    w = h * 0.26
    p.poly([(x - w / 2, base), (x + w / 2, base), (x + w / 2, base - h * 0.62), (x + w * 0.16, base - h * 0.82),
            (x + w * 0.16, base - h), (x - w * 0.16, base - h), (x - w * 0.16, base - h * 0.82), (x - w / 2, base - h * 0.62)], col, jit=1.2)
    rect(p, x - w * 0.18, base - h - 10, w * 0.36, 12, tapon, jit=1)
    if etiqueta: rect(p, x - w * 0.42, base - h * 0.45, w * 0.84, h * 0.24, etiqueta, jit=1)
    p.line(x - w * 0.28, base - h * 0.58, x - w * 0.28, base - h * 0.12, '#ffffff', 3)

def vaso(p, x, base, h, lleno='#e9a63a', espuma=True):
    w = h * 0.5
    p.poly([(x - w / 2, base - h), (x + w / 2, base - h), (x + w * 0.4, base), (x - w * 0.4, base)], '#dfeef0', jit=1)
    p.poly([(x - w * 0.46, base - h * 0.8), (x + w * 0.46, base - h * 0.8), (x + w * 0.38, base - 4), (x - w * 0.38, base - 4)], lleno, jit=1)
    if espuma: p.blob(x, base - h * 0.82, w * 0.5, h * 0.1, '#fbf8ef')

def plato(p, x, y, r, tapa='aceitunas'):
    p.blob(x, y + 6, r * 1.05, r * 0.32, '#c9c4b8'); p.blob(x, y, r, r * 0.3, '#fbfaf5')
    if tapa == 'aceitunas':
        for i in range(7): p.blob(x - r * 0.5 + i * r * 0.17, y - 8 - (i % 2) * 10, r * 0.13, r * 0.1, '#6f8a2a')
    elif tapa == 'patatas':
        for i in range(9): p.blob(x - r * 0.55 + (i % 5) * r * 0.26, y - 10 - (i // 5) * 14, r * 0.16, r * 0.09, '#e8b84a')
        p.blob(x - 10, y - 20, r * 0.3, r * 0.08, '#d24a32')

def servilletero(p, x, base):
    rect(p, x - 46, base - 18, 92, 18, '#9aa0a6'); p.poly([(x - 40, base - 18), (x + 40, base - 18), (x + 34, base - 96), (x - 34, base - 96)], '#f6f4ee', jit=1)
    p.poly([(x - 44, base - 18), (x - 36, base - 110), (x - 28, base - 18)], '#9aa0a6', jit=0.8); p.poly([(x + 28, base - 18), (x + 36, base - 110), (x + 44, base - 18)], '#9aa0a6', jit=0.8)

def palillero(p, x, base):
    for i in range(7): p.line(x - 18 + i * 6, base - 40, x - 22 + i * 7, base - 92 - (i % 3) * 8, '#f0d49a', 4)
    p.poly([(x - 30, base), (x + 30, base), (x + 24, base - 48), (x - 24, base - 48)], '#b0472f', jit=1)

def servilletas_suelo(p, y0, y1):
    for _ in range(9):
        x = p.r.uniform(60, W - 60); y = p.r.uniform(y0, y1)
        p.poly([(x, y), (x + 34, y + 6), (x + 28, y + 26), (x - 4, y + 18)], '#f6f4ee', jit=2)

def tubo_fluorescente(p, x, y, w):
    rect(p, x - w / 2 - 8, y - 6, w + 16, 22, '#cfcac0'); rect(p, x - w / 2, y + 2, w, 12, '#fffde6', jit=1)

def azulejos(p, y0, y1, a='#4f9a8f', b='#eef0e6'):
    t = 70
    for j in range(int((y1 - y0) / t) + 1):
        for i in range(int(W / t) + 1):
            col = a if (i + j) % 2 else b
            rect(p, i * t + 2, y0 + j * t + 2, t - 4, min(t - 4, y1 - (y0 + j * t) - 2), col, jit=1.2)

def suelo_damero(p, y0):
    rect(p, -10, y0, W + 20, H - y0 + 10, '#d8d2c4', jit=0)
    t = 120
    for j in range(int((H - y0) / t) + 1):
        for i in range(-2, int(W / t) + 3):
            if (i + j) % 2:
                x = i * t + (j * 18); y = y0 + j * t
                p.poly([(x, y), (x + t, y), (x + t + 18, y + t), (x + 18, y + t)], '#8a3e33', jit=1.5)

# ---------- PLANO 1: detrás del camarero (contraplano: le habla un cliente) ----------
def fondo_camarero():
    e = Escena(101, '#efe2b8')
    e.pieza(lambda p: azulejos(p, 1180, 1920), sombra=None)
    e.pieza(lambda p: rect(p, -10, 1160, W + 20, 28, '#2f6b5f'))                    # cenefa
    e.pieza(lambda p: tubo_fluorescente(p, 540, 70, 620))
    # espejo grande con marco
    e.pieza(lambda p: (rect(p, 120, 250, 840, 380, '#6b4a2e'), rect(p, 145, 275, 790, 330, '#bfd6d8'),
                        p.line(210, 300, 330, 580, '#e6f1f2', 10), p.line(270, 300, 390, 580, '#e6f1f2', 5)))
    # pizarra del día (sin texto: el vídeo pone encima la tapa de hoy)
    e.pieza(lambda p: (rect(p, 700, 120, 300, 230, '#7a5634'), rect(p, 716, 136, 268, 198, '#26302b')), sombra=(9, 12, 0.25))
    # jamón colgado con su cono
    def jamon(p):
        p.line(170, 50, 170, 130, '#5a3420', 5)
        p.poly([(150, 120), (192, 120), (186, 160), (156, 160)], '#e8d8a8', jit=1)      # cuerda y papel
        p.blob(172, 175, 22, 26, '#3a2418')                                          # pezuña
        p.poly([(160, 190), (186, 190), (200, 250), (150, 250)], '#6b3a24', jit=1.5)   # caña
        p.blob(176, 360, 78, 125, '#8c3a2a', rot=0.12)                               # maza
        p.blob(170, 410, 52, 70, '#c0584a', rot=0.12); p.blob(168, 420, 34, 46, '#f2d9c4', rot=0.12)  # corte
    e.pieza(jamon, sombra=(10, 12, 0.25))
    # estantes de botellas
    def estantes(p):
        for k, y in enumerate((780, 1010)):
            rect(p, 40, y, 1000, 26, '#7a5634'); rect(p, 40, y + 26, 1000, 10, '#5d4026')
            r = random.Random(7 + k); x = 80
            while x < 1010:
                h = r.uniform(140, 200); col = r.choice(['#2f5d3a', '#6b2a2a', '#c99a3a', '#3a4f6b', '#d9d2b8', '#4a3326'])
                botella(p, x, y, h, col, etiqueta=r.choice(['#f2eadb', '#e8c66a', '#d9e2e6', None])); x += r.uniform(62, 86)
    e.pieza(estantes)
    # máquina de café a un lado, encima de la encimera de atrás
    def cafetera(p):
        rect(p, 40, 1250, 1000, 40, '#9aa0a6'); rect(p, 40, 1290, 1000, 20, '#6e747a')
        rect(p, 620, 1060, 380, 190, '#b8bcc0'); rect(p, 620, 1060, 380, 34, '#d0d3d6')
        for i in range(3): rect(p, 660 + i * 115, 1140, 46, 60, '#3a3d42')
        p.blob(700, 1110, 12, 12, '#d24a32'); p.blob(740, 1110, 12, 12, '#6fbf5a')
        for i in range(5): p.blob(80 + i * 55, 1240, 26, 10, '#fbfaf5'); rect(p, 62 + i * 55, 1200, 36, 40, '#fbfaf5')
    e.pieza(cafetera)
    e.pieza(lambda p: servilletas_suelo(p, 1360, 1880), sombra=(3, 4, 0.15))
    e.textura(); e.guardar('fondo-camarero.png')
    # barra de delante: la vemos desde el lado de los clientes (tapa de zinc + frente de madera)
    b = Escena(102)
    def barra(p):
        p.poly([(-20, 1430), (W + 20, 1430), (W + 20, 1500), (-20, 1500)], '#b9bec3', jit=2)
        p.line(-20, 1436, W + 20, 1432, '#e5e8ea', 6)
        rect(p, -20, 1500, W + 40, 440, '#7a4e2e', jit=2)
        for i in range(6): rect(p, 40 + i * 180, 1550, 150, 330, '#6a4226', jit=2)
    b.pieza(barra, sombra=(0, -10, 0.25))
    b.pieza(lambda p: (servilletero(p, 160, 1450), palillero(p, 300, 1452)))
    b.pieza(lambda p: plato(p, 780, 1440, 120, 'aceitunas'))
    b.pieza(lambda p: vaso(p, 960, 1455, 120))
    b.textura(); b.guardar('barra-camarero.png')

# ---------- PLANO 2: detrás del cliente (plano: le habla el camarero) ----------
def fondo_cliente():
    e = Escena(201, '#e6d49a')
    e.pieza(lambda p: suelo_damero(p, 1320), sombra=None)
    e.pieza(lambda p: rect(p, -10, 1290, W + 20, 34, '#5d4026'))                    # rodapié
    e.pieza(lambda p: tubo_fluorescente(p, 540, 60, 560))
    # puerta de cristal con la calle detrás
    def puerta(p):
        rect(p, 90, 360, 400, 940, '#3a3d42'); rect(p, 115, 385, 350, 560, '#9fc4d8')
        p.poly([(115, 700), (230, 560), (330, 640), (465, 520), (465, 945), (115, 945)], '#c7cdd2', jit=2)  # casas de enfrente
        for i in range(4): rect(p, 150 + i * 80, 760, 40, 60, '#f2e6b0', jit=1)
        rect(p, 115, 965, 350, 310, '#4a4e54'); p.blob(440, 980, 16, 16, '#c9b26a')
        # persiana metálica medio subida
        rect(p, 90, 300, 400, 120, '#8e949a')
        for i in range(6): p.line(95, 310 + i * 18, 485, 310 + i * 18, '#6e747a', 3)
    e.pieza(puerta, sombra=(10, 12, 0.25))
    # cartel de la casa (genérico, sin marcas)
    e.pieza(lambda p: (rect(p, 560, 170, 440, 150, '#b0472f'), rect(p, 575, 185, 410, 120, '#f6ecd2'),
                        texto(p, 'HAY TAPAS', 780, 245, 62, '#b0472f')), sombra=(9, 11, 0.25))
    # calendario y percha
    e.pieza(lambda p: (rect(p, 600, 420, 170, 220, '#fbfaf5'), rect(p, 600, 420, 170, 50, '#d24a32'),
                        *[rect(p, 615 + (i % 5) * 30, 490 + (i // 5) * 30, 22, 22, '#d8d2c4', jit=0.8) for i in range(25)]))
    def percha(p):
        rect(p, 830, 420, 24, 520, '#5d4026'); p.blob(842, 420, 50, 14, '#5d4026')
        p.poly([(790, 470), (880, 470), (900, 760), (770, 760)], '#5a6e8c', jit=2)        # abrigo colgado
        p.poly([(860, 520), (930, 500), (945, 640), (880, 660)], '#c2484d', jit=2)        # bufanda
        p.blob(842, 950, 70, 14, '#5d4026')
    e.pieza(percha)
    # mesa de formica con dos sillas
    def mesa(p):
        for x in (600, 960):
            rect(p, x - 60, 980, 120, 18, '#c9a46a'); rect(p, x - 50, 860, 18, 300, '#a9845a'); rect(p, x + 32, 980, 18, 200, '#a9845a')
        p.poly([(640, 1010), (920, 1010), (940, 1040), (620, 1040)], '#e9d9a6', jit=1.5)
        rect(p, 770, 1040, 20, 240, '#8e949a'); p.blob(780, 1280, 90, 14, '#6e747a')
        vaso(p, 700, 1010, 70, lleno='#5a2a26', espuma=False); plato(p, 830, 1005, 60, 'patatas')
    e.pieza(mesa)
    e.pieza(lambda p: servilletas_suelo(p, 1340, 1500), sombra=(3, 4, 0.15))
    e.textura(); e.guardar('fondo-cliente.png')
    # borde de barra visto desde dentro (lado del camarero): solo la tapa de zinc abajo
    b = Escena(202)
    def barra(p):
        p.poly([(-20, 1560), (W + 20, 1540), (W + 20, 1960), (-20, 1960)], '#b9bec3', jit=2)
        p.line(-20, 1566, W + 20, 1546, '#e5e8ea', 8)
        rect(p, -20, 1620, W + 40, 360, '#9aa0a6', jit=2)
    b.pieza(barra, sombra=(0, -10, 0.25))
    b.pieza(lambda p: (vaso(p, 220, 1585, 130), plato(p, 640, 1575, 130, 'patatas')))
    b.textura(); b.guardar('barra-cliente.png')

# ---------- PLANO 3: general (el camarero detrás de la barra, clientes en taburetes) ----------
def fondo_general():
    e = Escena(301, '#efe2b8')
    e.pieza(lambda p: azulejos(p, 900, 1400), sombra=None)
    e.pieza(lambda p: suelo_damero(p, 1400), sombra=None)
    e.pieza(lambda p: tubo_fluorescente(p, 300, 70, 380)); e.pieza(lambda p: tubo_fluorescente(p, 800, 70, 380))
    def estante(p):
        rect(p, 60, 560, 960, 24, '#7a5634'); r = random.Random(31); x = 100
        while x < 1000:
            botella(p, x, 560, r.uniform(130, 185), r.choice(['#2f5d3a', '#6b2a2a', '#c99a3a', '#3a4f6b', '#d9d2b8']),
                    etiqueta=r.choice(['#f2eadb', '#e8c66a', None])); x += r.uniform(60, 82)
    e.pieza(estante)
    e.pieza(lambda p: (rect(p, 380, 160, 320, 230, '#7a5634'), rect(p, 396, 176, 288, 198, '#26302b')), sombra=(9, 12, 0.25))
    def tele(p):   # tele de bar en una esquina, apagada
        p.line(930, 130, 930, 200, '#3a3d42', 8); rect(p, 830, 200, 200, 150, '#2a2c30'); rect(p, 845, 215, 170, 115, '#46505a')
        p.line(860, 230, 930, 290, '#5c6874', 6)
    e.pieza(tele)
    e.pieza(lambda p: (rect(p, 40, 760, 1000, 34, '#9aa0a6'), rect(p, 40, 794, 1000, 16, '#6e747a')))
    e.textura(); e.guardar('fondo-general.png')
    b = Escena(302)
    def barra(p):
        p.poly([(-20, 1080), (W + 20, 1080), (W + 20, 1140), (-20, 1140)], '#b9bec3', jit=2)
        p.line(-20, 1086, W + 20, 1082, '#e5e8ea', 6)
        rect(p, -20, 1140, W + 40, 300, '#7a4e2e', jit=2)
        for i in range(6): rect(p, 40 + i * 180, 1180, 150, 220, '#6a4226', jit=2)
        rect(p, -20, 1420, W + 40, 22, '#3a3d42')                                   # reposapiés
        servilletero(p, 520, 1096); palillero(p, 640, 1098)
        # grifo de cerveza
        rect(p, 760, 960, 30, 140, '#c9ccd0'); rect(p, 730, 960, 90, 26, '#c9ccd0'); rect(p, 795, 900, 16, 70, '#2a2c30')
    b.pieza(barra, sombra=(0, -10, 0.25))
    e2 = Escena(303)   # taburetes (delante de la barra, detrás de los clientes)
    def taburetes(p):
        for x in (190, 890):
            rect(p, x - 12, 1450, 24, 320, '#8e949a'); p.blob(x, 1440, 95, 26, '#b0472f'); p.blob(x, 1770, 80, 14, '#6e747a')
            p.line(x - 60, 1640, x + 60, 1640, '#8e949a', 8)
    e2.pieza(taburetes)
    e2.textura(); e2.guardar('taburetes-general.png')
    b.textura(); b.guardar('barra-general.png')

if __name__ == '__main__':
    fondo_camarero(); fondo_cliente(); fondo_general(); print('ok')
