"""Monta el recopilatorio del mes: cada vídeo vertical a la izquierda y, al lado, un cartón con su pregunta.
Uso: python recopilar.py <carpeta con los .mp4> <lista.json> <salida.mp4> <hoja.jpg>
Apunta en la lista el segundo en que empieza cada uno («inicio»), para los capítulos de YouTube."""
import cairocffi as cairo, json, math, os, random, subprocess, sys, tempfile
carpeta, lista, salida, hoja = sys.argv[1:5]
L = json.load(open(lista, encoding='utf-8')); V = L['videos']; T = tempfile.mkdtemp()
W, H, VW = 1920, 1080, 608; X = 110; PORTADA = 3.0

def letra(c, txt, x, y, tam, color, fuente='Anton', ancho=None):
    c.select_font_face(fuente, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if fuente == 'Kalam' else cairo.FONT_WEIGHT_NORMAL)
    while True:
        c.set_font_size(tam); e = c.text_extents(txt)
        if not ancho or e[2] <= ancho: break
        tam -= 2
    c.set_source_rgb(*[int(color[i:i+2], 16)/255 for i in (1, 3, 5)]); c.move_to(x-e[2]/2-e[0], y); c.show_text(txt)

def partir(txt, n):
    out = ['']
    for p in txt.split():
        if len(out[-1])+len(p)+1 > n and out[-1]: out.append('')
        out[-1] = (out[-1]+' '+p).strip()
    return out[:3]

def papel(c, x, y, w, h, color, ang, semilla):
    r = random.Random(semilla); c.save(); c.translate(x+w/2, y+h/2); c.rotate(ang)
    for dx, dy, col, a in ((14, 18, '#000000', .38), (0, 0, color, 1)):
        r.seed(semilla); pts = []
        for (x0, y0), (x1, y1) in zip([(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)], [(w/2, -h/2), (w/2, h/2), (-w/2, h/2), (-w/2, -h/2)]):
            pts += [(x0+(x1-x0)*i/7+r.uniform(-4, 4), y0+(y1-y0)*i/7+r.uniform(-4, 4)) for i in range(7)]
        c.move_to(pts[0][0]+dx, pts[0][1]+dy); [c.line_to(px+dx, py+dy) for px, py in pts[1:]]; c.close_path()
        c.set_source_rgba(*[int(col[i:i+2], 16)/255 for i in (1, 3, 5)], a); c.fill()
    c.restore()

def fondo():
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H); c = cairo.Context(s); r = random.Random(7)
    c.set_source_rgb(.19, .12, .08); c.paint()
    for i in range(9):   # tablones de la barra
        v = r.uniform(-.02, .02); c.set_source_rgb(.23+v, .145+v, .095+v); c.rectangle(0, i*120+3, W, 114); c.fill()
        for _ in range(7): y = i*120+r.uniform(12, 108); c.set_source_rgba(0, 0, 0, .13); c.set_line_width(2); c.move_to(0, y); c.curve_to(600, y+r.uniform(-12, 12), 1300, y+r.uniform(-12, 12), W, y); c.stroke()
    return s, c

def portada(f):
    s, c = fondo(); papel(c, 260, 200, 1400, 620, '#fff3d6', -.018, 3)
    letra(c, f'{len(V)} TRUCOS DE IA', 960, 470, 210, '#a3241c', ancho=1240); letra(c, 'contados en la barra de un bar', 960, 610, 92, '#3a2417', 'Kalam', 1240)
    letra(c, 'tokentapas.com', 960, 740, 80, '#5d6f2a', ancho=1000); s.write_to_png(f)

def carton(f, i, v):
    s, c = fondo(); c.set_source_rgba(0, 0, 0, .5); c.rectangle(X-12, 0, VW+24, H); c.fill()
    cx = (X+VW+W)/2; papel(c, cx-520, 150, 1040, 640, '#fff3d6', .012 if i % 2 else -.012, 11+i)
    letra(c, f'TAPA {i+1} DE {len(V)}', cx, 262, 62, '#5d6f2a')
    for k, t in enumerate(v['rotulo']): letra(c, t.upper(), cx, 420+k*150, 150, '#a3241c', ancho=900)
    ls = partir(v['titulo'], 38)
    for k, t in enumerate(ls): letra(c, t, cx, 665+k*52-(len(ls)-1)*8, 46, '#3a2417', 'Kalam', 940)
    letra(c, 'Entero, paso a paso: tokentapas.com/videos', cx, 930, 44, '#ffdf9e', 'Kalam', 1000); s.write_to_png(f)

def ff(*a): subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)
COD = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '24', '-maxrate', '2400k', '-bufsize', '4800k', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2']
trozos = []; t = PORTADA
portada(f'{T}/p.png'); ff('-loop', '1', '-t', str(PORTADA), '-i', f'{T}/p.png', '-f', 'lavfi', '-t', str(PORTADA), '-i', 'anullsrc=r=48000:cl=stereo', *COD, '-shortest', f'{T}/p.mp4'); trozos.append(f'{T}/p.mp4')
for i, v in enumerate(V):
    d = v['dur'] if i == len(V)-1 else v['corte']; carton(f'{T}/{i}.png', i, v); v['inicio'] = round(t, 1)
    ff('-loop', '1', '-i', f'{T}/{i}.png', '-i', os.path.join(carpeta, v['id']+'.mp4'), '-filter_complex', f'[1:v]scale={VW}:{H},fps=30[v];[0:v][v]overlay={X}:0:shortest=1[o];[1:a]afade=t=out:st={max(0, d-.12):.3f}:d=0.12[a]', '-map', '[o]', '-map', '[a]', '-t', str(d), *COD, f'{T}/{i}.mp4')
    trozos.append(f'{T}/{i}.mp4'); t += d
open(f'{T}/l.txt', 'w').write(''.join(f"file '{x}'\n" for x in trozos)); ff('-f', 'concat', '-safe', '0', '-i', f'{T}/l.txt', '-c', 'copy', '-movflags', '+faststart', salida)
dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', salida])); mb = os.path.getsize(salida)/1e6
L['dur'] = round(dur, 1); json.dump(L, open(lista, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
assert abs(dur-t) < 1.5, f'Dura {dur:.1f} s y tenía que durar {t:.1f}'
assert mb < 95, f'Pesa {mb:.0f} MB y GitHub no admite más de 100'
ff('-i', salida, '-vf', f'fps={6/dur},scale=640:-2,tile=3x2', '-frames:v', '1', hoja); print(f'{dur:.0f} s, {mb:.0f} MB')
