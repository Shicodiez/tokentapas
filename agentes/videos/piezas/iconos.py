"""Iconos del cartón que baja con hilos. Cada uno cabe en un cuadro de 200x200 centrado en (0, 0)."""
import math
SIGNOS = {'arroba': '@', 'pregunta': '?', 'aviso': '!', 'mas': '+', 'almohadilla': '#'}
def marco(p, x, y, w, h, col): p.poly([(x, y), (x+w, y), (x+w, y+h), (x, y+h)], col, 2)
def microfono(p, a, b):
    p.blob(0, -38, 34, 52, a); [p.line(-30, -52+i*18, 30, -52+i*18, b, 5) for i in range(3)]
    p.c.set_line_width(11); p.col(a); p.c.arc(0, -18, 56, .1, math.pi-.1); p.c.stroke(); p.line(0, 38, 0, 78, a, 12); p.line(-34, 82, 34, 82, a, 13)
def lupa(p, a, b): p.blob(-18, -20, 62, 62, a); p.blob(-18, -20, 43, 43, b); p.line(30, 28, 78, 78, a, 24)
def foto(p, a, b): marco(p, -86, -62, 172, 130, a); marco(p, -70, -46, 140, 98, b); p.poly([(-66, 48), (-20, -16), (14, 26), (36, 4), (66, 48)], a, 2); p.blob(36, -22, 13, 13, a)
def libro(p, a, b): p.poly([(-88, -58), (-4, -40), (-4, 72), (-88, 52)], a, 2); p.poly([(88, -58), (4, -40), (4, 72), (88, 52)], a, 2); [(p.line(-72, -30+i*24, -22, -19+i*24, b, 6), p.line(72, -30+i*24, 22, -19+i*24, b, 6)) for i in range(3)]
def reloj(p, a, b): p.blob(0, 0, 82, 82, a); p.blob(0, 0, 66, 66, b); p.line(0, 0, 0, -46, a, 11); p.line(0, 0, 32, 14, a, 11)
def sobre(p, a, b): marco(p, -88, -58, 176, 120, a); p.line(-82, -52, 0, 16, b, 9); p.line(82, -52, 0, 16, b, 9)
def bombilla(p, a, b): p.blob(0, -22, 56, 58, a); marco(p, -25, 24, 50, 46, a); p.line(-25, 42, 25, 42, b, 6); p.line(-25, 57, 25, 57, b, 6); p.line(-14, -20, 0, -4, b, 6); p.line(14, -20, 0, -4, b, 6); p.line(0, -4, 0, 26, b, 6)
def tijeras(p, a, b): p.line(-44, 36, 56, -80, a, 16); p.line(44, 36, -56, -80, a, 16); [(p.blob(x, 54, 32, 32, a), p.blob(x, 54, 16, 16, b)) for x in (-48, 48)]
def bocadillo(p, a, b): p.blob(0, -14, 88, 62, a); p.poly([(-44, 30), (-8, 38), (-58, 84)], a, 2); [p.blob(x, -14, 11, 11, b) for x in (-38, 0, 38)]
def altavoz(p, a, b):
    p.poly([(-84, -26), (-48, -26), (2, -70), (2, 70), (-48, 26), (-84, 26)], a, 2); p.col(a); p.c.set_line_width(12)
    for r in (34, 64): p.c.arc(12, 0, r, -.8, .8); p.c.stroke()
def grafico(p, a, b): [marco(p, -78+i*54, 66-h, 40, h, a) for i, h in enumerate((54, 96, 140))]; p.line(-86, 74, 86, 74, a, 10)
def carpeta(p, a, b): p.poly([(-86, -58), (-24, -58), (-6, -36), (86, -36), (86, 66), (-86, 66)], a, 2); p.line(-80, -14, 80, -14, b, 7)
def lapiz(p, a, b): p.poly([(44, -84), (84, -44), (-34, 74), (-82, 84), (-74, 34)], a, 2); p.line(26, -58, 60, -24, b, 7); p.line(-66, 42, -42, 66, b, 6)
def ojo(p, a, b): p.poly([(-92, 0), (-46, -44), (0, -56), (46, -44), (92, 0), (46, 44), (0, 56), (-46, 44)], a, 2); p.blob(0, 0, 36, 36, b); p.blob(0, 0, 17, 17, a)
def enlace(p, a, b):
    p.col(a); p.c.set_line_width(17)
    for x, y in ((-34, 34), (34, -34)): p.c.save(); p.c.translate(x, y); p.c.rotate(-.785); p.c.scale(1, .58); p.c.arc(0, 0, 50, 0, 6.2832); p.c.restore(); p.c.stroke()
def robot(p, a, b): p.line(0, -62, 0, -88, a, 9); p.blob(0, -90, 11, 11, a); marco(p, -72, -62, 144, 116, a); [p.blob(x, -20, 17, 17, b) for x in (-32, 32)]; p.line(-34, 24, 34, 24, b, 10); p.line(-88, -22, -88, 14, a, 13); p.line(88, -22, 88, 14, a, 13)
def movil(p, a, b): marco(p, -50, -88, 100, 176, a); marco(p, -38, -68, 76, 122, b); p.blob(0, 71, 9, 9, b)
def mundo(p, a, b):
    p.blob(0, 0, 80, 80, a); p.line(-76, 0, 76, 0, b, 6); p.line(0, -76, 0, 76, b, 6); p.col(b); p.c.set_line_width(6); p.c.save(); p.c.scale(.5, 1); p.c.arc(0, 0, 76, 0, 6.2832); p.c.restore(); p.c.stroke()
def papel(p, a, b): p.poly([(-62, -84), (30, -84), (64, -50), (64, 84), (-62, 84)], a, 2); [p.line(-40, -34+i*27, 40, -34+i*27, b, 7) for i in range(4)]
def engranaje(p, a, b): [p.line(0, 0, 80*math.cos(i*.7854), 80*math.sin(i*.7854), a, 30) for i in range(8)]; p.blob(0, 0, 60, 60, a); p.blob(0, 0, 25, 25, b)
def bandera(p, a, b): p.line(-58, -84, -58, 88, a, 13); p.poly([(-52, -80), (76, -58), (34, -28), (76, 8), (-52, 2)], a, 2)
DIBUJOS = dict(microfono=microfono, lupa=lupa, foto=foto, libro=libro, reloj=reloj, sobre=sobre, bombilla=bombilla, tijeras=tijeras, bocadillo=bocadillo, altavoz=altavoz, grafico=grafico, carpeta=carpeta,
               lapiz=lapiz, ojo=ojo, enlace=enlace, robot=robot, movil=movil, mundo=mundo, papel=papel, engranaje=engranaje, bandera=bandera)
def pintar(c, p, nombre, a, b): DIBUJOS[nombre](p, a, b)
