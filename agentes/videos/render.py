"""Dibuja el vídeo del camarero (estilo «cutre» V13, aprobado por Sergio el 17 dic 2026) a partir de escena.json y voz.wav.
Personajes de papel recortado hechos por código: sin IA, sin internet y sin coste.
Uso: python render.py escena.json voz.wav salida.mp4      |  python render.py escena.json voz.wav --ver 0.4,2.1 hoja.jpg
"""
import sys, os, json, math, random, subprocess, wave, importlib.util
import cairocffi as cairo, numpy as np, cv2
AQUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'piezas')
def modulo(n, src=None):
    a = sys.argv; sys.argv = ['x', '/tmp/_v13']
    m = importlib.util.module_from_spec(importlib.util.spec_from_file_location(n, os.path.join(AQUI, n+'.py')))
    if src: m.__file__ = os.path.join(AQUI, n+'.py'); exec(compile(src, n, 'exec'), m.__dict__)
    else: m.__spec__.loader.exec_module(m)
    sys.argv = a; return m
anim = modulo('animar'); dib = anim.dib; FOND = modulo('fondos'); iconos = modulo('iconos')
W, H, FPS, PASO = 1080, 1920, 30, 12
HCX, HCY, HR, MY, TOP, BOT = dib.HCX, dib.HCY, dib.HR, dib.MOUTH_Y, anim.TOP, anim.BOT
hexc = dib.hexc
FUERA = {}   # por personaje: lo que más se ha salido la cabeza del cuadro (lo mira revisar.py)

# ---------- personajes al doble de resolución, con mugre ----------
def surf2():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, 1600, 2000); s.set_device_scale(2, 2); return s
anim.surf = surf2
def split2(sh):
    r = []
    for y0, y1 in ((0, MY), (MY, 1000)):
        s = surf2(); c = cairo.Context(s); c.rectangle(0, y0, 800, y1-y0); c.clip(); c.set_source_surface(sh); c.paint(); r.append(s)
    return r
dib.split = split2
def ensuciar(pz, pid):
    c = cairo.Context(pz['torso']); c.set_operator(cairo.OPERATOR_ATOP); p = dib.P(c, 77)
    if pid == 'camarero':
        for x, y, r, col in ((360, 720, 24, '#c98a3a'), (395, 742, 13, '#c98a3a'), (455, 800, 30, '#b5532f'), (345, 830, 17, '#8a6a3a'), (430, 690, 11, '#b5532f'), (470, 765, 9, '#7a8a3a')):
            p.blob(x, y, r, r*.8, col, jit=.12)
            p.poly([(x-4, y), (x+5, y), (x+2, y+r*2.1), (x-2, y+r*2.1)], col, jit=1)
        for i in range(26):
            x = 400+p.r.uniform(-34, 34); y = TOP+p.r.uniform(38, 74); p.line(x, y, x+p.r.uniform(-9, 9), y-15, '#2a1d14', 3)
    elif pid == 'cliente-01':
        for x, y, r in ((350, 690, 22), (440, 760, 28), (380, 800, 14)): p.blob(x, y, r, r*.8, '#54452f', jit=.12)
    elif pid != 'clienta-02':
        q = random.Random(pid)
        for _ in range(q.randint(2, 4)): r = q.uniform(11, 25); p.blob(q.uniform(310, 490), q.uniform(690, 820), r, r*.8, q.choice(['#b5532f', '#c98a3a', '#54452f', '#7a8a3a']), jit=.12)
    if pid != 'clienta-02':   # cercos de sudor
        for l, sx in (('brazo_i', -1), ('brazo_d', 1)):
            q = cairo.Context(pz[l]); q.set_operator(cairo.OPERATOR_ATOP); x = 400+sx*(pz['tw']+8)
            for r, a in ((50, .30), (36, .30)): q.set_source_rgba(.72, .62, .25, a); q.arc(x, TOP+78, r, 0, 7); q.fill()
    if pid == 'camarero':     # tirita y brillo de la calva
        c = cairo.Context(pz['arriba']); p = dib.P(c, 5)
        c.save(); c.translate(300, 222); c.rotate(-.5); p.poly([(-42, -13), (42, -13), (42, 13), (-42, 13)], '#d9a679', 1); p.poly([(-13, -12), (13, -12), (13, 12), (-13, 12)], '#b98256', 1); c.restore()
        c.set_source_rgba(1, 1, 1, .5); c.save(); c.translate(490, 172); c.rotate(.45); c.scale(38, 11); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore()
DIENTES = {'camarero': 'xxo.xxx.xx', 'cliente-01': 'x..xx.x...', 'clienta-02': 'xxxxxoxxxx', 'cliente-02': 'xxoxxxx.xx', 'cliente-03': 'xx.xxxoxxx', 'cliente-04': 'x.xx.xx.xo',
    'cliente-05': 'xxxx..xxox', 'cliente-06': '..x...x.o.', 'cliente-07': 'xxxxxxxxo.', 'cliente-08': 'ox.xxxx.xo', 'clienta-01': 'xx.xx.xxx.', 'clienta-03': 'xxxxxxx.xx',
    'clienta-04': 'oxxxxoxxxo', 'clienta-05': 'xxxx.xxxxx', 'clienta-06': 'x.xxxo.xxx', 'clienta-07': 'xxxxoxxxxx'}
def dientes(c, pid, arriba):
    p = dib.P(c, 31 if arriba else 32); m = DIENTES[pid]; n = len(m); m = m if arriba else m[::-1]
    for i, d in enumerate(m):
        if d == '.': continue
        x = HCX-185+370*i/n; h = p.r.uniform(26, 40); s = 1 if arriba else -1
        p.poly([(x+2, MY-s*6), (x+35, MY-s*6), (x+32, MY+s*h), (x+6, MY+s*(h-4))], '#e3b02c' if d == 'o' else p.r.choice(['#e9dca0', '#dccb84', '#efe6bd']), 1.5)

def monigote(c, pz, pid, ps):
    tw = pz['tw']; hip = (400, BOT-30)
    def giro(a, piv): c.translate(*piv); c.rotate(math.radians(a)); c.translate(-piv[0], -piv[1])
    def pon(s, *tf, sombra=.24):
        for dx in ((1, 0) if sombra else (0,)):
            c.save()
            if dx: c.translate(8, 10)
            c.translate(0, ps['bote'])
            for f in tf: f()
            if dx: c.set_source_rgba(0, 0, 0, sombra); c.mask_surface(s)
            else: c.set_source_surface(s); c.paint()
            c.restore()
    cuerpo = lambda: giro(ps['torso'], hip)
    pon(pz['pierna_i']); pon(pz['pierna_d']); pon(pz['torso'], cuerpo)
    pon(pz['brazo_i'], cuerpo, lambda: giro(ps['bi'], (400-tw, TOP+20)))
    pon(pz['brazo_d'], cuerpo, lambda: giro(-ps['bd'], (400+tw, TOP+20)))
    a, modo = ps['abre'], ps['modo']; ch = 222
    baja = lambda: c.translate(0, 10*a)
    def tapa():
        giro(ps['cab'], (HCX, MY))
        if a <= 0: return
        if modo == 'izq': giro(-(7+31*a), (HCX-ch, MY))      # bisagra a la izquierda
        elif modo == 'der': giro(7+31*a, (HCX+ch, MY))       # bisagra a la derecha
        else: c.translate(0, -(34+128*a)); giro(ps['lad'], (HCX, MY))   # la tapa sale recta hacia arriba
    if a > 0:
        c.save(); c.translate(0, ps['bote']); cuerpo()
        c.save(); tapa(); m = c.get_matrix(); pts = [m.transform_point(x, MY-4) for x in (HCX-ch, HCX+ch)]; c.restore()
        c.save(); baja(); m = c.get_matrix(); pts += [m.transform_point(x, MY+4) for x in (HCX+ch, HCX-ch)]; c.restore()
        c.save(); c.identity_matrix(); c.move_to(*pts[0]); [c.line_to(*q) for q in pts[1:]]; c.close_path(); c.restore()
        c.set_source_rgb(.2, .04, .05); c.fill_preserve(); c.save(); c.clip()
        baja(); p = dib.P(c, 9); p.blob(HCX+20, MY+14, 120, 52, '#b8434a'); p.line(HCX+20, MY-28, HCX+20, MY, '#8f2f38', 5); c.restore()
        c.save(); baja(); dientes(c, pid, False); c.restore(); c.save(); tapa(); dientes(c, pid, True); c.restore()
        c.restore()
    pon(pz['abajo'], cuerpo, baja); pon(pz['arriba'], cuerpo, tapa)
    c.save(); c.translate(0, ps['bote']); cuerpo(); tapa(); m = c.get_matrix(); c.restore()   # ojos y frente, en la pantalla
    for x, y in ((HCX-120, HCY-40), (HCX+120, HCY-40), (HCX, HCY-200)):
        u, v = m.transform_point(x, y); FUERA[pid] = max(FUERA.get(pid, 0), -u, u-W, -v)

# ---------- decorado ----------
def a_surf(bgra):
    b = bgra.astype(np.float32); b[..., :3] *= b[..., 3:]/255; b = np.ascontiguousarray(b.astype(np.uint8)); h, w = b.shape[:2]
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); np.frombuffer(s.get_data(), np.uint8).reshape(h, s.get_stride())[:, :w*4] = b.reshape(h, -1); s.mark_dirty(); return s
PAD = 160
def capa(ruta, dy=0):
    im = cv2.imread(ruta, cv2.IMREAD_UNCHANGED)
    if im.shape[2] == 3: im = cv2.cvtColor(im, cv2.COLOR_BGR2BGRA)
    if dy: im = np.vstack([im[-dy:], np.repeat(im[-1:], -dy, 0)])
    return a_surf(cv2.copyMakeBorder(im, PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE if dy or 'barra' in ruta else cv2.BORDER_REFLECT))
def mugre(ruta, seed, gotas):
    """humedades, cercos de grasa y chorretones encima del fondo"""
    r = random.Random(seed); m = np.zeros((H, W), np.float32)
    for _ in range(16):
        x, y, q = r.randint(0, W), r.choice([r.randint(0, 260), r.randint(600, 1400)]), r.randint(40, 150)
        t = np.zeros_like(m); pts = np.array([[x+q*math.cos(i/14*6.283)*r.uniform(.6, 1.1), y+q*.7*math.sin(i/14*6.283)*r.uniform(.6, 1.1)] for i in range(14)], np.int32)
        cv2.fillPoly(t, [pts], .22); cv2.polylines(t, [pts], True, .40, 7); m = np.maximum(m, cv2.GaussianBlur(t, (0, 0), 6))
    for _ in range(gotas):
        x, y, l = r.randint(0, W), r.randint(0, 900), r.randint(120, 460); t = np.zeros_like(m)
        cv2.line(t, (x, y), (x+r.randint(-8, 8), y+l), .33, r.randint(4, 11)); m = np.maximum(m, cv2.GaussianBlur(t, (0, 0), 3))
    im = cv2.imread(ruta, cv2.IMREAD_UNCHANGED).astype(np.float32)
    for i, k in enumerate((.18, .42, .55)): im[..., i] = im[..., i]*(1-m)+im[..., i]*k*m
    cv2.imwrite(ruta, im.astype(np.uint8))
def mano(c, txt, x, y, tam, col, ang=0, fuente='Kalam'):
    c.save(); c.translate(x, y); c.rotate(ang); c.select_font_face(fuente, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); c.set_font_size(tam)
    e = c.text_extents(txt); c.move_to(-e[2]/2-e[0], -e[1]-e[3]/2); c.set_source_rgb(*hexc(col)); c.show_text(txt); c.restore()
def celo(c, x, y, a, l=70):
    c.save(); c.translate(x, y); c.rotate(a); c.rectangle(-l/2, -13, l, 26); c.set_source_rgba(.93, .84, .5, .72); c.fill(); c.restore()
def carton(c, x, y, w, h, lineas, seed, ang=0, col='#c79a62', tinta='#2a1c12', palo=False, hilos=None):
    c.save(); c.translate(x, y); c.rotate(ang)
    p = dib.P(c, seed)
    if hilos:
        for sx, ok in zip((-1, 1), hilos):
            if ok: p.line(sx*w*.4, -h/2+12, sx*w*.4, -h/2-900, '#f4f0e2', 4)
            else: p.line(sx*w*.4, -h/2+12, sx*w*.4+14, -h/2-46, '#f4f0e2', 4)
    if palo: p.poly([(-11, 0), (11, 0), (12, 600), (-12, 600)], '#a9713c', 1)
    q = [(-w/2, -h/2), (-w/6, -h/2+5), (w/2, -h/2), (w/2-5, h/6), (w/2, h/2), (w/5, h/2-6), (-w/2, h/2)]
    c.save(); c.translate(9, 11); c.set_source_rgba(0, 0, 0, .28); c.move_to(*q[0]); [c.line_to(*k) for k in q[1:]]; c.fill(); c.restore()
    p.poly(q, col, 4)
    c.save(); c.rectangle(-w/2+5, -h/2+5, w-10, h-10); c.clip(); c.set_line_width(2); c.set_source_rgba(.45, .28, .1, .22)
    for i in range(int(w/16)): c.move_to(-w/2+i*16, -h/2); c.line_to(-w/2+i*16, h/2); c.stroke()
    c.restore()
    for t, dy, tam in lineas: mano(c, t, 0, dy, tam, tinta)
    c.restore()
def preparar():
    D = ESC['decorado']
    src = open(os.path.join(AQUI, 'fondos.py'), encoding='utf-8').read()
    for q in ("    e.pieza(jamon, sombra=(10, 12, 0.25))\n",): assert q in src; src = src.replace(q, '')
    for q, n in (('rect(p, 700, 120, 300, 230', 'rect(p, 700, 205, 300, 230'), ('rect(p, 716, 136, 268, 198', 'rect(p, 716, 221, 268, 198')): assert q in src; src = src.replace(q, n)
    d = '/tmp/_fondos13'; os.makedirs(d, exist_ok=True); f = modulo('fondos', src.replace("if __name__ == '__main__':", 'if False:')); f.OUT = d
    f.fondo_camarero(); f.fondo_cliente(); mugre(d+'/fondo-camarero.png', ESC['semilla'], 9); mugre(d+'/fondo-cliente.png', ESC['semilla']+4, 12)
    s = cairo.ImageSurface.create_from_png(d+'/fondo-cliente.png'); c = cairo.Context(s)
    carton(c, 905, 342, 210, 70, [(D['tapas'], 0, 46 if len(D['tapas']) < 11 else 34)], 3, .07, '#f1e7b4', '#a3241c'); celo(c, 905, 306, .1)
    carton(c, 290, 520, 270, 150, [(D['puerta'][0], -34, 62 if len(D['puerta'][0]) < 5 else 46), (D['puerta'][1], 34, min(46, 400/len(D['puerta'][1])))], 4, -.06, tinta='#a3241c'); celo(c, 180, 450, -.7); celo(c, 402, 446, .7)
    s.write_to_png(d+'/fondo-cliente.png')
    s = cairo.ImageSurface.create_from_png(d+'/fondo-camarero.png'); c = cairo.Context(s)
    carton(c, 470, 345, 330, 120, [(D['espejo'][0], -24, 38), (D['espejo'][1], 26, min(50, 480/len(D['espejo'][1])))], 6, -.05, '#f1e7b4', '#1d1d24'); celo(c, 330, 298, -.6); celo(c, 615, 290, .6)
    for t, y in zip(ESC['pizarra'], (262, 318, 372)): mano(c, t, 850, y, 29 if y == 262 else min(48, 430/max(1, len(t))), '#f6f2e2', -.03)
    s.write_to_png(d+'/fondo-camarero.png')
    return {k: capa(f'{d}/{k}.png', -90 if k == 'barra-cliente' else 0) for k in ('fondo-camarero', 'barra-camarero', 'fondo-cliente', 'barra-cliente')}
def jamon(c, x, y, ang, cuerda=True):
    c.save(); c.translate(x, y); c.rotate(ang); p = dib.P(c, 12)
    if cuerda: p.line(0, -700, 0, -60, '#5a3420', 6)
    p.blob(0, -50, 24, 28, '#3a2418', jit=.03); p.poly([(-14, -36), (14, -36), (28, 28), (-26, 28)], '#6b3a24', 1.5)
    p.blob(0, 138, 80, 127, '#8c3a2a'); p.blob(-6, 188, 53, 70, '#c0584a'); p.blob(-8, 198, 34, 46, '#f2d9c4'); c.restore()
def micro(c, x, y, ang):
    c.save(); c.translate(x, y); c.rotate(ang); p = dib.P(c, 40); p.line(0, -1200, 0, -60, '#26272b', 16)
    for i in range(46):
        a = i/46*6.283; p.line(62*math.cos(a)*.8, 104*math.sin(a)*.9, 62*math.cos(a)*1.25, 104*math.sin(a)*1.13, '#5f6166', 9)
    p.blob(0, 0, 62, 104, '#6f7177', jit=.05); p.blob(-16, -18, 24, 56, '#85878d', jit=.06); c.restore()
def bicho(c, x, y, k, d):
    c.save(); c.translate(x, y); c.scale(d, 1); p = dib.P(c, 50+k % 2)
    for i in (-1, 0, 1): p.line(i*13, 0, i*13+(7 if (k+i) % 2 else -7), 17, '#2a130a', 4)
    p.blob(0, 0, 33, 14, '#4a2412'); p.blob(28, 1, 12, 10, '#351709'); p.line(36, -3, 62, -19, '#2a130a', 3); p.line(36, 0, 66, -8, '#2a130a', 3); c.restore()
def estrella(c, x, y, r):
    c.save(); c.translate(x, y); dib.P(c, 4).poly([((r if i % 2 == 0 else r*.45)*math.cos(i*.6283-1.57), (r if i % 2 == 0 else r*.45)*math.sin(i*.6283-1.57)) for i in range(10)], '#ffd21f', 1); c.restore()
def tirado(c, x, y):
    """el micro de la película, caído encima de la barra"""
    c.save(); c.translate(x, y); c.rotate(1.45); micro_bola(c); c.restore()
def micro_bola(c):
    p = dib.P(c, 40); p.line(0, 700, 0, 60, '#26272b', 16)
    for i in range(46):
        a = i/46*6.283; p.line(62*math.cos(a)*.8, 104*math.sin(a)*.9, 62*math.cos(a)*1.25, 104*math.sin(a)*1.13, '#5f6166', 9)
    p.blob(0, 0, 62, 104, '#6f7177', jit=.05); p.blob(-16, -18, 24, 56, '#85878d', jit=.06)
def paloma(c, x, y, k, t):
    c.save(); c.translate(x, y+(6 if k % 2 else 0)); p = dib.P(c, 90); an = t < 1.4; pico = (k % 4 < 2) and not an
    for dx in (-12, 16): p.line(dx, 40, dx+((10 if (k+dx) % 2 else -10) if an else 0), 78, '#d0523a', 7)
    p.poly([(60, -10), (140, 10), (60, 30)], '#5d6470', 2); p.blob(10, 0, 84, 48, '#8a919c'); p.blob(26, 2, 56, 30, '#6d7480', rot=.15)
    hx, hy = (-66+(8 if k % 2 else -8), -62) if not pico else (-104, 20)
    p.poly([(-60, 20), (-20, -30), (hx+24, hy), (hx-18, hy+14)], '#4f7a6a', 2); p.blob(hx, hy, 30, 27, '#6d7480'); p.poly([(hx-24, hy-5), (hx-56, hy+6), (hx-24, hy+10)], '#e0a83a', 1)
    p.blob(hx-6, hy-5, 9, 9, '#f6a13a'); p.blob(hx-7, hy-5, 4, 4, '#111111'); c.restore()
def mosca(c, x, y, k):
    p = dib.P(c, 60); p.blob(x-8, y-9, 11, 6, '#dfe6ea', rot=.7 if k % 2 else .1); p.blob(x+8, y-9, 11, 6, '#dfe6ea', rot=-.7 if k % 2 else -.1); p.blob(x, y, 9, 8, '#17171b')
def manita(c, x, y):
    c.save(); c.translate(x, y); p = dib.P(c, 70); p.poly([(60, -15), (900, -22), (900, 22), (60, 15)], '#a9713c', 1)
    p.poly([(-20, -52), (70, -46), (74, 50), (-14, 52)], '#f1c7a3', 3); p.poly([(-120, -46), (0, -50), (0, -14), (-118, -16)], '#f1c7a3', 3)
    for i in range(3): p.poly([(-46, -10+i*21), (10, -12+i*21), (10, 8+i*21), (-44, 7+i*21)], '#e6b68f', 2)
    c.restore()

# ---------- voz -> sílabas ----------
def cargar(voz):
    w = wave.open(voz); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32); n = sr//PASO
    v = np.sqrt((x[:len(x)//n*n].reshape(-1, n)**2).mean(1)); silabas = []; palabras = []; r = random.Random(ESC['semilla']); ant = None; brazos = [(-30, 20), (-95, 25), (-20, 100), (-70, 75), (15, 60), (-60, -10), (-120, 110)]; ba = None
    for s in ESC['voz']:
        for tr in s['trozos']:
            t0, t1 = tr[0][1], tr[-1][2]
            for i, (txt, ini, fin, n_s) in enumerate(tr):
                palabras.append(dict(txt=txt, ini=ini, fin=fin, trozo=(t0, t1), todas=[p[0] for p in tr], i=i)); dt = (fin-ini)/n_s
                for j in range(n_s):
                    if j % 2 == 0: ant = r.choice([m for m in ('izq', 'der', 'arriba', 'arriba') if m != ant])
                    if ba is None or (j == 0 and (n_s > 1 or r.random() < .4)): ba = r.choice([b for b in brazos if b != ba])
                    silabas.append(dict(ini=ini+j*dt, fin=ini+(j+1)*dt, quien=s['quien'], modo=ant, lad=r.uniform(-9, 9), brazos=ba, lado=len(silabas) % 2*2-1))
    return v/np.percentile(v, 78), silabas, palabras
def pose(pid, t, k, plano):
    r = random.Random(k*7+len(pid)); ps = dict(bote=0, torso=math.sin(k*.35)*1.6, bi=-12+math.sin(k*.5)*4, bd=12+math.sin(k*.4)*4, abre=0, modo='arriba', lad=0, cab=math.sin(k*.22)*2.5)
    for s in SIL:
        if s['quien'] == pid and s['ini'] <= t+.02 < s['fin']:
            v = float(min(1, VOL[min(k, len(VOL)-1)])); q = (t+.02-s['ini'])/(s['fin']-s['ini']); ab = v*(1 if q < .55 else .28)
            ps.update(abre=ab if ab > .12 else 0, modo=s['modo'], lad=s['lad'], bote=-30*ab, torso=s['lado']*(3+5*v), cab=-s['lado']*2, bi=s['brazos'][0]+r.uniform(-9, 9), bd=s['brazos'][1]+r.uniform(-9, 9))
    for g in ESC['gestos']:
        if g['quien'] == pid and g['ini'] <= t < g['fin']:
            z = r.uniform(-1, 1); ps.update(abre=g['abre'], modo=g['modo'], lad=z*7, bote=-34-12*abs(z), torso=z*6, bi=-115+z*14, bd=115+z*14)
    return ps

# ---------- un fotograma de escena (12 por segundo) ----------
def suave(p): p = max(0, min(1, p)); return p*p*(3-2*p)
def rebote(p):
    return 1-math.exp(-5*p)*math.cos(p*13) if p > 0 else 0
def escena(k):
    t = k/PASO; pl = next((p for p in ESC['planos'] if p['ini'] <= t+1e-6 < p['fin']), ESC['planos'][-1]); u = t-pl['ini']; P_ = ESC['props']; G = P_['gag']; tg = t-G['ini']; GT = G['tipo']
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s); r = random.Random(k)
    z0, z1 = pl['zoom']; z = z0+(z1-z0)*(suave(u/pl.get('golpe', 99)) if 'golpe' in pl else u/(pl['fin']-pl['ini']))
    rot = math.radians(pl.get('rot', 0)+math.sin(k*.31)*.5); fx, fy = pl['foco']; fx += math.sin(k*.23)*7+r.uniform(-3, 3); fy += math.sin(k*.37)*8+r.uniform(-3, 3)
    tj = tg if GT == 'jamon' else -1
    if GT in ('jamon', 'microfono', 'botella') and .28 <= tg < .7: fy += (1 if k % 2 else -1)*34*(.7-tg)/.42
    cy = 900; m = PAD-60; fx = min(max(fx, 540/z-m), W-540/z+m); fy = min(max(fy, cy/z-m), H-(H-cy)/z+m)
    c.translate(540, cy); c.rotate(rot); c.scale(z, z); c.translate(-fx, -fy)
    cam = pl['tipo'] == 'camarero'
    c.set_source_surface(S['fondo-'+pl['tipo']], -PAD, -PAD); c.paint()
    if cam and tj < 0: jamon(c, 172, 165, math.sin(k*.3)*.05)
    pid = pl['quien']; c.save(); c.translate(92, 470 if cam else 455); c.scale(1.12, 1.12); monigote(c, PZ[pid], pid, pose(pid, t, k, pl)); c.restore()
    if cam and GT == 'botella' and tg >= 0:   # una botella del estante le cae en la cabeza y rebota
        q = tg/.28; x, y = (330+210*q, 700-170*q+80*q*q) if q < 1 else (540+820*(tg-.28), 610-900*(tg-.28)+2600*(tg-.28)**2)
        c.save(); c.translate(x, y); c.rotate(q*2.4 if q < 1 else 2.4+tg*9); FOND.botella(dib.P(c, 3), 0, 95, 190, '#2f5d3a', etiqueta='#f2eadb'); c.restore()
        if 0 <= tg-.28 < .9:
            for i in range(5): a_ = i/5*6.283+k*.9; estrella(c, 540+math.cos(a_)*250, 560+math.sin(a_)*60, 30)
    if cam:   # mosca por la calva
        a = t*2.1
        if (t % 5) < 3.1: mosca(c, 560+math.sin(a*2.3)*250+r.uniform(-9, 9), 640+math.sin(a*3.1)*110+r.uniform(-9, 9), k)
    CA = P_['cartones']; nc = len(CA)
    if cam and CA and CA[0]['ini'] <= t < P_['cartones_fin']:
        anc = {1: 520, 2: 400, 3: 306}[nc]; xs = {1: (540,), 2: (320, 760), 3: (205, 525, 845)}[nc]; hay_mano = P_['mano'] is not None; qm = t-P_['mano'] if hay_mano else -1
        for i, (ca, x) in enumerate(zip(CA, xs)):
            q = t-ca['ini']; y = 1660-390*rebote(q); ult = i == nc-1; ir = max(0, qm-.42)*1500 if ult and hay_mano else 0
            if q > 0: carton(c, x+ir, y, anc, 150, [(ca['txt'], 2, min(66, anc*1.28/len(ca['txt'])))], 20+i, math.sin(k*.6+i)*.05, '#f2cf4a' if ult and qm > .2 else '#c79a62', palo=True)
        if qm > 0: manita(c, (xs[-1]+545-355*suave(qm/.35)) + max(0, qm-.42)*1500, 1275)
    c.set_source_surface(S['barra-'+pl['tipo']], -PAD, -PAD); c.paint()
    if cam:
        ab = P_['campana']; q = t-ab; y = 1486-250+6
        if q > 0: y -= 1500*suave(q/.5); dib.P(c, 1).line(790, y+10, 790, y-1500, '#f4f0e2', 4)
        if y > -400: c.save(); c.translate(790-156, y); c.scale(.6, .6); c.set_source_surface(BELL); c.paint(); c.restore()
    IC = P_['icono']
    if cam and IC and IC['ini'] <= t < IC['fin']:
        q = t-IC['ini']; y = -320+900*rebote(q)
        if t > IC['fin']-.3: y -= 3200*(t-IC['fin']+.3)
        an = math.sin(k*.5)*.09; signo = iconos.SIGNOS.get(IC['id'])
        carton(c, 862, y, 250, 250, [(signo, -8, 230)] if signo else [], 33, an, IC['color'], '#fff3c4', hilos=(1, 1))
        if not signo: c.save(); c.translate(862, y); c.rotate(an); iconos.pintar(c, dib.P(c, 8), IC['id'], '#fff3c4', IC['color']); c.restore()
    for b in P_['bichos']:
        q = (t-b['ini'])/(b['fin']-b['ini'])
        if 0 <= q < 1 and b['tipo'] == pl['tipo']: bicho(c, b['de']+(b['a']-b['de'])*q, 1448 if cam else 1478, k, 1 if b['a'] > b['de'] else -1)
    if cam and tj >= 0:
        p = min(1, tj/.28); jamon(c, 172+90*p, 165+1195*p*p-(math.sin(min(1, (tj-.28)/.25)*math.pi)*50 if tj > .28 else 0), 1.42*p, False)
    if cam and GT == 'cucarachas' and tg >= 0:
        for i in range(7): bicho(c, -60-i*150+tg*900, 1448+(i % 3)*9, k+i, 1)
    if cam and GT == 'paloma' and tg >= 0: paloma(c, 1150-tg*330 if tg < 1.4 else 688, 1395, k, tg)
    if cam and GT == 'microfono' and tg >= 0:
        p = min(1, tg/.28); micro(c, 250, -260+1590*p*p-(math.sin(min(1, (tg-.28)/.25)*math.pi)*60 if tg > .28 else 0), 1.35*p) if p < 1 else tirado(c, 250, 1375-math.sin(min(1, (tg-.28)/.25)*math.pi)*60)
    for mi in P_['micro']:
        if mi['ini'] <= t < mi['fin']:
            q = (t-mi['ini'])/(mi['fin']-mi['ini']); y = mi['y']-620+620*min(suave(q/.25), suave((1-q)/.12)); micro(c, mi['x']+math.sin(k*.5)*10, y, mi.get('ang', .2)+math.sin(k*.4)*.04)
    if cam and t >= P_['cartel']:
        q = t-P_['cartel']; roto = t-P_['rompe']; y = -330+690*rebote(q); ang = math.sin(k*.45)*.025+(.2*rebote(roto) if roto > 0 else 0)
        carton(c, 540, y, 900, 250, [(ESC['cartel'][0], -64, 62), (ESC['cartel'][1], 38, 118)], 44, ang, hilos=(1, roto <= 0), tinta='#a3241c')
    if cam and GT == 'apagon' and 0 <= tg < .95 and not (.12 < tg < .22):   # se va la luz: solo se ven los ojos
        c.identity_matrix(); c.set_source_rgba(.01, .01, .03, .97); c.paint()
        c.translate(540, cy); c.rotate(rot); c.scale(z, z); c.translate(-fx, -fy); c.translate(92, 470); c.scale(1.12, 1.12); pq = dib.P(c, 1); ce = not (.5 < tg < .62)
        for sx in (-1, 1):
            if ce: pq.blob(HCX+sx*85, HCY-20, 30, 34, '#fbfaf5'); pq.blob(HCX+sx*85+math.sin(k*1.3)*12, HCY-14, 9, 10, '#111111')
            else: pq.line(HCX+sx*85-30, HCY-20, HCX+sx*85+30, HCY-20, '#fbfaf5', 5)
    return np.frombuffer(s.get_data(), np.uint8).reshape(H, s.get_stride())[:, :W*4].reshape(H, W, 4)[..., :3].copy(), pl

# ---------- pinta de película barata ----------
rng = np.random.default_rng(5)
GR = [cv2.GaussianBlur(rng.normal(0, 1, (H+64, W+64)).astype(np.float32), (0, 0), 1.1) for _ in range(5)]
GR = [(np.clip(g*27, -60, 60)) for g in GR]; GP = [np.repeat(np.clip(g, 0, 255).astype(np.uint8)[..., None], 3, 2) for g in GR]; GN = [np.repeat(np.clip(-g, 0, 255).astype(np.uint8)[..., None], 3, 2) for g in GR]
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); VI = np.clip(1.06-.42*(((xx/W-.5)*1.5)**2+((yy/H-.47)*1.35)**2)**1.0*1.5, .45, 1); VI = np.repeat((VI*255).astype(np.uint8)[..., None], 3, 2)
x = np.arange(256)/255.; curva = np.clip((x-.5)*1.16+.49, 0, 1)
LUT = np.stack([np.clip(curva*.78+.035, 0, 1), np.clip(curva*.97+.02, 0, 1), np.clip(curva*1.03+.012, 0, 1)], 1)
def pelicula(im, f, plano):
    r = random.Random(f//2+900); t = f/FPS
    im = cv2.warpAffine(im, np.float32([[1.012, 0, -6+r.uniform(-2.2, 2.2)], [0, 1.012, -11+r.uniform(-4, 4)]]), (W, H), borderMode=cv2.BORDER_REPLICATE)
    br = 1+.035*math.sin(f*.9)*r.random()-(.16 if plano['tipo'] == 'cliente' and t % 6.3 > 6.2 else 0)
    im = cv2.LUT(im, (np.clip(LUT*br, 0, 1)*255).astype(np.uint8)[:, None, :].reshape(256, 1, 3)); im = cv2.multiply(im, VI, scale=1/255)
    g = r.randrange(5); a, b = r.randrange(64), r.randrange(64); im = cv2.subtract(cv2.add(im, GP[g][a:a+H, b:b+W]), GN[g][a:a+H, b:b+W])
    if r.random() < .30:
        xr = 130+int(60*math.sin(t*.7))+r.randint(-5, 5)+(720 if t % 7 > 3.5 else 0); cv2.line(im, (xr, 0), (xr+r.randint(-4, 4), H), (205, 225, 225), 1, cv2.LINE_AA)
    for _ in range(r.choice((0, 0, 1, 2, 3))):
        x0, y0 = r.randint(0, W), r.randint(0, H); col = r.choice(((20, 22, 24), (215, 232, 235))); cv2.ellipse(im, (x0, y0), (r.randint(2, 7), r.randint(2, 5)), r.randint(0, 180), 0, 360, col, -1, cv2.LINE_AA)
    if r.random() < .07: cv2.ellipse(im, (r.randint(100, 900), r.randint(100, 1200)), (r.randint(30, 80), r.randint(15, 40)), r.randint(0, 180), 0, 150, (25, 28, 30), 2, cv2.LINE_AA)
    return im
# Título: dentro del recorte 3:4 (y 240-1680) que enseñan Instagram, TikTok y YouTube en la cuadrícula del perfil.
# Antes iba a 205 y salía cortado por arriba (Sergio, 18 dic 2026).
TITULO_Y = 388
LETRERO_Y = 268   # letrero fijo con la web: por debajo de la cabecera de Instagram y TikTok, y dentro del recorte 3:4
def rotulos(im, f):
    """subtítulos y título: encima de la película, para que se lean siempre"""
    t = f/FPS; s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s); hay = False
    def linea(partes, y, tam, ang=0, cx=540, borde=20, b2=None):
        c.save(); c.translate(cx, y); c.rotate(ang); c.select_font_face('Anton'); c.set_font_size(tam); c.set_line_join(cairo.LINE_JOIN_ROUND)
        an = [c.text_extents(p[0])[4] for p in partes]; esp = tam*.24; tot = sum(an)+esp*(len(an)-1)
        for vuelta in ((2, 1, 0) if b2 else (1, 0)):
            x0 = -tot/2
            for (txt, col, up), w_ in zip(partes, an):
                c.move_to(x0, tam*.38-up); c.text_path(txt); x0 += w_+esp
                if vuelta: c.set_line_width(borde*(1.9 if vuelta == 2 else 1)); c.set_source_rgb(*hexc(b2 if vuelta == 2 else '#150b06')); c.stroke()
                else: c.set_source_rgb(*hexc(col)); c.fill()
        c.restore()
    # La web, a la vista desde el primer segundo (Claude, 1 ene 2027): la gente aguanta unos 6 segundos y «tokentapas.com» no salía hasta el 15.
    # Se quita cuando baja el cartel del final, que ya la lleva.
    if t < ESC['props']['cartel']:
        hay = True; carton(c, 540, LETRERO_Y, 450, 86, [('tokentapas.com', 2, 56)], 61, -.02+(.008 if int(t*6) % 2 else 0), '#f1e7b4', '#a3241c'); celo(c, 335, LETRERO_Y-30, -.6, 60); celo(c, 745, LETRERO_Y-32, .6, 60)
    R = ESC['rotulo']
    if t < R['fin']:
        hay = True; e = 1+.5*max(0, 1-(t*12//1)/2) if t < .17 else 1; k = int(t*12)
        for i, l in enumerate(R['lineas']): linea([(l, '#ffd21f', 0)], TITULO_Y+i*138*e, min(124, 1560/len(l))*e, -.045+(.012 if k % 2 else 0), borde=16, b2='#d3221a')
    p = next((p for p in PAL if p['trozo'][0] <= t < p['trozo'][1]+.1), None)
    if p:
        hay = True; act = max((q['i'] for q in PAL if q['trozo'] == p['trozo'] and q['ini'] <= t+.03), default=0); ws = p['todas']
        c.select_font_face('Anton'); tam = 112
        partes = [(w.upper() if 'tokentapas' not in w else w, '#ff5a36' if i == act else '#fff2b0', 12 if i == act else 0) for i, w in enumerate(ws)]
        c.set_font_size(tam); an = sum(c.text_extents(q[0])[4] for q in partes)+tam*.24*(len(ws)-1); tam = min(tam, tam*850/an); linea(partes, 1545, tam, borde=tam*.2)
    if not hay: return im
    a = np.frombuffer(s.get_data(), np.uint8).reshape(H, W, 4); y0, y1 = (LETRERO_Y-90, TITULO_Y+420), (1420, 1660)
    for u, v in (y0, y1):
        q = a[u:v]; al = cv2.cvtColor(255-q[..., 3], cv2.COLOR_GRAY2BGR); im[u:v] = cv2.add(cv2.multiply(im[u:v], al, scale=1/255), q[..., :3])
    return im

ESC = json.load(open(sys.argv[1], encoding='utf-8'))
PERS = json.load(open(os.path.join(AQUI, 'personajes.json'), encoding='utf-8'))
SALEN = {p['quien'] for p in ESC['planos']}
PZ = {p['id']: anim.piezas(p, 1000+i*31) for i, p in enumerate(PERS) if p['id'] in SALEN}
for q in PZ: ensuciar(PZ[q], q)
S = preparar(); BELL = cairo.ImageSurface.create_from_png(os.path.join(AQUI, 'campana.png')); VOL, SIL, PAL = cargar(sys.argv[2])
def cuadro(f, cache={}):
    k = int(f/FPS*PASO+1e-6)
    if cache.get('k') != k: cache['k'] = k; cache['e'] = escena(k)
    return rotulos(pelicula(cache['e'][0], f, cache['e'][1]), f)
if sys.argv[3] == '--ver':
    ims = [cv2.resize(cuadro(int(float(t)*FPS)), (360, 640), interpolation=cv2.INTER_AREA) for t in sys.argv[4].split(',')]
    n = 6; ims += [np.zeros_like(ims[0])]*(-len(ims) % n); cv2.imwrite(sys.argv[5], np.vstack([np.hstack(ims[i:i+n]) for i in range(0, len(ims), n)]))
else:
    N = round(ESC['dur']*FPS)
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', sys.argv[2], '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'fast', '-crf', '24', '-maxrate', '6500k', '-bufsize', '10M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', sys.argv[3]], stdin=subprocess.PIPE)
    for f in range(N): ff.stdin.write(cuadro(f).tobytes())
    ff.stdin.close(); json.dump({k: round(v) for k, v in FUERA.items()}, open(sys.argv[3]+'.cabezas.json', 'w')); sys.exit(ff.wait())
