"""Vídeos didácticos (1 ene 2027): arriba una pantalla animada con los pasos y abajo el camarero que lo explica.
Reutiliza los muñecos, el bar, la voz y los subtítulos de render.py. El guion (guiones/*.json, formato en docs/VIDEOS-DIDACTICOS.md) dice qué piezas
salen en la pantalla y con qué palabra aparece cada una. Uso: python montar.py guion.json carpeta_voz salida.mp4 [--ver 1,2,3 hoja.jpg]
"""
import json, math, os, random, subprocess, sys
import numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__)); VID = os.path.dirname(AQUI); sys.path.insert(0, VID)
import escena as esc
g = json.load(open(sys.argv[1], encoding='utf-8')); voz = sys.argv[2]; V = {f['id']: f for f in json.load(open(voz+'/voces.json', encoding='utf-8'))['frases']}
t = .05; FS = []
for f in g['frases']:
    d = V[f['id']]; FS.append(dict(id=f['id'], quien='camarero', archivo=d['archivo'], ini=t, fin=t+d['dur'], trozos=[[[p, u+t, w+t, n] for p, u, w, n in tr] for tr in esc.trocear(d['palabras'])])); t += d['dur']+.16
F = {f['id']: f for f in FS}; CORTO = bool(g.get('corto')); DUR = round((FS[-1]['fin']+(.12 if CORTO else .5))*30)/30; WAV = sys.argv[3]+'.wav'
def cuando(fr, palabra, mas=0.):
    k = ''.join(esc.llano(palabra)); return next((p[1] for tr in F[fr]['trozos'] for p in tr if ''.join(esc.llano(p[0])) == k), F[fr]['ini'])+mas
# --- render.py hasta donde empieza a dibujar por su cuenta ---
src = open(VID+'/render.py', encoding='utf-8').read().split("ESC = json.load(open(sys.argv[1]")[0]
G = dict(__name__='render', __file__=VID+'/render.py'); exec(compile(src, 'render.py', 'exec'), G)
if '--ver' not in sys.argv:   # lo que necesita revisar.py
    json.dump(dict(dur=DUR/1.1, voz=[dict(quien='camarero', ini=f['ini'], fin=f['fin'], trozos=f['trozos']) for f in FS], props=dict(gag=dict(tipo='', ini=0))), open(sys.argv[3]+'.escena.json', 'w'), ensure_ascii=False); json.dump({}, open(sys.argv[3]+'.cabezas.json', 'w'))
G['ESC'] = dict(semilla=g['semilla'], decorado=dict(espejo=g.get('espejo', ['NO SE ADMITEN', 'QUEJAS']), puerta=['WC', 'OCUPADO'], tapas='(de ayer)'), pizarra=['NIVEL '+g['nivel'].upper(), *g['pizarra']],
    voz=[dict(quien='camarero', ini=f['ini'], fin=f['fin'], trozos=f['trozos']) for f in FS], gestos=[dict(quien='camarero', ini=DUR-.4, fin=DUR, abre=.9, modo='arriba')], rotulo=dict(lineas=[x.upper() for x in g['rotulo']], fin=F['gancho']['fin']), props=dict(cartel=1e9))
cairo, W, H, FPS, PASO, dib, anim, iconos, mano, carton, celo, monigote, bicho, rebote, suave = (G[k] for k in 'cairo W H FPS PASO dib anim iconos mano carton celo monigote bicho rebote suave'.split())
PERS = {p['id']: p for p in json.load(open(VID+'/piezas/personajes.json', encoding='utf-8'))}
PZ = {q: anim.piezas(PERS[q], 1000+i*31) for i, q in enumerate(('camarero', 'cliente-01', 'clienta-01', 'clienta-04'))}; [G['ensuciar'](PZ[q], q) for q in PZ]
S = G['preparar']()
# --- sonido: la voz y unos ruiditos de cartón hechos por código ---
RUIDOS = []
def ruido(t, tipo='clic'): RUIDOS.append((t, tipo)); return t
def cuando_pieza(e, q):
    """segundo en el que toca una pieza: el de la palabra «en» de esa frase; sin ella, al empezar la escena"""
    if not q.get('en'): return F[e['id']]['ini']+q.get('mas', 0)
    k = ''.join(esc.llano(q['en'])); ps = [p for tr in F[e['id']]['trozos'] for p in tr if ''.join(esc.llano(p[0])) == k]
    if not ps: raise SystemExit(f"{e['id']}: la palabra «{q['en']}» no está en la frase")
    return ps[min(q.get('vez', 1), len(ps))-1][1]+q.get('mas', 0)
E = {e['id']: e for e in g['frases']}
for e in g['frases']:
    for q in e.get('piezas', [])+e.get('carteles', []):
        q['t'] = cuando_pieza(e, q)
        if q.get('pulsa'): ruido(q['t']+.25)
        elif q.get('en'): ruido(q['t']-.05, 'golpe')
    if e is not g['frases'][0]: ruido(F[e['id']]['ini']-.08, 'pasa')
def sonar():
    import soundfile as sf
    esc.sonido(dict(cliente='x'), voz, FS, DUR, WAV); x, sr = sf.read(WAV); r = np.random.default_rng(3)
    for t0, q in RUIDOS:
        n = int(sr*dict(clic=.05, pasa=.22, golpe=.12)[q]); a = np.arange(n)/sr
        if q == 'clic': y = np.sin(2*math.pi*1500*a)*np.exp(-a*110)*.16
        elif q == 'golpe': y = (np.sin(2*math.pi*130*a)+.4*r.normal(size=n))*np.exp(-a*45)*.13
        else: y = np.convolve(r.normal(size=n), np.ones(14)/14, 'same')*np.sin(math.pi*a/a[-1])**2*.13
        i = max(0, int(t0*sr)); y = y[:len(x)-i]; x[i:i+len(y)] += y[:, None]
    sf.write(WAV, np.clip(x, -.98, .98), sr, subtype='PCM_16')
sonar(); G['VOL'], G['SIL'], G['PAL'] = G['cargar'](WAV)

# --- la pantalla: 940 x 850, todo de papel ---
PX, PY, PW, PH = 70, 262, 940, 850; TINTA, ROJO, CREMA, VERDE, MOSTAZA, AZUL = '#2a1c12', '#c5392b', '#f6efd9', '#2f7d6b', '#f2cf4a', '#3a5fa8'
def caja(c, x, y, w, h, col, seed=1, sombra=True, borde=None):
    q = dib.P(c, seed)
    if sombra: c.save(); c.translate(6, 8); c.set_source_rgba(0, 0, 0, .22); c.rectangle(x, y, w, h); c.fill(); c.restore()
    if borde: q.poly([(x-7, y-7), (x+w+7, y-7), (x+w+7, y+h+7), (x-7, y+h+7)], borde, 2)
    q.poly([(x, y), (x+w, y), (x+w, y+h), (x, y+h)], col, 2)
def texto(c, s, x, y, tam, col=TINTA, izq=False):
    if izq: c.select_font_face('Kalam', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); c.set_font_size(tam); x += c.text_extents(s)[2]/2
    mano(c, s, x, y, tam, col)
def boton(c, s, x, y, w, h, col, t, toque, seed, tam=44, tinta='#fffaf0'):
    k = 1-.1*math.exp(-((t-toque-.25)/.07)**2); c.save(); c.translate(x+w/2, y+h/2); c.scale(k, k); caja(c, -w/2, -h/2, w, h, col, seed, borde='#ff5a36' if toque+.25 <= t < toque+1.1 else None); texto(c, s, 0, 0, tam, tinta); c.restore()
def dedo(c, x0, y0, x1, y1, t, toque):
    """una mano de papel que entra, pulsa en (x1, y1) y se va"""
    if not toque-.55 <= t < toque+1.2: return
    p = suave((t-toque+.55)/.7); x, y = x0+(x1-x0)*p, y0+(y1-y0)*p; y += 16*math.exp(-((t-toque-.25)/.08)**2)
    if t > toque+.8: y += 2400*(t-toque-.8)**2
    if toque+.25 <= t < toque+.6:
        r = (t-toque-.25)*260; c.set_source_rgba(1, .35, .2, 1-(t-toque-.25)/.35); c.set_line_width(9); c.new_path(); c.arc(x1, y1, 20+r, 0, 7); c.stroke()
    c.save(); c.translate(x, y); c.rotate(-.35); q = dib.P(c, 70); q.poly([(-17, 0), (17, 0), (19, 105), (-19, 105)], '#f1c7a3', 2); q.poly([(-24, 84), (78, 78), (84, 190), (-30, 190)], '#f1c7a3', 3)
    for i in range(3): q.line(26+i*19, 84, 27+i*19, 128, '#d9a57e', 5)
    q.poly([(-36, 184), (90, 184), (96, 420), (-42, 420)], '#f4f0e2', 2); c.restore()
def hoja(c, x, y, ang=0, k=1., letras='PDF', seed=3):
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(k, k); caja(c, -75, -98, 150, 196, '#fffdf4', seed); q = dib.P(c, seed)
    for i in range(4): q.line(-52, 2+i*24, 52-(i == 3)*40, 2+i*24, '#b9ad98', 6)
    if letras: q.poly([(-75, -76), (40, -76), (40, -24), (-75, -24)], ROJO, 2); mano(c, letras, -18, -50, 40, '#fffaf0')
    c.restore()
def ventana(c, titulo):
    caja(c, 0, 0, PW, PH, CREMA, 11); dib.P(c, 12).poly([(0, 0), (PW, 0), (PW, 84), (0, 84)], '#8a5a34', 2)
    for i, col in enumerate((ROJO, MOSTAZA, VERDE)): dib.P(c, 13+i).blob(44+i*44, 42, 14, 14, col)
    texto(c, titulo, 172, 46, 46, '#fff2d6', izq=True); texto(c, 'tokentapas.com', PW-150, 46, 40, MOSTAZA)
def numero(c, n, t, ini):
    e = max(.01, rebote(t-ini)); c.save(); c.translate(88, 190); c.scale(e, e); c.rotate(-.1); q = dib.P(c, 30+n); q.blob(5, 8, 70, 70, '#000000' if 0 else '#7b2018'); q.blob(0, 0, 68, 68, ROJO); mano(c, str(n), 0, 4, 100, '#fffaf0'); c.restore()
def ondas(c, x, y, w, k, n=26, alto=70, col=VERDE, viva=True):
    for i in range(n): h = 10+(alto*abs(math.sin(i*1.7+k*.9)*math.cos(i*.6-k*.5)) if viva else alto*.3); dib.P(c, 50+i).line(x+w*i/n, y-h, x+w*i/n, y+h, col, 10)
def charlan(c, quien, x, y, k_, t, k, toca):
    ab = abs(math.sin(k*1.9))*(.75 if toca else 0); ps = dict(bote=-22*ab, torso=math.sin(k*.5)*3, bi=-40+math.sin(k*.9)*26*toca, bd=40+math.cos(k*.8)*26*toca, abre=ab if ab > .15 else 0, modo=('izq', 'der', 'arriba')[k//3 % 3], lad=0, cab=math.sin(k*.3)*3)
    c.save(); c.translate(x-400*k_, y); c.scale(k_, k_); monigote(c, PZ[quien], quien, ps); c.restore()

def plato(c, x, y, k_=1., seed=3): c.save(); c.translate(x, y); c.scale(k_, k_*.9); q = dib.P(c, seed); q.blob(0, 0, 120, 120, '#f4f0e2'); q.blob(0, 0, 82, 82, '#dcd4bd'); q.blob(-30, -26, 30, 22, '#ffffff'); c.restore()
# --- las piezas de la pantalla: cada una ocupa una fila y dice lo alta que es ---
NIVELES = {'fácil': VERDE, 'medio': MOSTAZA, 'avanzado': ROJO}
def nace(c, x, y, e): e = max(.01, e); c.translate(x, y); c.scale(e, e); c.translate(-x, -y)
def icono(c, nombre, x, y, k_, a, b): c.save(); c.translate(x, y); c.scale(k_, k_); (mano(c, iconos.SIGNOS[nombre], 0, 0, 170, a) if nombre in iconos.SIGNOS else iconos.pintar(c, dib.P(c, 8), nombre, a, b)); c.restore()
def ajusta(c, s, tam, ancho):
    c.select_font_face('Kalam', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); c.set_font_size(tam); return min(tam, tam*ancho/max(1, c.text_extents(s)[2]))
def pz_etiquetas(c, q, x, y, w, t, k):
    n = len(q['textos']); a = w/n
    for i, s in enumerate(q['textos']):
        e = rebote(t-q['t']-.3-i*.45)
        if e > 0: c.save(); nace(c, x+a*(i+.5), y+52, e); c.translate(x+a*(i+.5), y+52); c.rotate((-.04, .04)[i % 2]); caja(c, -a/2+14, -48, a-28, 96, (AZUL, VERDE, ROJO)[i % 3], 40+i); texto(c, s, 0, 4, ajusta(c, s, 54, a-60), '#fffaf0'); c.restore()
def pz_boton(c, q, x, y, w, t, k):
    boton(c, q['texto'], x+w*.04, y+4, w*.92, 104, dict(azul=AZUL, rojo=ROJO, verde=VERDE)[q.get('color', 'azul')], t, q['t'] if q.get('pulsa') else 1e9, 21, ajusta(c, q['texto'], 58, w*.8)); DEDOS.append((q, x+w*.62, y+62))
def pz_campo(c, q, x, y, w, t, k):
    if q.get('titulo'): texto(c, q['titulo'], x+10, y+24, 44, '#8a6a3a', izq=True); y += 54
    caja(c, x, y, w, 100, '#fffdf4', 31); n = int(max(0, t-q['t'])*26); s = q['texto']; tam = ajusta(c, s, 50, w-60); texto(c, s[:n]+('|' if k % 6 < 3 and n < len(s)+12 else ''), x+28, y+50, tam, izq=True) if n or q.get('en') is None else None
def pz_iconos(c, q, x, y, w, t, k):
    a, b = q['de'], q['a']; ya = t >= q['t']; z = suave((t-q['t']-.25)/.4); m = x+w/2
    icono(c, a[0], m-(w*.3 if ya else 0), y+120, 1.05, ROJO, '#fffaf0'); texto(c, a[1], m-(w*.3 if ya else 0), y+262, 48)
    if ya:
        for i in range(3): dib.P(c, 60+i).poly([(m-70+i*50, y+84), (m-38+i*50, y+122), (m-70+i*50, y+160)], ROJO if (k//2) % 3 == i else '#d8c6a2', 2)
        c.save(); nace(c, m+w*.3, y+130, z); icono(c, b[0], m+w*.3, y+120, 1.05, VERDE, '#fffaf0'); texto(c, b[1], m+w*.3, y+262, 48); c.restore()
def pz_lista(c, q, x, y, w, t, k):
    for i, s in enumerate(q['textos']):
        e = rebote(t-q['t']-i*q.get('ritmo', .45)); Y = y+44+i*88
        if e > 0: c.save(); nace(c, x+40, Y, e); q_ = dib.P(c, 80+i); q_.blob(x+36, Y, 28, 28, VERDE); q_.line(x+24, Y, x+33, Y+12, '#fffaf0', 8); q_.line(x+33, Y+12, x+50, Y-12, '#fffaf0', 8); texto(c, s, x+84, Y+2, ajusta(c, s, 52, w-100), izq=True); c.restore()
def pz_terminal(c, q, x, y, w, t, k):
    L = q['lineas']; caja(c, x, y, w, 60+62*len(L), '#211a17', 32); [dib.P(c, 33+i).blob(x+28+i*30, y+24, 9, 9, z) for i, z in enumerate((ROJO, MOSTAZA, VERDE))]; n = int(max(0, t-q['t'])*62)
    c.select_font_face('DejaVu Sans Mono', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); c.set_font_size(36); tam = min(36, 36*(w-60)/max(c.text_extents(l)[2] for l in L)); c.set_font_size(tam)
    for i, l in enumerate(L):
        s = l[:max(0, n)]; n -= len(l)
        if s: c.set_source_rgb(*G['hexc']('#a8e6a1' if l.startswith(('$', '>', '/')) else '#f6efd9')); c.move_to(x+30, y+80+i*62); c.show_text(s)
def pz_barra(c, q, x, y, w, t, k):
    z = t-q['t']; c.rectangle(x, y+10, w, 50); c.set_source_rgb(*G['hexc']('#cdbf9d')); c.fill()
    if z > 0: p = w*(1-math.exp(-z*1.1)); dib.P(c, 35).poly([(x, y+10), (x+p, y+10), (x+p, y+60), (x, y+60)], VERDE, 1)
def pz_opcion(c, q, x, y, w, t, k):
    ya = t > q['t']+.3; texto(c, q['titulo'], x+10, y+24, 46, '#8a6a3a', izq=True); caja(c, x, y+56, w, 100, '#fffdf4', 31, borde='#ff5a36' if ya else None); texto(c, q['a'] if ya else q['de'], x+34, y+108, 58, izq=True); dib.P(c, 32).poly([(x+w-90, y+90), (x+w-40, y+90), (x+w-65, y+126)], TINTA, 1); DEDOS.append((dict(q, pulsa=True, t=q['t']+.05), x+w*.7, y+112))
def pz_audio(c, q, x, y, w, t, k): dib.P(c, 43).blob(x+50, y+50, 44, 44, ROJO); dib.P(c, 44).poly([(x+37, y+23), (x+37, y+77), (x+80, y+50)], '#fffaf0', 1); ondas(c, x+125, y+50, w-130, k, 32, 40)
def pz_charla(c, q, x, y, w, t, k):
    tu = (k//11) % 2; c.save(); c.rectangle(-PX*0+6, y, PW-12, 470); c.clip(); dib.P(c, 41).poly([(0, y), (PW, y), (PW, y+470), (0, y+470)], '#d9b27a', 1)
    charlan(c, 'cliente-01', 250, y+4, .62, t, k, tu == 0); charlan(c, 'clienta-01', 690, y+4, .62, t, k, tu == 1); dib.P(c, 42).poly([(0, y+410), (PW, y+410), (PW, y+470), (0, y+470)], '#8a5a34', 2); c.restore()
def pz_fregar(c, q, x, y, w, t, k):
    z = t-q['t']
    if z < 0: return
    X = x+w-440; caja(c, X, y, 440, 370, '#5f8f9c', 36); dib.P(c, 37).poly([(X, y+255), (X+440, y+255), (X+440, y+370), (X, y+370)], '#44707c', 2); r = random.Random(4)
    for i in range(4):
        p = rebote(z-i*.16)
        if p > 0: plato(c, X+220, y+270-i*26-700*max(0, 1-p), .95, 3+i)
    for i in range(16): bx, v, b = X+r.uniform(20, 420), r.uniform(50, 130), r.uniform(12, 34); by = y+340-((z*v+r.uniform(0, 320)) % 320); c.set_source_rgba(.72, .88, .93, .75); c.arc(bx+math.sin(z*3+i)*12, by, b, 0, 7); c.fill(); c.set_source_rgba(1, 1, 1, .9); c.arc(bx-b*.3, by-b*.3, b*.28, 0, 7); c.fill()
    c.save(); c.translate(x+165, y+185); dib.P(c, 1).blob(0, 0, 135, 135, TINTA); dib.P(c, 1).blob(0, 0, 112, 112, '#fffdf4'); a = z*5; dib.P(c, 2).line(0, 0, 84*math.sin(a), -84*math.cos(a), TINTA, 12); dib.P(c, 2).line(0, 0, 52*math.sin(a/12+1), -52*math.cos(a/12+1), ROJO, 15); c.restore()
def cuadros(c, x, y, w, h, l=36):
    c.save(); c.rectangle(x, y, w, h); c.clip(); c.set_source_rgb(1, 1, 1); c.paint(); c.set_source_rgb(.78, .78, .76)
    for i in range(int(w/l)+1):
        for j in range(int(h/l)+1):
            if (i+j) % 2: c.rectangle(x+i*l, y+j*l, l, l); c.fill()
    c.restore()
def pz_retrato(c, q, x, y, w, t, k):
    """una foto con un fondo feo; cuando toca, el fondo se va de izquierda a derecha"""
    h = q.get('alto', 430); w2 = 520; X = x+(w-w2)/2; z = suave((t-q['t'])/.9) if q.get('en') else (1 if q.get('sin') else 0); caja(c, X-16, y-4, w2+32, h+34, '#fffdf4', 51); c.save(); c.rectangle(X, y+10, w2, h); c.clip()
    dib.P(c, 52).poly([(X, y), (X+w2, y), (X+w2, y+h+20), (X, y+h+20)], '#9cc4d8', 1); [dib.P(c, 53+i).blob(X+70+i*190, y+120, 80, 130, '#5d8a4a') for i in range(3)]; caja(c, X+20, y+h-190, 190, 190, '#3a5fa8', 56, False); caja(c, X+370, y+h-250, 130, 260, '#c98a3a', 57, False); texto(c, 'OFERTA', X+434, y+h-170, 34, '#fffaf0')
    if z > 0: cuadros(c, X, y+10, w2*z, h)
    c.save(); kk = .66*h/430; c.translate(X+w2/2-400*kk, y-8*h/430); c.scale(kk, kk); monigote(c, PZ['clienta-04'], 'clienta-04', dict(bote=0, torso=math.sin(k*.3)*2, bi=-20, bd=60, abre=0, modo='arriba', lad=0, cab=math.sin(k*.2)*3)); c.restore()
    if 0 < z < 1: dib.P(c, 5).line(X+w2*z, y, X+w2*z, y+h+20, '#ff5a36', 9)
    c.restore()
def pz_movil(c, q, x, y, w, t, k):
    """un móvil en una llamada por voz; «botones» son los iconos de arriba a la derecha y de abajo, y «ve» lo que enseña la cámara"""
    h = q.get('alto', 560); w2 = 360; X = x+(w-w2)/2+q.get('dx', 0); caja(c, X, y, w2, h, '#211a17', 61); P_ = dib.P(c, 62); P_.poly([(X+16, y+18), (X+w2-16, y+18), (X+w2-16, y+h-18), (X+16, y+h-18)], '#fffdf4', 1); ve = q.get('ve')
    c.save(); c.rectangle(X+16, y+18, w2-32, h-36); c.clip()
    if ve and t >= q['t']-.1:
        P_.poly([(X+16, y+18), (X+w2-16, y+18), (X+w2-16, y+h-18), (X+16, y+h-18)], '#d9b27a', 1); z = math.sin(k*.4)*8; cx, cy = X+w2/2+z, y+h/2+20
        if ve == 'planta': P_.poly([(cx-62, cy+60), (cx+62, cy+60), (cx+44, cy+170), (cx-44, cy+170)], '#b5532f', 3); [dib.P(c, 64+i).blob(cx+dx, cy+dy, 40, 78, '#7f8f3a' if i % 2 else '#5d8a4a', rot=a) for i, (dx, dy, a) in enumerate(((-64, -6, -.7), (64, -2, .7), (0, -50, 0)))]
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): P_.line(cx+sx*125, cy+sy*150, cx+sx*85, cy+sy*150, '#ff5a36', 8); P_.line(cx+sx*125, cy+sy*150, cx+sx*125, cy+sy*110, '#ff5a36', 8)
    else: ondas(c, X+50, y+h*.5, w2-90, k, 12, 70, AZUL); texto(c, 'Te escucho…', X+w2/2, y+h*.5+130, 42, '#8a6a3a')
    c.restore()
    if q.get('boton') in ('video', 'mas'):
        bx, by = (X+w2-66, y+70) if q['boton'] == 'video' else (X+72, y+h-74); pu = q['t']+.25 <= t < q['t']+1.1; dib.P(c, 66).blob(bx, by, 42, 42, '#ff5a36' if pu else VERDE)
        if q['boton'] == 'video': dib.P(c, 67).poly([(bx-24, by-14), (bx+6, by-14), (bx+6, by+14), (bx-24, by+14)], '#fffaf0', 1); dib.P(c, 68).poly([(bx+10, by), (bx+26, by-14), (bx+26, by+14)], '#fffaf0', 1)
        else: mano(c, '+', bx, by, 76, '#fffaf0')
        DEDOS.append((dict(q, pulsa=True), bx+4, by+16))
    for i, (s, lado) in enumerate(q.get('dice', [])):
        e = rebote(t-q['t']-.5-i*.9)
        if e > 0: bw = 262; bx = (X-bw/2+28 if lado == 'izq' else X+w2+bw/2-28); by = y+150+i*170; c.save(); nace(c, bx, by, e); caja(c, bx-bw/2, by-52, bw, 104, MOSTAZA if lado == 'izq' else VERDE, 69+i); texto(c, s, bx, by+2, ajusta(c, s, 46, bw-36), TINTA if lado == 'izq' else '#fffaf0'); c.restore()
def pz_compara(c, q, x, y, w, t, k):
    for i, (s, v) in enumerate(q['barras']):
        z = suave((t-q['t']-i*.35)/.6); Y = y+i*130; texto(c, s, x+6, Y+24, 46, izq=True); c.rectangle(x, Y+54, w, 50); c.set_source_rgb(*G['hexc']('#e0d3b2')); c.fill()
        if z > 0: dib.P(c, 71+i).poly([(x, Y+54), (x+w*v*z, Y+54), (x+w*v*z, Y+104), (x, Y+104)], (ROJO, VERDE)[i % 2], 1)
def pz_texto(c, q, x, y, w, t, k):
    e = rebote(t-q['t']) if q.get('en') else 1
    if e > 0: c.save(); nace(c, x+w/2, y+36, e); texto(c, q['texto'], x+w/2, y+36, ajusta(c, q['texto'], q.get('tam', 56), w-20), dict(rojo=ROJO, verde=VERDE, suave='#8a6a3a').get(q.get('color'), TINTA)); c.restore()
ALTO = dict(etiquetas=lambda q: 104, boton=lambda q: 112, campo=lambda q: 154 if q.get('titulo') else 100, iconos=lambda q: 290, lista=lambda q: 88*len(q['textos']), terminal=lambda q: 60+62*len(q['lineas']), barra=lambda q: 70, opcion=lambda q: 156,
    audio=lambda q: 100, charla=lambda q: 470, fregar=lambda q: 370, retrato=lambda q: q.get('alto', 430)+30, movil=lambda q: q.get('alto', 560), compara=lambda q: 130*len(q['barras']), texto=lambda q: 72)
DEDOS = []
def pantalla(c, e, t, k):
    ventana(c, e['titulo']); DEDOS.clear(); ps = e['piezas']; altos = [ALTO[q['tipo']](q) for q in ps]; libre = PH-84-sum(altos)
    if libre < 20: raise SystemExit(f"{e['id']}: no cabe en la pantalla (sobran {20-libre} puntos)")
    hueco = min(46, libre/(len(ps)+1)); y = 84+(libre-hueco*(len(ps)-1))/2; num = e.get('numero')
    for i, (q, h) in enumerate(zip(ps, altos)):
        x, w = (172, 690) if num and i == 0 and q['tipo'] not in ('charla', 'retrato', 'movil') else (70, 800)
        c.save(); globals()['pz_'+q['tipo']](c, q, x, y, w, t, k); c.restore(); y += h+hueco
    if num: numero(c, num, t, F[e['id']]['ini'])
    for q, x, y in DEDOS:
        if q.get('pulsa'): dedo(c, min(880, x+260), y+460, x, y, t, q['t'])
def cae_papeles(c, t, k):
    for i in range(15):
        p = min(1, max(0, t-.15-i*.04)/.2)
        if p > 0: hoja(c, 250+(i % 3)*12-10, 1330-i*20-(1-p*p)*1400, (-.5+(i*37 % 10)/10)*.25+1.57, 1.25, '', 3+i)
def cae_icono(nombre, col, x=245, y=1215):
    def f(c, t, k):
        p = min(1, max(0, t-.2)/.25); b = math.sin(min(1, max(0, (t-.45)/.25))*math.pi)*50
        if p > 0: c.save(); c.translate(x, y-(1-p*p)*1400-b); c.rotate(math.sin(k*.4)*.05-.08); caja(c, -165, -175, 330, 350, col, 90); icono(c, nombre, 0, 0, 1.35, '#fffaf0', col); c.restore()
    return f
CAE = dict(papeles=cae_papeles, foto=cae_icono('foto', AZUL), movil=cae_icono('movil', VERDE), ojo=cae_icono('ojo', ROJO), programa=cae_icono('engranaje', VERDE), altavoz=cae_icono('altavoz', AZUL), lupa=cae_icono('lupa', VERDE), robot=cae_icono('robot', AZUL), libro=cae_icono('libro', ROJO), sobre=cae_icono('sobre', AZUL), musica=cae_icono('altavoz', ROJO), carpeta=cae_icono('carpeta', MOSTAZA), mundo=cae_icono('mundo', AZUL))
def antes_despues(c, e, t, k):
    """el antes y el después, a los lados del camarero, desde el primer segundo"""
    for i, (L, x, ini, col, tinta) in enumerate(((e['antes'], 232, -.3, ROJO, '#fffaf0'), (e['despues'], 838, .75, '#fffdf4', TINTA))):
        z = rebote(t-ini)
        if z <= 0: continue
        c.save(); c.translate(x, 1235); c.scale(max(.01, z), max(.01, z)); c.rotate((-.07, .05)[i]+math.sin(k*.35+i)*.012); caja(c, -195, -175, 390, 350, col, 92+i); texto(c, ('ANTES', 'DESPUÉS')[i], 0, -128, 44, MOSTAZA if i == 0 else VERDE)
        for j, l in enumerate(L): texto(c, l, 0, -52+j*66, ajusta(c, l, 54, 345), tinta)
        c.restore()
def muestra(c, e, t, k):
    """el resultado, en grande y desde el primer fotograma (Sergio, 2 ene 2027: en los tres primeros segundos se nos va casi la mitad)"""
    m = e['muestra']; v = 1.12+.1*math.exp(-(t/.12)**2); c.save(); c.translate(540, 1185); c.scale(v, v); c.rotate(-.03+math.sin(k*.3)*.01)
    q = dict(m, en='x', t=.3 if t < 2.2 else 2.5); q.setdefault('alto', 430); alto = ALTO[m['tipo']](q); globals()['pz_'+m['tipo']](c, q, -400, -alto/2, 800, t, k)
    if m.get('boton'): boton(c, m['boton'], -225, -alto/2-72, 450, 96, AZUL, t, q['t']-.3, 23, 50); dedo(c, 330, alto/2+60, 60, -alto/2-10, t, q['t']-.3)
    c.restore()
VENTANAS = [e for e in g['frases'] if e['escena'] == 'ventana']

def escena(k):
    t = k/PASO; s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s); r = random.Random(k); PAD = G['PAD']
    fr = next(f['id'] for f, n in zip(FS, FS[1:]+[None]) if n is None or t < n['ini']-.08); ps = G['pose']('camarero', t, k, None); q = t-F[fr]['ini']+.08
    c.translate(540, 900); c.rotate(math.sin(k*.31)*.006); c.translate(-540+math.sin(k*.23)*5, -900+math.sin(k*.37)*5)
    e_ = E[fr]; tipo = e_['escena']
    if tipo == 'ventana':
        c.save(); c.translate(540, 900); c.scale(1.08, 1.08); c.translate(-540, -900); c.set_source_surface(S['fondo-camarero'], -PAD, -PAD); c.paint(); c.restore(); c.set_source_rgba(.07, .03, .02, .45); c.paint()
        c.save(); c.translate(178, 1168); c.scale(.9, .9); monigote(c, PZ['camarero'], 'camarero', ps); c.restore(); c.set_source_surface(S['barra-camarero'], -PAD, -PAD+300); c.paint()
        baja = 1-rebote(q*1.5) if e_ is VENTANAS[0] else 0; lado = (1-rebote(q*1.9))*(1 if VENTANAS.index(e_) % 2 else -1)*1150 if CORTO and not baja and e_ is not VENTANAS[0] else 0; c.save(); c.translate(PX+lado, PY-1300*baja); c.translate(PW/2, 0); c.rotate(math.sin(k*.25)*.006); c.translate(-PW/2, 0)
        for x in (150, PW-150): dib.P(c, 2).line(x, 10, x, -700, '#f4f0e2', 6)
        pantalla(c, e_, t, k); c.restore()
    else:
        z = dict(gancho=1.42-.22*suave(q/.5), avisos=1.1+.05*q/6, final=1.02)[tipo]; c.save(); c.translate(540, 1000); c.scale(z, z); c.rotate(math.sin(k*.2)*.01); c.translate(-540, -1000)
        c.set_source_surface(S['fondo-camarero'], -PAD, -PAD); c.paint(); c.save(); c.translate(92, 470 if tipo != 'final' else 690); c.scale(1.12, 1.12); monigote(c, PZ['camarero'], 'camarero', ps); c.restore()
        c.set_source_surface(S['barra-camarero'], -PAD, -PAD+(0 if tipo != 'final' else 215)); c.paint(); c.restore()
        if tipo == 'gancho': muestra(c, e_, t, k) if e_.get('muestra') else antes_despues(c, e_, t, k) if e_.get('antes') else CAE[e_.get('cae', 'papeles')](c, t, k)
        if tipo == 'avisos':
            cs = e_['carteles']
            for i, q_ in enumerate(cs):
                e = rebote(t-q_['t']+.1); fuera = i+1 < len(cs) and t >= cs[i+1]['t']-.1
                if e > 0 and not fuera: carton(c, 540, 432-800*(1-e), 800, 190, [(q_['texto'].upper(), -30, min(82, 1150/max(1, len(q_['texto'])))), (q_['sub'], 50, min(52, 1250/max(1, len(q_['sub']))))], 20+i, math.sin(k*.4)*.02, MOSTAZA if i == len(cs)-1 else '#c79a62', hilos=(1, 1))
        if tipo == 'final':
            e = rebote(q*1.3); y = 505-1100*(1-e); carton(c, 540, y, 900, 620, [], 44, math.sin(k*.3)*.008, '#f6efd9', hilos=(1, 1)); c.save(); c.translate(540, y)
            texto(c, e_['titulo'].upper(), 0, -240, min(80, 1350/len(e_['titulo'])), ROJO)
            for i, l in enumerate(e_['pasos']): l = f'{i+1}. {l}'; texto(c, l, -400, -125+i*92, min(62, 1560/len(l)), izq=True)
            dib.P(c, 4).line(-400, 155, 400, 155, '#b9ad98', 5)
            if e_.get('manda') and e_.get('comenta'): [(caja(c, x, 176, 400, 104, col, 46+i), texto(c, l, x+200, 230, ajusta(c, l, 66, 360), '#fffaf0')) for i, (x, col, l) in enumerate(((-415, VERDE, 'Mándaselo'), (15, ROJO, 'Comenta '+e_['comenta'])))]
            elif e_.get('manda'): caja(c, -400, 176, 800, 104, ROJO, 46); texto(c, e_['manda'], 0, 230, ajusta(c, e_['manda'], 74, 740), '#fffaf0')
            elif e_.get('comenta'): caja(c, -330, 176, 660, 104, ROJO, 46); texto(c, 'Comenta '+e_['comenta'], 0, 230, 78, '#fffaf0')
            elif CORTO: caja(c, -400, 176, 800, 104, ROJO, 46); texto(c, 'tokentapas.com', 0, 230, 78, '#fffaf0')
            else: texto(c, 'tokentapas.com/videos', 0, 232, 74, ROJO); c.restore()
    return np.frombuffer(s.get_data(), np.uint8).reshape(H, s.get_stride())[:, :W*4].reshape(H, W, 4)[..., :3].copy(), dict(tipo='camarero', fr=tipo)
# los subtítulos van donde no tapan: debajo de la pantalla en los pasos, abajo en lo demás
rot = src[src.index('def rotulos'):]; rot = rot.replace('linea(partes, 1545,', 'linea(partes, SUB_Y,').replace('(1420, 1660)', '(SUB_Y-125, SUB_Y+115)'); exec(compile(rot, 'rotulos', 'exec'), G)
_linea = None
def cuadro(f, cache={}):
    k = int(f/FPS*PASO+1e-6)
    if cache.get('k') != k: cache['k'] = k; cache['e'] = escena(k)
    im, pl = cache['e']; G['SUB_Y'] = 1205 if pl['fr'] == 'ventana' else 1545
    G['ESC']['props']['cartel'] = 1e9 if pl['fr'] in ('gancho', 'avisos') else -1   # en la pantalla la web va en la barra de la ventana
    return G['rotulos'](G['pelicula'](im, f, pl), f)
if '--ver' in sys.argv:
    import cv2; i = sys.argv.index('--ver'); ims = [cv2.resize(cuadro(int(float(x)*FPS)), (360, 640), interpolation=cv2.INTER_AREA) for x in sys.argv[i+1].split(',')]; n = 6; ims += [np.zeros_like(ims[0])]*(-len(ims) % n); cv2.imwrite(sys.argv[i+2], np.vstack([np.hstack(ims[j:j+n]) for j in range(0, len(ims), n)])); print('dura', DUR)
else:
    # un 10 % más rápido (Sergio, 1 ene 2027): la voz no cambia de tono
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', WAV, '-filter_complex', '[0:v]setpts=PTS/1.1,fps=30[v];[1:a]atempo=1.1[a]', '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'fast', '-b:v', '4500k', '-maxrate', '6000k', '-bufsize', '9M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', sys.argv[3]], stdin=subprocess.PIPE)
    for f in range(round(DUR*FPS)): ff.stdin.write(cuadro(f).tobytes())
    ff.stdin.close(); os.remove(WAV) if os.path.exists(WAV) else None; sys.exit(ff.wait())
