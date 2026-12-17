import cairocffi as cairo, math, random, os, json, sys
W, H = 800, 1000
HCX, HCY, HR = 400, 370, 250      # cabeza grande
MOUTH_Y = HCY + 100               # linea de la bisagra
OUT = sys.argv[1] if len(sys.argv) > 1 else 'salida'
os.makedirs(OUT, exist_ok=True)

def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i+2], 16)/255 for i in (0, 2, 4))

class P:
    def __init__(s, ctx, seed): s.c = ctx; s.r = random.Random(seed)
    def col(s, h, a=1): s.c.set_source_rgba(*hexc(h), a)
    def poly(s, pts, col, jit=2.5, close=True):
        c = s.c
        pts = [(x+s.r.uniform(-jit, jit), y+s.r.uniform(-jit, jit)) for x, y in pts]
        c.move_to(*pts[0])
        for p in pts[1:]: c.line_to(*p)
        if close: c.close_path()
        s.col(col); c.fill()
    def blob(s, cx, cy, rx, ry, col, n=40, jit=0.015, rot=0, a0=0, a1=2*math.pi):
        pts = []
        for i in range(n+1):
            t = a0+(a1-a0)*i/n
            k = 1+s.r.uniform(-jit, jit)
            x, y = rx*math.cos(t)*k, ry*math.sin(t)*k
            pts.append((cx+x*math.cos(rot)-y*math.sin(rot), cy+x*math.sin(rot)+y*math.cos(rot)))
        s.poly(pts, col, jit=0)
    def line(s, x1, y1, x2, y2, col, w):
        c = s.c; s.col(col); c.set_line_width(w); c.set_line_cap(cairo.LINE_CAP_ROUND)
        c.move_to(x1, y1); c.line_to(x2, y2); c.stroke()

# ---------- CUERPO PEQUENO ----------
def cuerpo(p, d):
    top = HCY+HR-40; bot = 860
    tw = d.get('ancho', 150); bw = tw+30+d.get('barriga', 0)
    legc = d.get('pantalon', '#3a3f4a'); shoe = d.get('zapato', '#222222')
    # piernas cortas
    p.poly([(400-70, bot-10), (400-14, bot-10), (400-18, 935), (400-74, 935)], legc)
    p.poly([(400+14, bot-10), (400+70, bot-10), (400+74, 935), (400+18, 935)], legc)
    if d.get('falda'):
        p.poly([(400-tw-10, bot-60), (400+tw+10, bot-60), (400+tw+40, bot+30), (400-tw-40, bot+30)], d['falda'])
        p.poly([(400-62, bot+30), (400-22, bot+30), (400-26, 935), (400-60, 935)], d.get('piel'))
        p.poly([(400+22, bot+30), (400+62, bot+30), (400+60, 935), (400+26, 935)], d.get('piel'))
    p.blob(400-52, 945, 40, 18, shoe); p.blob(400+52, 945, 40, 18, shoe)
    # torso
    p.poly([(400-tw, top), (400+tw, top), (400+bw, bot), (400-bw, bot)], d['camisa'])
    if d.get('barriga'):
        p.blob(400, bot-60, bw-10, 90, d['camisa'])
    # brazos cortos
    for sx in (-1, 1):
        x0 = 400+sx*tw
        p.poly([(x0, top+10), (x0+sx*55, top+60), (x0+sx*60, top+170), (x0+sx*15, top+160)], d.get('manga', d['camisa']))
        p.blob(x0+sx*40, top+180, 26, 24, d['piel'])
    for extra in d.get('ropa', []): ROPA[extra](p, d, top, bot, tw, bw)

def r_chaleco(p, d, top, bot, tw, bw):
    p.poly([(400-tw, top), (400-25, top), (400-35, bot), (400-bw, bot)], '#1c1c22')
    p.poly([(400+25, top), (400+tw, top), (400+bw, bot), (400+35, bot)], '#1c1c22')
def r_delantal(p, d, top, bot, tw, bw):
    p.poly([(400-95, top+70), (400+95, top+70), (400+120, 905), (400-120, 905)], d.get('delantal', '#f2efe6'))
def r_trapo(p, d, top, bot, tw, bw):
    p.poly([(400+tw-40, top-5), (400+tw+30, top+5), (400+tw+45, top+120), (400+tw+5, top+125)], '#d94a3a')
    for i in range(3): p.line(400+tw-30+i*22, top+10, 400+tw-20+i*22, top+110, '#f4f0e8', 6)
def r_rayas(p, d, top, bot, tw, bw):
    for sx in (-1, 1):
        x0 = 400+sx*tw
        p.line(x0+sx*18, top+30, x0+sx*48, top+165, '#ffffff', 9)
    p.line(400, top+5, 400, bot, '#d9d9d9', 5)
def r_cadena(p, d, top, bot, tw, bw):
    p.c.set_source_rgb(*hexc('#e8b820')); p.c.set_line_width(7)
    p.c.arc(400, top+25, 55, 0.3, math.pi-0.3); p.c.stroke()
def r_corbata(p, d, top, bot, tw, bw):
    p.poly([(388, top), (412, top), (425, top+130), (400, top+160), (378, top+125)], '#a2262b')
def r_periodico(p, d, top, bot, tw, bw):
    p.poly([(400+tw+5, top+120), (400+tw+110, top+105), (400+tw+120, top+230), (400+tw+15, top+245)], '#ecebe4')
    for i in range(5): p.line(400+tw+25, top+135+i*20, 400+tw+100, top+128+i*20, '#9a9a9a', 4)
def r_bata(p, d, top, bot, tw, bw):
    for i in range(14):
        x = 400+p.r.uniform(-bw+20, bw-20); y = p.r.uniform(top+30, bot-20)
        p.blob(x, y, 11, 11, p.r.choice(['#e86a8a', '#f2c94c', '#ffffff']))
def r_chupa(p, d, top, bot, tw, bw):
    p.poly([(400-tw, top), (400-30, top), (400-60, bot), (400-bw, bot)], '#2a2a2a')
    p.poly([(400+30, top), (400+tw, top), (400+bw, bot), (400+60, bot)], '#2a2a2a')
def r_chaleco_naranja(p, d, top, bot, tw, bw):
    p.poly([(400-tw+5, top+5), (400-30, top+5), (400-40, bot), (400-bw+5, bot)], '#ff7a1a')
    p.poly([(400+30, top+5), (400+tw-5, top+5), (400+bw-5, bot), (400+40, bot)], '#ff7a1a')
    p.line(400-bw+15, top+140, 400-45, top+140, '#e6e6e6', 12); p.line(400+45, top+140, 400+bw-15, top+140, '#e6e6e6', 12)
def r_pelo_pecho(p, d, top, bot, tw, bw):
    for i in range(14):
        x = 400+p.r.uniform(-60, 60); y = top+p.r.uniform(-5, 40)
        p.line(x, y, x+p.r.uniform(-8, 8), y-14, '#2a1d14', 3)
def r_bolso(p, d, top, bot, tw, bw):
    p.line(400-tw+20, top+5, 400-bw-10, top+180, '#5a3420', 6)
    p.poly([(400-bw-50, top+170), (400-bw+30, top+170), (400-bw+35, top+240), (400-bw-55, top+240)], '#8c2f5a')
def r_leopardo(p, d, top, bot, tw, bw):
    for i in range(22):
        x = 400+p.r.uniform(-bw+25, bw-25); y = p.r.uniform(top+25, bot-15)
        p.blob(x, y, 13, 10, '#5a3a1a'); p.blob(x+2, y, 6, 4, '#d9a441')
ROPA = dict(leopardo=r_leopardo, chaleco=r_chaleco, delantal=r_delantal, trapo=r_trapo, rayas=r_rayas, cadena=r_cadena, corbata=r_corbata,
            periodico=r_periodico, bata=r_bata, chupa=r_chupa, naranja=r_chaleco_naranja, pecho=r_pelo_pecho, bolso=r_bolso)

# ---------- CABEZA ----------
def ojo(p, x, y, d, lado):
    t = d.get('ojos', 'normal')
    p.blob(x, y, 30, 34, '#fbfaf5')
    p.blob(x+d.get('mira', 0), y+6, 9, 10, '#111111')
    if t in ('cansado', 'resaca'):
        p.c.save(); p.c.rectangle(x-40, y-45, 80, 42); p.c.clip()
        p.blob(x, y, 32, 36, d['piel']); p.c.restore()
        p.line(x-30, y-3, x+30, y-3, '#2b2420', 4)
    if t == 'resaca':
        p.line(x-24, y+16, x+24, y+16, '#c2484d', 2)
    if d.get('ojeras'):
        p.c.set_source_rgba(*hexc('#6b4a5a'), 0.55); p.c.set_line_width(5)
        p.c.arc(x, y+8, 32, 0.35, math.pi-0.35); p.c.stroke()
    # cejas
    ang = {'enfadado': 0.35, 'normal': 0.05, 'chulo': -0.12, 'triste': -0.3}[d.get('ceja', 'normal')]
    dx = 30; dy = dx*math.tan(ang)*lado
    p.line(x-dx, y-48-dy, x+dx, y-48+dy, d.get('pelo_col', '#2b2420'), d.get('grosor_ceja', 10))

def cabeza(p, d):
    piel = d['piel']
    # orejas
    p.blob(HCX-HR+8, HCY+20, 34, 46, piel); p.blob(HCX+HR-8, HCY+20, 34, 46, piel)
    if d.get('pendientes'):
        p.c.set_source_rgb(*hexc('#e8b820')); p.c.set_line_width(6)
        for sx in (-1, 1): p.c.arc(HCX+sx*(HR-8), HCY+90, 24, 0, 2*math.pi); p.c.stroke()
    # pelo de atras (melena)
    if d.get('pelo') in ('melena', 'coleta', 'mono', 'permanente', 'rulos'):
        extra = {'melena': (HR+30, HR+60), 'permanente': (HR+70, HR+40), 'coleta': (HR+5, HR+5), 'mono': (HR+5, HR+5), 'rulos': (HR+20, HR+10)}[d['pelo']]
        p.blob(HCX, HCY-10 if d['pelo'] != 'melena' else HCY+30, extra[0], extra[1], d['pelo_col'])
        if d['pelo'] == 'coleta': p.blob(HCX+HR+20, HCY-110, 50, 90, d['pelo_col'], rot=0.6)
        if d['pelo'] == 'mono': p.blob(HCX, HCY-HR-30, 75, 60, d['pelo_col'])
    # cara (forma)
    fx, fy = d.get('forma', (1.0, 1.0))
    p.blob(HCX, HCY, HR*fx, HR*fy, piel, n=60)
    # mofletes / colorete
    if d.get('colorete'):
        for sx in (-1, 1): p.blob(HCX+sx*150, HCY+60, 38, 22, '#e5807f')
    if d.get('nariz_roja'):
        pass
    # pelo de arriba
    pc = d.get('pelo_col', '#2b2420'); t = d.get('pelo')
    if t == 'calvo_lados' or t == 'cortinilla':
        p.blob(HCX-HR+42, HCY-60, 22, 48, pc); p.blob(HCX+HR-42, HCY-60, 22, 48, pc)
        if t == 'cortinilla':
            for i in range(4): p.line(HCX-170, HCY-150+i*16, HCX+180, HCY-200+i*14, pc, 7)
    elif t == 'rapado':
        p.blob(HCX, HCY-120, HR*0.98, HR*0.62, pc, a0=math.pi, a1=2*math.pi); p.blob(HCX, HCY-120, HR*0.98, 25, pc)
    elif t in ('corto', 'mullet', 'engominado'):
        p.blob(HCX, HCY-130, HR*1.0, HR*0.6, pc, a0=math.pi, a1=2*math.pi)
        p.poly([(HCX-HR, HCY-130), (HCX+HR, HCY-130), (HCX+HR-20, HCY-90), (HCX-HR+20, HCY-90)], pc)
        if t == 'mullet':
            p.blob(HCX-HR+5, HCY+60, 45, 130, pc); p.blob(HCX+HR-5, HCY+60, 45, 130, pc)
        if t == 'engominado':
            for i in range(5): p.line(HCX-150+i*60, HCY-215, HCX-120+i*60, HCY-110, '#5a5a66', 4)
    elif t in ('melena', 'coleta', 'mono', 'permanente', 'rulos', 'bob', 'flequillo'):
        p.blob(HCX, HCY-125, HR*1.02, HR*0.68, pc, a0=math.pi, a1=2*math.pi)
        p.poly([(HCX-HR, HCY-128), (HCX+HR, HCY-128), (HCX+HR-30, HCY-70), (HCX-HR+30, HCY-70)], pc)
        if t == 'flequillo':
            p.blob(HCX-HR+15, HCY+0, 40, 110, pc); p.blob(HCX+HR-15, HCY+0, 40, 110, pc)
        if t == 'bob':
            p.blob(HCX-HR+10, HCY+20, 50, 150, pc); p.blob(HCX+HR-10, HCY+20, 50, 150, pc)
        if t == 'rulos':
            for i in range(6):
                p.blob(HCX-200+i*80, HCY-190+abs(i-2.5)*14, 36, 36, '#f08fb0' if i % 2 else '#8fc7f0')
        if t == 'permanente':
            for i in range(9):
                a = math.pi+math.pi*i/8; p.blob(HCX+math.cos(a)*HR, HCY-60+math.sin(a)*HR*0.95, 55, 55, pc)
    # gorros
    g = d.get('gorro')
    if g == 'gorra_plana':
        p.blob(HCX, HCY-140, HR*1.02, HR*0.55, '#5e5448', a0=math.pi, a1=2*math.pi)
        p.poly([(HCX-HR, HCY-145), (HCX+HR+40, HCY-150), (HCX+HR+20, HCY-110), (HCX-HR, HCY-115)], '#4c443a')
    elif g == 'boina':
        p.blob(HCX+10, HCY-185, HR*0.95, 85, '#1d1d24'); p.blob(HCX+10, HCY-275, 10, 22, '#1d1d24')
    elif g == 'gorro_lana':
        p.blob(HCX, HCY-140, HR*1.03, HR*0.72, '#2f6b4f', a0=math.pi, a1=2*math.pi)
        p.poly([(HCX-HR-5, HCY-150), (HCX+HR+5, HCY-150), (HCX+HR+5, HCY-100), (HCX-HR-5, HCY-100)], '#24563f')
    elif g == 'bandana':
        p.blob(HCX, HCY-140, HR*1.02, HR*0.6, '#20304d', a0=math.pi, a1=2*math.pi)
        p.poly([(HCX-HR, HCY-145), (HCX+HR, HCY-145), (HCX+HR, HCY-110), (HCX-HR, HCY-110)], '#20304d')
        for i in range(6): p.blob(HCX-180+i*70, HCY-190, 9, 9, '#ffffff')
    # ojos
    ex = d.get('sep_ojos', 85)
    ojo(p, HCX-ex, HCY-20, d, -1); ojo(p, HCX+ex, HCY-20, d, 1)
    if d.get('uniceja'):
        p.line(HCX-ex-30, HCY-70, HCX+ex+30, HCY-70, d['pelo_col'], 12)
    # gafas
    gf = d.get('gafas')
    if gf == 'sol':
        for sx in (-1, 1): p.blob(HCX+sx*ex, HCY-15, 52, 40, '#121218')
        p.line(HCX-ex+45, HCY-25, HCX+ex-45, HCY-25, '#121218', 8)
    elif gf == 'sol_cabeza':
        for sx in (-1, 1): p.blob(HCX+sx*80, HCY-150, 48, 28, '#121218')
        p.line(HCX-40, HCY-150, HCX+40, HCY-150, '#121218', 7)
    elif gf in ('pasta', 'culo_vaso'):
        p.c.set_source_rgb(*hexc('#1a1a1a')); p.c.set_line_width(9 if gf == 'pasta' else 6)
        for sx in (-1, 1):
            p.c.arc(HCX+sx*ex, HCY-18, 48 if gf == 'pasta' else 44, 0, 2*math.pi); p.c.stroke()
        p.line(HCX-ex+48, HCY-20, HCX+ex-48, HCY-20, '#1a1a1a', 7)
    # nariz
    nz = d.get('nariz', 'normal')
    if nz == 'gorda': p.blob(HCX, HCY+40, 42, 34, d.get('nariz_col', '#d98a6e'))
    elif nz == 'roja': p.blob(HCX, HCY+40, 40, 34, '#d2524e')
    elif nz == 'larga': p.poly([(HCX-8, HCY+0), (HCX+40, HCY+60), (HCX-10, HCY+62)], d.get('nariz_col', '#d98a6e'))
    else: p.blob(HCX, HCY+42, 22, 16, d.get('nariz_col', '#d98a6e'))
    if d.get('lunar'): p.blob(HCX+110, HCY+50, 9, 9, '#3b2418')
    barba_dias(p, d)
    # bigote (va en la mitad de arriba)
    b = d.get('bigote')
    if b == 'grande':
        p.blob(HCX-60, MOUTH_Y-34, 75, 26, d['pelo_col'], rot=0.12); p.blob(HCX+60, MOUTH_Y-34, 75, 26, d['pelo_col'], rot=-0.12)
    elif b == 'fino':
        p.blob(HCX, MOUTH_Y-26, 70, 11, d['pelo_col'])
    # labio inferior / boca cerrada + barbilla (mitad de abajo)
    if d.get('barba'):
        p.c.save(); p.c.rectangle(0, MOUTH_Y, W, H); p.c.clip()
        p.blob(HCX, HCY, HR*fx, HR*fy, d['pelo_col'], n=60); p.c.restore()
    m = d.get('boca', 'seria')
    if m == 'seria': p.line(HCX-55, MOUTH_Y+8, HCX+55, MOUTH_Y+8, '#5a2a26', 6)
    elif m == 'asco':
        p.c.set_source_rgb(*hexc('#5a2a26')); p.c.set_line_width(6); p.c.arc(HCX, MOUTH_Y+45, 55, math.pi*1.2, math.pi*1.8); p.c.stroke()
    elif m == 'ladeada': p.line(HCX-50, MOUTH_Y+12, HCX+60, MOUTH_Y+2, '#5a2a26', 6)
    elif m == 'sonrisa':
        p.c.set_source_rgb(*hexc('#5a2a26')); p.c.set_line_width(6); p.c.arc(HCX, MOUTH_Y-20, 55, math.pi*0.2, math.pi*0.8); p.c.stroke()
    if d.get('labios'):
        p.blob(HCX, MOUTH_Y+12, 50, 12, d['labios'])
    if d.get('palillo'):
        p.line(HCX+25, MOUTH_Y+12, HCX+165, MOUTH_Y+6, '#f0d49a', 9)
    if d.get('chicle'):
        p.blob(HCX+70, MOUTH_Y+14, 22, 18, '#f28fb8')

def barba_dias(p, d):
    if not d.get('barba_dias'): return
    fx, fy = d.get('forma', (1.0, 1.0))
    c = p.c; c.save(); c.translate(HCX, HCY); c.scale(fx, fy); c.arc(0, 0, HR-6, 0, 2*math.pi); c.restore(); c.clip()
    c.set_source_rgba(*hexc('#3c4050'), 0.22); c.rectangle(0, MOUTH_Y-30, W, H); c.fill()
    for i in range(70):
        x = HCX+p.r.uniform(-HR*0.8, HR*0.8); y = p.r.uniform(MOUTH_Y-25, HCY+HR*0.95)
        c.set_source_rgba(*hexc('#2a2c36'), 0.5); c.arc(x, y, 2.2, 0, 2*math.pi); c.fill()
    c.reset_clip()

def render(d, seed):
    """devuelve superficies: cuerpo, cabeza completa"""
    sb = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); p = P(cairo.Context(sb), seed); cuerpo(p, d)
    sh = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); p = P(cairo.Context(sh), seed+7)
    # cabeza sin barba_dias primero (barba_dias por encima de la cara pero debajo de ojos: simplificamos: encima de todo, transparente)
    cabeza(p, d)
    return sb, sh

def split(sh):
    top = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(top)
    c.rectangle(0, 0, W, MOUTH_Y); c.clip(); c.set_source_surface(sh); c.paint()
    jaw = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(jaw)
    c.rectangle(0, MOUTH_Y, W, H); c.clip(); c.set_source_surface(sh); c.paint()
    return top, jaw

def compose(sb, top, jaw, ang=0.0, sombra=True):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s)
    piv = (HCX-HR+10, MOUTH_Y)
    def tf(a):
        if a: c.translate(*piv); c.rotate(-a); c.translate(-piv[0], -piv[1])
    if sombra:
        for surf, a in ((sb, 0), (jaw, 0), (top, ang)):
            c.save(); c.translate(6, 7); tf(a); c.set_source_rgba(0, 0, 0, 0.2); c.mask_surface(surf); c.restore()
    c.set_source_surface(sb); c.paint(); c.set_source_surface(jaw); c.paint()
    if ang:
        c.save(); c.arc(HCX, HCY, HR-4, 0, 2*math.pi); c.clip()
        L = 2*HR
        c.move_to(*piv); c.line_to(piv[0]+L*math.cos(ang), piv[1]-L*math.sin(ang)); c.line_to(piv[0]+L, piv[1]); c.close_path()
        c.set_source_rgb(*hexc('#2a0e10')); c.fill(); c.restore()
    c.save(); tf(ang); c.set_source_surface(top); c.paint(); c.restore()
    return s

def save(surf, path):
    surf.write_to_png(path)

if __name__ == '__main__':
    pers = json.load(open(os.path.join(os.path.dirname(__file__), 'personajes.json'), encoding='utf-8'))
    for i, d in enumerate(pers):
        sb, sh = render(d, 1000+i*31)
        top, jaw = split(sh)
        base = os.path.join(OUT, d['id'])
        save(sb, base+'-cuerpo.png'); save(top, base+'-cabeza-arriba.png'); save(jaw, base+'-cabeza-abajo.png')
        save(compose(sb, top, jaw), base+'.png')
        save(compose(sb, top, jaw, math.radians(22)), base+'-hablando.png')
    print('ok', len(pers))
