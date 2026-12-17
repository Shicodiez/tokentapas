"""Personajes de recortes por piezas: piernas, torso, brazos y cabeza con boca de bisagra.
Animacion a saltos (a «doses», como los recortes clasicos)."""
import cairocffi as cairo, math, json, os, sys, io, importlib.util
from PIL import Image
AQUI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('dib', os.path.join(AQUI, 'dibujar.py'))
sys_argv = sys.argv; sys.argv = ['x', '/tmp']; dib = importlib.util.module_from_spec(spec); spec.loader.exec_module(dib); sys.argv = sys_argv
W, H, HCX, HCY, HR, MOUTH_Y = dib.W, dib.H, dib.HCX, dib.HCY, dib.HR, dib.MOUTH_Y
TOP = HCY+HR-40; BOT = 860

def surf(): return cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)

def piezas(d, seed):
    tw = d.get('ancho', 150); bw = tw+30+d.get('barriga', 0)
    legc = d.get('pantalon', '#3a3f4a'); shoe = d.get('zapato', '#222222'); ropa = d.get('ropa', [])
    out = {}
    for lado, sx in (('pierna_i', -1), ('pierna_d', 1)):
        s = surf(); p = dib.P(cairo.Context(s), seed+(3 if sx < 0 else 5))
        col = d['piel'] if d.get('falda') else legc
        p.poly([(400+sx*14, BOT-40), (400+sx*70, BOT-40), (400+sx*74, 935), (400+sx*18, 935)], col)
        p.blob(400+sx*52, 945, 40, 18, shoe); out[lado] = s
    s = surf(); p = dib.P(cairo.Context(s), seed+11)
    p.poly([(400-tw, TOP), (400+tw, TOP), (400+bw, BOT), (400-bw, BOT)], d['camisa'])
    if d.get('barriga'): p.blob(400, BOT-60, bw-10, 90, d['camisa'])
    if d.get('falda'):
        p.poly([(400-bw-5, BOT-70), (400+bw+5, BOT-70), (400+bw+30, BOT+30), (400-bw-30, BOT+30)], d['falda'])
    for e in ropa:
        if e in ('periodico',): continue
        if e == 'rayas': p.line(400, TOP+5, 400, BOT, '#d9d9d9', 5); continue
        dib.ROPA[e](p, d, TOP, BOT, tw, bw)
    out['torso'] = s
    for lado, sx in (('brazo_i', -1), ('brazo_d', 1)):
        s = surf(); p = dib.P(cairo.Context(s), seed+(17 if sx < 0 else 19)); x0 = 400+sx*tw
        p.poly([(x0-sx*10, TOP+5), (x0+sx*55, TOP+50), (x0+sx*60, TOP+170), (x0+sx*15, TOP+160)], d.get('manga', d['camisa']))
        if 'rayas' in ropa: p.line(x0+sx*20, TOP+30, x0+sx*46, TOP+160, '#ffffff', 9)
        p.blob(x0+sx*40, TOP+180, 26, 24, d['piel'])
        if 'periodico' in ropa and sx > 0:
            p.poly([(x0+5, TOP+150), (x0+110, TOP+135), (x0+120, TOP+260), (x0+15, TOP+275)], '#ecebe4')
            for i in range(5): p.line(x0+25, TOP+165+i*20, x0+100, TOP+158+i*20, '#9a9a9a', 4)
        out[lado] = s
    s = surf(); p = dib.P(cairo.Context(s), seed+7); dib.cabeza(p, d)
    out['arriba'], out['abajo'] = dib.split(s)
    out['tw'] = tw
    return out

def pose(pz, t, habla, vol, fase=0.0):
    """t en segundos; habla: si esta hablando; vol 0..1 volumen de la voz"""
    # a «doses»: congelar el tiempo en pasos de 1/12 s
    t = math.floor(t*12)/12 + fase
    k = 1.0 if habla else 0.2
    # estilo recortes clasico: cada silaba = bote del cuerpo + tapa de la cabeza muy abierta
    sil = abs(math.sin(t*math.pi*3.2))          # ~6 silabas por segundo
    return dict(
        bote=-(sil*22 if habla else abs(math.sin(t*2))*4),
        torso=(math.sin(t*4.3)*9) if habla else math.sin(t*1.5)*2,
        brazo_i=(-20 + math.sin(t*7.1)*45) * k,
        brazo_d=(20 + math.sin(t*6.3+1.3)*48) * k,
        pierna_i=(math.sin(t*9)*10) * k,
        pierna_d=(-math.sin(t*9)*10) * k,
        boca=(12 + 36*vol*sil) if habla and vol*sil > 0.12 else 0.0,
    )

def dibujar(pz, ps, sombra=True):
    s = surf(); c = cairo.Context(s); tw = pz['tw']
    hip = (400, BOT-30)
    PASADA = [1]
    def pieza(sf, ang=0.0, piv=(0, 0), extra=None):
        for capa in ((PASADA[0], 0),):
            if capa[0] and not sombra: continue
            c.save()
            if capa[0]: c.translate(6, 7)
            c.translate(0, ps['bote'])
            if extra: extra()
            if ang: c.translate(*piv); c.rotate(math.radians(ang)); c.translate(-piv[0], -piv[1])
            if capa[0]: c.set_source_rgba(0, 0, 0, 0.2); c.mask_surface(sf)
            else: c.set_source_surface(sf); c.paint()
            c.restore()
    def cuerpo_tf():  # todo lo de arriba gira con el torso, desde la cadera
        c.translate(*hip); c.rotate(math.radians(ps['torso'])); c.translate(-hip[0], -hip[1])
    for PASADA[0] in (1, 0):
        pieza(pz['pierna_i'], ps['pierna_i'], (400-42, BOT-40))
        pieza(pz['pierna_d'], ps['pierna_d'], (400+42, BOT-40))
        pieza(pz['torso'], extra=cuerpo_tf)
        pieza(pz['brazo_i'], ps['brazo_i'], (400-tw, TOP+20), extra=cuerpo_tf)
        pieza(pz['brazo_d'], -ps['brazo_d'], (400+tw, TOP+20), extra=cuerpo_tf)
        pieza(pz['abajo'], extra=cuerpo_tf)
        piv = (HCX-HR+10, MOUTH_Y)
        if ps['boca']:
            a = math.radians(ps['boca'])
            c.save(); c.translate(0, ps['bote']); cuerpo_tf()
            c.save(); c.arc(HCX, HCY, HR-4, 0, 2*math.pi); c.clip()
            L = 2*HR; c.move_to(*piv); c.line_to(piv[0]+L*math.cos(a), piv[1]-L*math.sin(a)); c.line_to(piv[0]+L, piv[1]); c.close_path()
            c.set_source_rgb(0.165, 0.055, 0.063); c.fill(); c.restore(); c.restore()
        def tapa():
            cuerpo_tf()
            if ps['boca']: c.translate(*piv); c.rotate(-math.radians(ps['boca'])); c.translate(-piv[0], -piv[1])
        pieza(pz['arriba'], extra=tapa)
    return s

def a_pil(s):
    b = io.BytesIO(); s.write_to_png(b); b.seek(0); return Image.open(b).convert('RGBA')

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'anim'; os.makedirs(out, exist_ok=True)
    pers = {d['id']: d for d in json.load(open(os.path.join(AQUI, 'personajes.json'), encoding='utf-8'))}
    reparto = ['cliente-02', 'camarero', 'clienta-01']
    pzs = [piezas(pers[i], 1000+list(pers).index(i)*31) for i in reparto]
    # turnos de habla: cada uno ~1,3 s; volumen falso tipo voz
    turnos = [(0.0, 1.3, 0), (1.3, 2.8, 1), (2.8, 4.0, 2), (4.0, 5.2, 1)]
    fps = 24; n = int(5.2*fps); frames = []
    for f in range(n):
        t = f/fps
        canvas = Image.new('RGBA', (1200, 560), '#f2e8d5')
        for j, pz in enumerate(pzs):
            habla = any(a <= t < b and q == j for a, b, q in turnos)
            tt = math.floor(t*12)/12
            vol = abs(math.sin(tt*17+j))*0.6+abs(math.sin(tt*5.3))*0.4
            im = a_pil(dibujar(pz, pose(pz, t, habla, vol, fase=j*1.7))).resize((380, 475))
            canvas.alpha_composite(im, (j*400+10, 70))
        frames.append(canvas.convert('RGB'))
    frames[0].save(os.path.join(out, 'muestra-movimiento.gif'), save_all=True, append_images=frames[1:], duration=int(1000/fps), loop=0)
    frames[30].save(os.path.join(out, 'fotograma.png'))
    print('ok', n)
