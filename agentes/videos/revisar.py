"""Último control por código, sobre el vídeo ya montado. Si algo falla, el vídeo no pasa.
Uso: python revisar.py video.mp4 guion.json escena.json informe.json hoja.jpg
"""
import json, os, re, subprocess, sys
import cv2, numpy as np
from voces import llano, parecido, hablado
def main(video, guion, escena, informe, hoja):
    g = json.load(open(guion, encoding='utf-8')); e = json.load(open(escena, encoding='utf-8')); mal, dat = [], {}
    p = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', video], capture_output=True, text=True, check=True).stdout)
    v = next(s for s in p['streams'] if s['codec_type'] == 'video'); a = next((s for s in p['streams'] if s['codec_type'] == 'audio'), None); dur = float(p['format']['duration'])
    dat.update(dur=round(dur, 2), mb=round(os.path.getsize(video)/1e6, 1))
    if (v['width'], v['height'], v['codec_name'], v['pix_fmt']) != (1080, 1920, 'h264', 'yuv420p'): mal.append('el formato no es 1080x1920 H.264')
    if not a or a['codec_name'] != 'aac': mal.append('no lleva sonido AAC')
    tope = 60 if g.get('tipo') == 'didactico' else 34
    if not 14 <= dur <= tope: mal.append(f'dura {dur:.1f} s y va de 14 a {tope}')
    if abs(dur-e['dur']) > .25: mal.append('el vídeo no dura lo que la escena')
    if dat['mb'] > 45: mal.append(f"pesa {dat['mb']} MB")
    s = subprocess.run(['ffmpeg', '-hide_banner', '-i', video, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr.split('Summary:')[-1]
    dat['volumen'] = float(re.search(r'I:\s+(-?[\d.]+)', s).group(1))
    if not -19 <= dat['volumen'] <= -12: mal.append(f"el volumen es {dat['volumen']} LUFS")
    # cabezas: lo que los ojos o la frente se han salido de la pantalla, en píxeles
    dat['cabezas'] = json.load(open(video+'.cabezas.json'))
    mal += [f'la cabeza de {k} se sale {n} puntos del cuadro' for k, n in dat['cabezas'].items() if n > 110]
    # subtítulos: cada trozo tiene que estar en pantalla el tiempo de leerlo
    tr = [t for f in e['voz'] for t in f['trozos']]; corto = [' '.join(p[0] for p in t) for t in tr if (t[-1][2]-t[0][1]) < .05*len(' '.join(p[0] for p in t))*.5]
    dat['subtitulos_rapidos'] = corto
    if len(corto) > 2: mal.append('subtítulos demasiado rápidos: '+' / '.join(corto))
    dicho = ' '.join(p[0] for t in tr for p in t)
    if llano(dicho) != llano(' '.join(f['texto'] for f in g['frases'])): mal.append('los subtítulos no son iguales que el guion')
    # la voz, oída otra vez sobre el vídeo terminado
    from faster_whisper import WhisperModel
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-ac', '1', '-ar', '16000', video+'.oido.wav'], check=True); import soundfile as sf
    seg, _ = WhisperModel('small', device='cpu', compute_type='int8').transcribe(sf.read(video+'.oido.wav', dtype='float32')[0], language='es', condition_on_previous_text=False); oido = ' '.join(s.text.strip() for s in seg); os.remove(video+'.oido.wav')
    dat['oido'] = oido; dat['acierto'] = round(parecido([dicho, hablado(dicho)], oido), 3)
    if dat['acierto'] < .85: mal.append(f"en el vídeo se oye otra cosa: «{oido}»")
    # fotogramas: ni negros ni congelados (el apagón es a propósito)
    c = cv2.VideoCapture(video); ims, ant, quieto, n = [], None, 0, int(c.get(cv2.CAP_PROP_FRAME_COUNT)); marcas = {round((i+.5)*n/18) for i in range(18)}; gag = e['props']['gag']
    for i in range(n):
        ok, im = c.read()
        if not ok: break
        if i in marcas: ims.append(cv2.resize(im, (360, 640), interpolation=cv2.INTER_AREA))
        if i % 15 == 0:
            m = cv2.resize(im, (54, 96), interpolation=cv2.INTER_AREA).astype(np.int16)
            if m.mean() < 18 and not (gag['tipo'] == 'apagon' and gag['ini']-.1 < i/30 < gag['ini']+1.1): mal.append(f'fotograma negro en el segundo {i/30:.1f}')
            quieto = quieto+1 if ant is not None and np.abs(m-ant).mean() < .25 else 0; ant = m
            if quieto == 4: mal.append(f'imagen congelada hacia el segundo {i/30:.1f}')
    ims += [np.zeros_like(ims[0])]*(-len(ims) % 6); cv2.imwrite(hoja, np.vstack([np.hstack(ims[i:i+6]) for i in range(0, len(ims), 6)]), [cv2.IMWRITE_JPEG_QUALITY, 82])
    json.dump(dict(bien=not mal, fallos=mal, **dat), open(informe, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print(json.dumps(dict(fallos=mal, **dat), ensure_ascii=False)); sys.exit(3 if mal else 0)
if __name__ == '__main__': main(*sys.argv[1:6])
