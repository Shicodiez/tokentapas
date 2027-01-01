"""Vídeo didáctico (prueba, 1 ene 2027): arriba una pantalla animada con los pasos y abajo el camarero que lo explica.
Reutiliza los muñecos, el bar, la voz y los subtítulos de render.py. Uso: python montar.py guion.json carpeta_voz salida.mp4 [--ver 1,2,3 hoja.jpg]
"""
import json, math, os, random, subprocess, sys
import numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__)); VID = os.path.dirname(AQUI); sys.path.insert(0, VID)
import escena as esc
g = json.load(open(sys.argv[1], encoding='utf-8')); voz = sys.argv[2]; V = {f['id']: f for f in json.load(open(voz+'/voces.json', encoding='utf-8'))['frases']}
t = .05; FS = []
for f in g['frases']:
    d = V[f['id']]; FS.append(dict(id=f['id'], quien='camarero', archivo=d['archivo'], ini=t, fin=t+d['dur'], trozos=[[[p, u+t, w+t, n] for p, u, w, n in tr] for tr in esc.trocear(d['palabras'])])); t += d['dur']+.16
F = {f['id']: f for f in FS}; DUR = round((FS[-1]['fin']+.5)*30)/30; WAV = sys.argv[3]+'.wav'
def cuando(fr, palabra, mas=0.):
    k = ''.join(esc.llano(palabra)); return next((p[1] for tr in F[fr]['trozos'] for p in tr if ''.join(esc.llano(p[0])) == k), F[fr]['ini'])+mas
# --- render.py hasta donde empieza a dibujar por su cuenta ---
src = open(VID+'/render.py', encoding='utf-8').read().split("ESC = json.load(open(sys.argv[1]")[0]
G = dict(__name__='render', __file__=VID+'/render.py'); exec(compile(src, 'render.py', 'exec'), G)
G['ESC'] = dict(semilla=g['semilla'], decorado=dict(espejo=['NO SE ADMITEN', 'QUEJAS'], puerta=['WC', 'OCUPADO'], tapas='(de ayer)'), pizarra=['TRUCO DE HOY', 'UN PDF QUE', 'SE ESCUCHA'],
    voz=[dict(quien='camarero', ini=f['ini'], fin=f['fin'], trozos=f['trozos']) for f in FS], gestos=[dict(quien='camarero', ini=DUR-.4, fin=DUR, abre=.9, modo='arriba')], rotulo=dict(lineas=['¿SABÍAS QUE', 'TU PDF HABLA?'], fin=F['gancho']['fin']), props=dict(cartel=1e9))
cairo, W, H, FPS, PASO, dib, anim, iconos, mano, carton, celo, monigote, bicho, rebote, suave = (G[k] for k in 'cairo W H FPS PASO dib anim iconos mano carton celo monigote bicho rebote suave'.split())
PERS = {p['id']: p for p in json.load(open(VID+'/piezas/personajes.json', encoding='utf-8'))}
PZ = {q: anim.piezas(PERS[q], 1000+i*31) for i, q in enumerate(('camarero', 'cliente-01', 'clienta-01'))}; [G['ensuciar'](PZ[q], q) for q in PZ]
S = G['preparar']()
# --- sonido: la voz y unos ruiditos de cartón hechos por código ---
RUIDOS = []
def ruido(t, tipo='clic'): RUIDOS.append((t, tipo)); return t
P = {k: cuando(*v) for k, v in dict(convierte=('que', 'convierte'), charla=('que', 'charla.'), cuaderno=('p1', 'cuaderno,'), anadir=('p1', 'añadir'), sube=('p1', 'sube'), pulsa=('p2', 'Pulsa'), resumen=('p2', 'resumen'), idioma=('p2', 'idioma.'), generar=('p3', 'generar'), fregar=('p3', 'fregar,'),
    dos=('res', 'dos'), descargar=('res', 'descargar.'), comentan=('ojo', 'comentan,'), pata=('ojo', 'pata.'), original=('ojo', 'original.'), guarda=('fin', 'Guárdatelo,')).items()}
for k in ('anadir', 'resumen', 'idioma', 'generar', 'descargar'): ruido(P[k]+.25)
for k in ('que', 'p1', 'p2', 'p3', 'res', 'ojo', 'fin'): ruido(F[k]['ini']-.08, 'pasa')
for k in ('sube', 'comentan', 'pata', 'original'): ruido(P[k], 'golpe')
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
        r = (t-toque-.25)*260; c.set_source_rgba(1, .35, .2, 1-(t-toque-.25)/.35); c.set_line_width(9); c.arc(x1, y1, 20+r, 0, 7); c.stroke()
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

def sc_que(c, t, k):
    f = F['que']; ventana(c, 'Gemini Notebook'); q = t-f['ini']; a = P['convierte']-f['ini']
    for i, (s, col, x) in enumerate((('DE GOOGLE', AZUL, 250), ('GRATIS', VERDE, 690))):
        e = rebote(q-(.9+i*.75))
        if e > 0: c.save(); c.translate(x, 190); c.scale(e, e); c.rotate((-.05, .05)[i]); caja(c, -170, -52, 340, 104, col, 40+i); texto(c, s, 0, 4, 58, '#fffaf0'); c.restore()
    if q < a+.25:
        for i in range(6): p = rebote(q-.1-i*.09); hoja(c, 470+(i-2.5)*30, 560+900*(1-p)+i*4, (i-2.5)*.07+math.sin(k*.4+i)*.02, 1.5, seed=3+i)
    else:
        z = max(.01, suave((q-a-.25)/.45)); hoja(c, 200, 520, -.08, 1.5-.25*z); 
        for i in range(3): dib.P(c, 60+i).poly([(340+i*52, 480), (372+i*52, 520), (340+i*52, 560)], ROJO if (k//2) % 3 == i else '#d8c6a2', 2)
        c.save(); c.translate(700, 520); c.scale(z, z); dib.P(c, 66).blob(0, 0, 200, 150, MOSTAZA); dib.P(c, 66).poly([(-60, 120), (20, 130), (-90, 220)], MOSTAZA, 2); ondas(c, -130, 0, 280, k, 12, 80); c.restore()
        texto(c, 'de papel…', 200, 730, 54); texto(c, '…a charla', 700, 790, 54)
def sc_p1(c, t, k):
    f = F['p1']; ventana(c, 'Cuaderno nuevo'); numero(c, 1, t, f['ini'])
    boton(c, '+  Añadir fuentes', 210, 140, 560, 110, AZUL, t, P['anadir'], 21, 58)
    caja(c, 90, 320, 760, 430, '#e9dfc3', 22, False); q = t-P['sube']
    if q < 0: texto(c, 'aquí van tus papeles', 470, 535, 50, '#a8987a')
    else:
        p = min(1, q/.3); y = -300+830*p*p-(math.sin(min(1, max(0, (q-.3)/.25))*math.pi)*40 if q > .3 else 0); hoja(c, 225, y, .05*math.sin(k*.5), 1.35)
        if q > .35: texto(c, 'informe.pdf', 365, 450, 58, izq=True); c.rectangle(365, 510, 440, 42); c.set_source_rgb(*G['hexc']('#cdbf9d')); c.fill(); dib.P(c, 5).poly([(365, 510), (365+440*suave((q-.35)/.7), 510), (365+440*suave((q-.35)/.7), 552), (365, 552)], VERDE, 1)
        if q > 1.0: e = max(.01, rebote(q-1.0)); c.save(); c.translate(585, 650); c.scale(e, e); texto(c, '¡Dentro!', 0, 0, 80, VERDE); c.restore()
    dedo(c, 800, 700, 560, 205, t, P['anadir'])
def sc_p2(c, t, k):
    f = F['p2']; ventana(c, 'Studio'); numero(c, 2, t, f['ini']); idi = P['idioma']-.35
    if t < idi:
        for i, (x, y) in enumerate(((210, 140), (560, 140), (210, 430), (560, 430))):
            if i == 0: continue
            caja(c, x, y, 310, 250, '#e9dfc3', 23+i); dib.P(c, 24+i).line(x+50, y+110, x+260, y+110, '#cdbf9d', 16); dib.P(c, 25+i).line(x+50, y+160, x+190, y+160, '#cdbf9d', 16)
        kz = 1.06+.03*math.sin(k*.8); c.save(); c.translate(365, 265); c.scale(kz, kz); caja(c, -165, -130, 330, 260, VERDE, 29, borde='#ff5a36' if t > P['resumen']+.25 else None)
        c.save(); c.translate(0, -50); c.scale(.62, .62); iconos.pintar(c, dib.P(c, 8), 'altavoz', '#fffaf0', VERDE); c.restore(); texto(c, 'Resumen', 0, 48, 54, '#fffaf0'); texto(c, 'de audio', 0, 98, 50, '#fffaf0'); c.restore(); dedo(c, 850, 780, 400, 300, t, P['resumen'])
    else:
        texto(c, 'Resumen de audio', 560, 190, 62); texto(c, 'Idioma', 110, 350, 58, izq=True); ya = t > P['idioma']+.3
        caja(c, 110, 400, 720, 110, '#fffdf4', 31, borde='#ff5a36' if ya else None); texto(c, 'Español' if ya else 'English', 150, 458, 64, izq=True); dib.P(c, 32).poly([(745, 435), (795, 435), (770, 475)], TINTA, 1)
        texto(c, 'y más de 80 idiomas', 470, 610, 52, '#8a6a3a'); dedo(c, 850, 800, 640, 465, t, P['idioma']+.05)
def plato(c, x, y, k_=1., seed=3): c.save(); c.translate(x, y); c.scale(k_, k_*.9); q = dib.P(c, seed); q.blob(0, 0, 120, 120, '#f4f0e2'); q.blob(0, 0, 82, 82, '#dcd4bd'); q.blob(-30, -26, 30, 22, '#ffffff'); c.restore()
def sc_p3(c, t, k):
    f = F['p3']; ventana(c, 'Resumen de audio'); numero(c, 3, t, f['ini']); fr = P['fregar']-.15
    boton(c, 'Generar', 250, 135, 440, 120, ROJO, t, P['generar'], 33, 74); q = t-P['generar']-.3
    if q > 0:
        caja(c, 90, 320, 760, 60, '#cdbf9d', 34, False); z = 760*min(.97, 1-math.exp(-q*.75)); dib.P(c, 35).poly([(90, 320), (90+z, 320), (90+z, 380), (90, 380)], VERDE, 1)
    if t > fr:
        q = t-fr; caja(c, 420, 430, 440, 380, '#5f8f9c', 36); dib.P(c, 37).poly([(420, 690), (860, 690), (860, 810), (420, 810)], '#44707c', 2)
        for i in range(4):
            p = rebote(q-i*.16)
            if p > 0: plato(c, 620, 700-i*26-700*max(0, 1-p), .95, 3+i)
        r = random.Random(4)
        for i in range(16): x, v, z = r.uniform(430, 850), r.uniform(50, 130), r.uniform(12, 34); y = 760-((q*v+r.uniform(0, 330)) % 330); c.set_source_rgba(.72, .88, .93, .75); c.arc(x+math.sin(q*3+i)*12, y, z, 0, 7); c.fill(); c.set_source_rgba(1, 1, 1, .9); c.arc(x-z*.3, y-z*.3, z*.28, 0, 7); c.fill()
        c.save(); c.translate(240, 580); dib.P(c, 1).blob(0, 0, 135, 135, TINTA); dib.P(c, 1).blob(0, 0, 112, 112, '#fffdf4'); a = q*5; dib.P(c, 2).line(0, 0, 84*math.sin(a), -84*math.cos(a), TINTA, 12); dib.P(c, 2).line(0, 0, 52*math.sin(a/12+1), -52*math.cos(a/12+1), ROJO, 15); c.restore()
def sc_res(c, t, k):
    ventana(c, 'informe.pdf, en charla'); tu = (k//11) % 2; d = P['descargar']
    c.save(); c.rectangle(6, 84, PW-12, 480); c.clip(); dib.P(c, 41).poly([(0, 84), (PW, 84), (PW, 564), (0, 564)], '#d9b27a', 1)
    charlan(c, 'cliente-01', 250, 92, .62, t, k, tu == 0); charlan(c, 'clienta-01', 690, 92, .62, t, k, tu == 1); dib.P(c, 42).poly([(0, 500), (PW, 500), (PW, 564), (0, 564)], '#8a5a34', 2); c.restore()
    dib.P(c, 43).blob(100, 650, 46, 46, ROJO); dib.P(c, 44).poly([(86, 622), (86, 678), (130, 650)], '#fffaf0', 1); ondas(c, 180, 650, 700, k, 34, 44)
    boton(c, 'Descargar', 270, 722, 400, 100, AZUL, t, d, 45, 60); dedo(c, 850, 1000, 480, 775, t, d)
ESCENAS = dict(que=sc_que, p1=sc_p1, p2=sc_p2, p3=sc_p3, res=sc_res)

def escena(k):
    t = k/PASO; s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s); r = random.Random(k); PAD = G['PAD']
    fr = next((f['id'] for f, n in zip(FS, FS[1:]+[None]) if n is None or t < n['ini']-.08), 'fin'); ps = G['pose']('camarero', t, k, None); q = t-F[fr]['ini']+.08
    c.translate(540, 900); c.rotate(math.sin(k*.31)*.006); c.translate(-540+math.sin(k*.23)*5, -900+math.sin(k*.37)*5)
    if fr in ESCENAS:
        c.save(); c.translate(540, 900); c.scale(1.08, 1.08); c.translate(-540, -900); c.set_source_surface(S['fondo-camarero'], -PAD, -PAD); c.paint(); c.restore(); c.set_source_rgba(.07, .03, .02, .45); c.paint()
        c.save(); c.translate(178, 1168); c.scale(.9, .9); monigote(c, PZ['camarero'], 'camarero', ps); c.restore(); c.set_source_surface(S['barra-camarero'], -PAD, -PAD+300); c.paint()
        baja = 1-rebote(q*1.5) if fr == 'que' else 0; c.save(); c.translate(PX, PY-1300*baja); c.translate(PW/2, 0); c.rotate(math.sin(k*.25)*.006); c.translate(-PW/2, 0)
        for x in (150, PW-150): dib.P(c, 2).line(x, 10, x, -700, '#f4f0e2', 6)
        ESCENAS[fr](c, t, k); c.restore()
    else:
        z = dict(gancho=1.42-.22*suave(q/.5), ojo=1.1+.05*q/6, fin=1.02)[fr]; c.save(); c.translate(540, 1000); c.scale(z, z); c.rotate(math.sin(k*.2)*.01); c.translate(-540, -1000)
        c.set_source_surface(S['fondo-camarero'], -PAD, -PAD); c.paint(); c.save(); c.translate(92, 470 if fr != 'fin' else 690); c.scale(1.12, 1.12); monigote(c, PZ['camarero'], 'camarero', ps); c.restore()
        c.set_source_surface(S['barra-camarero'], -PAD, -PAD+(0 if fr != 'fin' else 215)); c.paint(); c.restore()
        if fr == 'gancho':   # el tocho de papeles cae encima de la barra
            for i in range(15):
                p = min(1, max(0, t-.15-i*.04)/.2)
                if p > 0: hoja(c, 250+(i % 3)*12-10, 1330-i*20-(1-p*p)*1400, (-.5+(i*37 % 10)/10)*.25+1.57, 1.25, '' if i < 8 else '', 3+i)
        if fr == 'ojo':
            for i, (a, s_, sub, col) in enumerate(((P['comentan'], 'LO COMENTAN', 'no lo leen entero', '#c79a62'), (P['pata'], 'SE EQUIVOCAN', 'a veces', '#c79a62'), (P['original'], 'MIRA EL ORIGINAL', 'si es importante', MOSTAZA))):
                e = rebote(t-a+.1)
                if e > 0: carton(c, 540, 432-800*(1-e) if t < (P['pata'], P['original'], 1e9)[i]-.1 else -900, 800, 190, [(s_, -30, 82 if len(s_) < 14 else 70), (sub, 50, 52)], 20+i, math.sin(k*.4)*.02, col, hilos=(1, 1))
        if fr == 'fin':
            e = rebote(q*1.3); y = 505-1100*(1-e); carton(c, 540, y, 900, 620, [], 44, math.sin(k*.3)*.008, '#f6efd9', hilos=(1, 1)); c.save(); c.translate(540, y)
            texto(c, 'DE PDF A CHARLA', 0, -240, 80, ROJO)
            for i, l in enumerate(('1. Añadir fuentes: tu PDF', '2. Resumen de audio', '3. Generar y a esperar')): texto(c, l, -400, -125+i*92, 62, izq=True)
            dib.P(c, 4).line(-400, 155, 400, 155, '#b9ad98', 5); texto(c, 'tokentapas.com', 0, 232, 100, ROJO); c.restore()
    return np.frombuffer(s.get_data(), np.uint8).reshape(H, s.get_stride())[:, :W*4].reshape(H, W, 4)[..., :3].copy(), dict(tipo='camarero', fr=fr)
# los subtítulos van donde no tapan: debajo de la pantalla en los pasos, abajo en lo demás
rot = src[src.index('def rotulos'):]; rot = rot.replace('linea(partes, 1545,', 'linea(partes, SUB_Y,').replace('(1420, 1660)', '(SUB_Y-125, SUB_Y+115)'); exec(compile(rot, 'rotulos', 'exec'), G)
_linea = None
def cuadro(f, cache={}):
    k = int(f/FPS*PASO+1e-6)
    if cache.get('k') != k: cache['k'] = k; cache['e'] = escena(k)
    im, pl = cache['e']; G['SUB_Y'] = 1205 if pl['fr'] in ESCENAS else 1545
    G['ESC']['props']['cartel'] = 1e9 if pl['fr'] in ('gancho', 'ojo') else -1   # en la pantalla la web va en la barra de la ventana
    return G['rotulos'](G['pelicula'](im, f, pl), f)
if '--ver' in sys.argv:
    import cv2; i = sys.argv.index('--ver'); ims = [cv2.resize(cuadro(int(float(x)*FPS)), (360, 640), interpolation=cv2.INTER_AREA) for x in sys.argv[i+1].split(',')]; n = 6; ims += [np.zeros_like(ims[0])]*(-len(ims) % n); cv2.imwrite(sys.argv[i+2], np.vstack([np.hstack(ims[j:j+n]) for j in range(0, len(ims), n)])); print('dura', DUR)
else:
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', WAV, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-maxrate', '6500k', '-bufsize', '10M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', sys.argv[3]], stdin=subprocess.PIPE)
    for f in range(round(DUR*FPS)): ff.stdin.write(cuadro(f).tobytes())
    ff.stdin.close(); sys.exit(ff.wait())
