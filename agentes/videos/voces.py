"""Pone voz a un guion con Qwen3-TTS Base 0.6B (en el procesador, sin tarjeta gráfica) y comprueba con Whisper que dice lo que toca.
Uso: python voces.py guion.json carpeta_salida
Deja un WAV por frase y voces.json, con el momento exacto de cada palabra.
"""
import difflib, hashlib, json, os, random, re, sys, time, unicodedata
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
AQUI = os.path.dirname(os.path.abspath(__file__))
MODELO = 'Qwen/Qwen3-TTS-12Hz-0.6B-Base'
INTENTOS, BIEN, ACEPTABLE, PAUSA = 4, .93, .86, .15
DICHO = [  # cómo se lee en voz alta lo que se escribe de otra forma
    (r'\bIA\b', 'i-á'), (r'tokentapas\.com', 'tokentapas punto com'), (r'\bChatGPT\b', 'chat ge pe té'), (r'\bGPTs?\b', 'ge pe té'), (r'\bPDFs?\b', 'pe de efe'),
    (r'\bQwen\b', 'cuén'), (r'\bDeepSeek\b', 'dip sik'), (r'\bClaude\b', 'clod'), (r'\bGitHub\b', 'guit jab'), (r'\bWhatsApp\b', 'guasap'), (r'\bCopilot\b', 'cópailot'),
    (r'\bMeta AI\b', 'meta éi ái'), (r'\bGmail\b', 'jimeil'), (r'\bNotebook\b', 'nóutbuk'), (r'\bPNG\b', 'pe ene ge'), (r'\bJPG\b', 'jota pe ge'), (r'\biPhone\b', 'áifon'), (r'\bNVIDIA\b', 'envídia'), (r'\bnanolize\b', 'nánolais'), (r'\bplugin\b', 'plaguin'), (r'\bCodex\b', 'códex'), (r'\bCode\b', 'cóud'), (r'\bAPI\b', 'api'), (r'@', ' arroba '), (r'[«»"“”]', ''), (r'…', ' ')]
NUM = dict(cero='0', uno='1', una='1', un='1', dos='2', tres='3', cuatro='4', cinco='5', seis='6', siete='7', ocho='8', nueve='9', diez='10', once='11', doce='12', quince='15', veinte='20', treinta='30', cuarenta='40', cincuenta='50', sesenta='60', cien='100', mil='1000')

def hablado(t):
    for a, b in DICHO: t = re.sub(a, b, t)
    return re.sub(r'\s+', ' ', t).strip()
def llano(t):
    t = ''.join(c for c in unicodedata.normalize('NFD', t.lower()) if unicodedata.category(c) != 'Mn')
    t = re.sub(r'[^a-z0-9 ]', ' ', t); t = re.sub(r'\ba (roba|rova|roma)\b', 'arroba', t)
    t = re.sub(r'\bto[a-z]{1,4}n? ?tapas\b', 'tokentapas', t)
    return [NUM.get(p, p) for p in t.split() if p != 'punto']
def parecido(esperado, oido):
    """por letras y no por palabras: a Whisper le da igual «guasap» que «WhatsApp»"""
    return max(difflib.SequenceMatcher(None, ''.join(llano(e)), ''.join(llano(oido)), autojunk=False).ratio() for e in esperado)
def silabas(p):
    return max(1, len(re.findall(r'[aeiou]+', ' '.join(llano(p)))))

def recortar(x, sr):
    i = np.where(np.abs(x) > .006*max(1e-3, np.abs(x).max()))[0]
    return x if not len(i) else x[max(0, i[0]-int(.03*sr)):i[-1]+int(.04*sr)]
def acortar_pausas(x, sr):
    paso = int(sr*.01); n = len(x)//paso
    if n < 10: return x
    db = 20*np.log10(np.sqrt((x[:n*paso].reshape(n, paso).astype(np.float64)**2).mean(1))+1e-9); callado = db < db.max()-38
    mitad, f = int(sr*PAUSA/2), int(sr*.008); trozos, desde, i = [], 0, 0
    while i < n:
        if not callado[i]: i += 1; continue
        j = i
        while j < n and callado[j]: j += 1
        if i > 0 and j < n and (j-i)*.01 > PAUSA+.02: trozos.append(x[desde:i*paso+mitad].copy()); desde = j*paso-mitad
        i = j
    trozos.append(x[desde:].copy()); r = np.linspace(0, 1, f, dtype=np.float32)
    for a, b in zip(trozos, trozos[1:]):
        if len(a) > f and len(b) > f: a[-f:] *= 1-r; b[:f] *= r
    return np.concatenate(trozos)
def nivelar(x):
    a = np.abs(x) > max(1e-4, np.abs(x).max()*.05); g = .09/max(1e-6, float(np.sqrt((x[a].astype(np.float64)**2).mean())))
    return (x*min(g, .95/max(1e-6, float(np.abs(x).max())))).astype(np.float32)

def tiempos(texto, oidas, dur):
    """casa las palabras del guion con las que ha oído Whisper; las que no casan se reparten por sílabas entre sus vecinas"""
    ps = texto.split(); a = [''.join(llano(p)) for p in ps]; b = [''.join(llano(o[0])) for o in oidas]; ini = [None]*len(ps); fin = [None]*len(ps)
    for m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(m.size): ini[m.a+k], fin[m.a+k] = oidas[m.b+k][1], oidas[m.b+k][2]
    i = 0
    while i < len(ps):
        if ini[i] is not None: i += 1; continue
        j = i
        while j < len(ps) and ini[j] is None: j += 1
        t0 = fin[i-1] if i else 0.; t1 = ini[j] if j < len(ps) else dur; t1 = max(t1, t0+.05*(j-i)); s = [silabas(p) for p in ps[i:j]]; t = t0
        for k, q in zip(range(i, j), s): ini[k] = t; t += (t1-t0)*q/sum(s); fin[k] = t
        i = j
    sal, t = [], 0.
    for p, u, v in zip(ps, ini, fin): u = min(max(u, t), dur-.02); v = min(max(v, u+.04), dur); t = v; sal.append([p, round(u, 3), round(v, 3)])
    return sal

def main(guion, salida):
    import torch
    from qwen_tts import Qwen3TTSModel
    from faster_whisper import WhisperModel
    os.makedirs(salida, exist_ok=True); rep = json.load(open(os.path.join(AQUI, 'reparto.json'), encoding='utf-8')); g = json.load(open(guion, encoding='utf-8'))
    hilos = os.cpu_count() or 2; torch.set_num_threads(hilos); t0 = time.time()
    tts = Qwen3TTSModel.from_pretrained(MODELO, device_map='cpu', dtype=torch.float32, attn_implementation='sdpa')
    oido = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=hilos); print(f'modelos listos en {time.time()-t0:.0f} s', flush=True)
    moldes, res, malas = {}, [], []
    for f in g['frases']:
        voz = rep['voces'][f['personaje']]; dicho = hablado(f['texto'])
        if voz not in moldes: moldes[voz] = tts.create_voice_clone_prompt(ref_audio=os.path.join(AQUI, 'voces', voz+'.wav'), ref_text=rep['frase_referencia'], x_vector_only_mode=False)
        semilla = int(hashlib.sha256(f"{voz}|{dicho}".encode()).hexdigest()[:8], 16) % 900000; mejor = None; ns = sum(silabas(p) for p in dicho.split())
        for n in range(INTENTOS):
            s = semilla+n*7919; torch.manual_seed(s); random.seed(s); np.random.seed(s); t0 = time.time()
            # tope de largo: si el modelo se embala y no para, se corta y se repite
            ws, sr = tts.generate_voice_clone(text=dicho, language='Spanish', voice_clone_prompt=moldes[voz], non_streaming_mode=False, do_sample=True, max_new_tokens=int(12.5*(ns*.33+4)))
            x = np.asarray(ws[0], np.float32).reshape(-1); x = nivelar(acortar_pausas(recortar(x, sr), sr)); assert sr == 24000; dur = len(x)/sr; ruta = os.path.join(salida, f['id']+'.wav')
            sf.write(ruta+'.tmp.wav', x, sr, subtype='PCM_16')
            seg, _ = oido.transcribe(resample_poly(x, 2, 3).astype(np.float32), language='es', beam_size=5, word_timestamps=True, condition_on_previous_text=False, temperature=0., initial_prompt='tokentapas, Gemini, ChatGPT, arroba')
            oidas = [(w.word.strip(), w.start, w.end) for q in seg for w in (q.words or [])]; txt = ' '.join(o[0] for o in oidas)
            ac = parecido([f['texto'], dicho], txt); ritmo = ns/dur; nota = ac-(.08 if ritmo < 3 or ritmo > 9.5 else 0)
            print(f"{f['id']} intento {n+1}: {dur:.2f} s en {time.time()-t0:.0f} s · {ac:.2f} · {ritmo:.1f} síl/s · «{txt}»", flush=True)
            if mejor is None or nota > mejor['nota']:
                os.replace(ruta+'.tmp.wav', ruta); mejor = dict(id=f['id'], archivo=f['id']+'.wav', dur=round(dur, 3), nota=round(nota, 3), acierto=round(ac, 3), oido=txt, intento=n+1, palabras=tiempos(f['texto'], oidas, dur))
            if mejor['nota'] >= BIEN: break
        if os.path.exists(ruta+'.tmp.wav'): os.remove(ruta+'.tmp.wav')
        if mejor['nota'] < ACEPTABLE: malas.append(f"{f['id']}: se oye «{mejor['oido']}» y tenía que decir «{f['texto']}»")
        res.append(mejor)
    json.dump(dict(frases=res, malas=malas), open(os.path.join(salida, 'voces.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    if malas: print('VOZ MAL: '+' | '.join(malas)); sys.exit(3)
if __name__ == '__main__': main(*sys.argv[1:3])
