"""Dibujos del test «¿Qué IA te pega?» (17 dic 2026): el camarero de los vídeos sirviendo la tapa de cada IA.
Papel recortado hecho por código, sin IA. Solo hace falta volver a pasarlo si cambia un dibujo.
Uso: pip install cairocffi opencv-python-headless pillow numpy && python agentes/test/dibujar.py
Deja src/lib/test-ia/<slug>.png (para las tarjetas) y public/camarero-test.webp (para la página del test)."""
import io, json, math, os, random, sys
import cairocffi as cairo
from PIL import Image
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); V = os.path.join(RAIZ, 'agentes/videos/')
src = open(V+'render.py', encoding='utf-8').read()
A, B = '# ---------- decorado ----------', 'ESC = '
antes = '\n'.join(l for l in src[:src.index(A)].split('\n') if not l.startswith(B))
R = {'__file__': V+'render.py', '__name__': 'render'}; exec(compile(antes, 'render', 'exec'), R)
dib, anim = R['dib'], R['anim']
PERS = json.load(open(V+'piezas/personajes.json', encoding='utf-8')); cam = PERS[0]
PZ = anim.piezas(cam, 1000); R['ensuciar'](PZ, 'camarero')

def plato(p, barro=False):
    if barro: p.blob(0, 60, 250, 78, '#7a3418', jit=.03); p.blob(0, 44, 238, 64, '#c2643a', jit=.03); p.blob(0, 42, 208, 50, '#5a2410', jit=.03)
    else: p.blob(0, 56, 258, 76, '#c9c2b0', jit=.02); p.blob(0, 46, 254, 70, '#f4efe2', jit=.02); p.blob(0, 42, 196, 48, '#e2dac6', jit=.02)
def tortilla(p):
    plato(p); p.poly([(-170, 30), (40, -70), (185, 30), (30, 74)], '#f0b93c', 3); p.poly([(-170, 30), (30, 74), (30, 4), (-165, -42)], '#f7d470', 3); p.poly([(30, 74), (185, 30), (180, -42), (30, 4)], '#eec257', 3)
    p.poly([(-165, -42), (40, -128), (180, -42), (30, 4)], '#d9952a', 3)
    for x, y, r in ((-60, -50, 20), (30, -86, 17), (80, -50, 22), (10, -34, 15)): p.blob(x, y, r, r*.5, '#b3701b')
    for x, y in ((-110, 2), (-50, 20), (-12, 40), (70, 34), (120, 12), (-80, -14)): p.blob(x, y, 18, 10, '#fff0b5')
def croquetas(p):
    plato(p); q = random.Random(4)
    for x, y, a in ((-110, 30, .1), (100, 34, -.15), (0, 46, .05), (-55, -30, -.1), (60, -28, .12), (0, -84, .06)):
        p.c.save(); p.c.translate(x, y); p.c.rotate(a); p.blob(0, 4, 72, 40, '#8f5519', jit=.05); p.blob(0, -4, 70, 37, '#cf8a33', jit=.06)
        for _ in range(16): p.blob(q.uniform(-52, 52), q.uniform(-28, 20), 5, 4, q.choice(['#e9b05c', '#a96a22']))
        p.c.restore()
def surtido(p):
    p.poly([(-270, 20), (270, 20), (250, 96), (-250, 96)], '#8a5a33', 4); p.poly([(-250, -6), (250, -6), (270, 26), (-270, 26)], '#b07a48', 4)
    p.poly([(-230, 10), (-110, 10), (-110, -60)], '#f2c84b', 3); p.blob(-150, -10, 10, 8, '#d9a52c'); p.blob(-130, -32, 7, 6, '#d9a52c')
    for i in range(4): p.blob(-60+i*34, -6-i*4, 34, 34, '#a3332a'); p.blob(-60+i*34, -6-i*4, 24, 24, '#c4554a'); p.blob(-66+i*34, -12-i*4, 6, 5, '#f0d0c0')
    for x, y in ((110, -4), (146, -8), (128, -38)): p.blob(x, y, 21, 24, '#7a8f3a'); p.blob(x-4, y-8, 6, 5, '#b5532f')
    p.poly([(176, 10), (236, 10), (246, -40), (186, -48)], '#e8c48a', 4); p.poly([(176, 10), (186, -48), (178, -50), (168, 6)], '#a96a22', 2)
def bocadillo(p):
    plato(p); p.blob(0, 34, 215, 40, '#b9772c', jit=.03); p.poly([(-200, 20), (200, 20), (190, -6), (-190, -6)], '#7ba03c', 14); p.poly([(-196, 6), (196, 6), (190, -16), (-190, -16)], '#c94a3a', 6); p.poly([(-190, -12), (190, -12), (170, -32), (-170, -32)], '#f3cf57', 6)
    p.blob(0, -48, 212, 52, '#d99a45', jit=.03)
    for x in (-120, -40, 40, 120): p.line(x-18, -44, x+22, -82, '#f3cf8e', 11)
def pimientos(p):
    plato(p, True)
    for x, y, a, col in ((-120, 14, -.5, '#5f8a2c'), (-50, 20, .2, '#4d7524'), (40, 18, -.2, '#6f9a35'), (120, 12, .5, '#5f8a2c'), (-80, -30, .4, '#6f9a35'), (70, -34, -.45, '#4d7524'), (0, -56, .08, '#c62f22')):
        p.c.save(); p.c.translate(x, y); p.c.rotate(a); p.poly([(-34, -38), (0, -50), (34, -38), (28, 20), (4, 66), (-22, 24)], col, 4); p.line(0, -46, 8, -82, '#86703a', 11); p.line(-14, -26, -10, 18, '#ffffff', 5); p.c.restore()
def mejillones(p):
    plato(p, True)
    for x, y, a in ((-132, 14, -.75), (132, 14, .75), (-62, -22, -.35), (64, -22, .35), (0, 30, .05), (0, -74, -.06)):
        p.c.save(); p.c.translate(x, y); p.c.rotate(a)
        for sx in (-1, 1):   # las dos valvas, abiertas
            p.blob(sx*33, -8, 35, 62, '#23242e', rot=sx*.5, jit=.03); p.blob(sx*31, -8, 26, 50, '#6d7191', rot=sx*.5, jit=.03)
        p.blob(0, 14, 27, 33, '#e07a2a', jit=.05); p.blob(-5, 6, 14, 17, '#f6b35c', jit=.05); p.line(-6, 34, 10, 26, '#8a4a1a', 5); p.c.restore()
def brocheta(p):
    plato(p)
    for dy, o in ((30, 0), (-34, 1)):
        p.line(-250, dy+14, 260, dy-26, '#d8b27a', 10)
        for i, col in enumerate((['#a3542c', '#c62f22', '#f3cf57', '#a3542c', '#6f9a35', '#a3542c'] if not o else ['#6f9a35', '#a3542c', '#f3cf57', '#c62f22', '#a3542c', '#f3cf57'])):
            x = -165+i*64; y = dy+6-i*5; p.poly([(x-29, y-30), (x+27, y-33), (x+30, y+28), (x-27, y+31)], col, 6); p.line(x-14, y-14, x+12, y-16, '#ffffff', 4) if col != '#a3542c' else p.line(x-14, y+8, x+14, y+6, '#6b3015', 6)
def aceitunas(p):
    plato(p, True)
    for x, y in ((-120, 20), (-60, 34), (0, 22), (62, 34), (122, 18), (-92, -22), (-30, -20), (34, -22), (94, -24), (-58, -62), (4, -64), (62, -62), (4, -104)):
        p.blob(x, y, 37, 31, '#5f7230', jit=.04); p.blob(x-2, y-3, 33, 27, '#8ea544', jit=.04); p.blob(x+8, y-4, 11, 10, '#c62f22'); p.blob(x-14, y-13, 8, 5, '#d5e39a')
def empanadillas(p):
    plato(p)
    for x, y, a in ((-112, 34, -.15), (112, 34, .15), (0, 44, 0), (-58, -26, -.1), (60, -28, .1)):
        p.c.save(); p.c.translate(x, y); p.c.rotate(a); n = 14; arco = [(84*math.cos(math.pi+math.pi*i/n), 74*math.sin(math.pi+math.pi*i/n)) for i in range(n+1)]
        p.poly([(-84, 22)]+arco+[(84, 22)], '#b9772c', 3); p.poly([(u*.8, v*.8+4) for u, v in arco]+[(66, 14), (-66, 14)], '#e6ad55', 3)
        for u, v in arco[1:-1]: p.line(u*.97, v*.97, u*.82, v*.82, '#8f5519', 5)
        p.c.restore()
def guiso(p):
    p.poly([(-230, -20), (230, -20), (190, 100), (-190, 100)], '#8e3e1e', 5); p.poly([(-285, -10), (-220, -14), (-214, 24), (-280, 22)], '#7a3418', 4); p.poly([(285, -10), (220, -14), (214, 24), (280, 22)], '#7a3418', 4)
    p.blob(0, -20, 236, 62, '#c2643a', jit=.03); p.blob(0, -22, 208, 48, '#b5532f', jit=.03)
    for x, y, r, col in ((-120, -24, 26, '#f0d48a'), (-50, -6, 24, '#f0d48a'), (30, -34, 28, '#f0d48a'), (110, -14, 24, '#f0d48a'), (-70, -46, 22, '#8a2f22'), (64, 2, 23, '#8a2f22'), (-10, -42, 15, '#e07a2a'), (140, -36, 15, '#e07a2a'), (-150, -8, 13, '#6f9a35'), (0, 0, 12, '#6f9a35')): p.blob(x, y, r, r*.72, col)
    for x in (-90, 0, 90):
        p.c.set_source_rgba(1, 1, 1, .5); p.c.set_line_width(11); p.c.set_line_cap(cairo.LINE_CAP_ROUND); p.c.move_to(x, -96); p.c.curve_to(x-36, -130, x+36, -150, x, -188); p.c.stroke()
TAPAS = dict(chatgpt=tortilla, claude=croquetas, gemini=surtido, copilot=bocadillo, grok=pimientos, deepseek=mejillones, mistral=brocheta, qwen=empanadillas, kimi=guiso)
TAPAS['meta-ai'] = aceitunas

def lamina(tapa, i):
    """840x1040 transparente: el camarero, con la boca abierta, y la tapa delante."""
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, 840, 1040); c = cairo.Context(s)
    ps = dict(bote=0, torso=[-3, 3][i % 2], bi=[60, 105, 85][i % 3], bd=[-12, 20, 5][i % 3], abre=[.5, .72, .6][i % 3], modo=['arriba', 'izq', 'der'][i % 3], lad=[-5, 4, 6][i % 3], cab=[2, -2][i % 2])
    c.save(); c.translate(-14, 92); c.scale(1.08, 1.08); R['monigote'](c, PZ, 'camarero', ps); c.restore()
    if tapa:
        for dx in (1, 0):
            c.save(); c.translate(430+dx*10, 890+dx*14); c.scale(1.28, 1.28)
            if dx: c.push_group()
            tapa(dib.P(c, 9))
            if dx: g = c.pop_group(); c.set_source_rgba(0, 0, 0, .3); c.mask(g)
            c.restore()
    b = io.BytesIO(); s.write_to_png(b); return Image.open(b).convert('RGBA')
if __name__ == '__main__':
    d = os.path.join(RAIZ, 'src/lib/test-ia'); os.makedirs(d, exist_ok=True)
    for i, (k, f) in enumerate(TAPAS.items()):
        lamina(f, i).quantize(160, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(f'{d}/{k}.png')
    im = lamina(None, 1); im = im.crop((0, 0, 840, 900)); im.resize((560, 600), Image.LANCZOS).save(os.path.join(RAIZ, 'public/camarero-test.webp'), quality=82)
