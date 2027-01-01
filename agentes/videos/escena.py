"""Convierte un guion y sus voces en la pista de sonido y en la lista de planos, gestos y cacharros que dibuja render.py.
Uso: python escena.py guion.json carpeta_voces escena.json voz.wav
"""
import json, math, os, random, re, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, lfilter, resample_poly, sosfilt
from voces import llano, silabas
SR = 48000; M = (540, 1009); CAM = 'camarero'
FLOJAS = set('a al y e o u el la los las lo un una de del en con por para que qué se te me le su tu mi no si sin como cuando es 1'.split())

def trocear(ps):
    """subtítulos de pocas palabras: corta en las comas y los puntos, y nunca deja un «de» o un «la» colgando al final"""
    tr, act = [], []
    for i, p in enumerate(ps):
        suelta = all(' '.join(llano(q[0])) in FLOJAS for q in act)   # un «en» o un «para» solos esperan a la palabra siguiente
        if act and (len(' '.join(q[0] for q in act+[p])) > (21 if suelta else 16) or len(act) >= 4):
            lleva = []
            while len(act) > 1 and ' '.join(llano(act[-1][0])) in FLOJAS: lleva.insert(0, act.pop())
            tr.append(act); act = lleva
        act.append(p)
        if re.search(r'[,.:;?!…]["»”]?$', p[0]): tr.append(act); act = []
    if act: tr.append(act)
    return [[[*p, silabas(p[0])] for p in t] for t in tr]

def sonido(g, carpeta, fs, total, ruta):
    izq = np.zeros(int(total*SR)); der = izq.copy()
    for f in fs:
        x, sr = sf.read(os.path.join(carpeta, f['archivo'])); x = resample_poly(x, SR, sr) if sr != SR else x
        pan = {CAM: 0, g['cliente']: -.14}.get(f['quien'], .14); i = int(f['ini']*SR); x = x[:len(izq)-i]
        izq[i:i+len(x)] += x*math.sqrt(.5*(1-pan)); der[i:i+len(x)] += x*math.sqrt(.5*(1+pan))
    w = 2*math.pi*3200/SR; al = math.sin(w)/1.4; A = 10**(3/40)   # más claridad en 2-5 kHz, como la V12
    b = np.array([1+al*A, -2*math.cos(w), 1-al*A])/(1+al/A); a = np.array([1, -2*math.cos(w)/(1+al/A), (1-al/A)/(1+al/A)]); sos = butter(2, 80, 'highpass', fs=SR, output='sos')
    x = np.stack([lfilter(b, a, sosfilt(sos, c)) for c in (izq, der)], 1); sf.write(ruta+'.tmp.wav', x/max(1, np.abs(x).max()/.98), SR, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', ruta+'.tmp.wav', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', str(SR), '-c:a', 'pcm_s16le', ruta], check=True); os.remove(ruta+'.tmp.wav')

def main(guion, carpeta, sal_escena, sal_voz):
    g = json.load(open(guion, encoding='utf-8')); v = {f['id']: f for f in json.load(open(os.path.join(carpeta, 'voces.json'), encoding='utf-8'))['frases']}; r = random.Random(g['semilla'])
    t = .05; fs = []
    for f in g['frases']:
        if f['id'] == 'cierre': t += .78 if g['gag'] == 'apagon' else .3
        if f['id'] == 'remate': t += .04
        d = v[f['id']]; fs.append(dict(id=f['id'], quien=f['personaje'], archivo=d['archivo'], ini=t, fin=t+d['dur'], trozos=[[[p, u+t, w+t, n] for p, u, w, n in tr] for tr in trocear(d['palabras'])])); t += d['dur']+.15
    F = {f['id']: f for f in fs}; total = round((fs[-1]['fin']+.4)*30)/30; sol = F['solucion']; rem = F['remate']; cie = F['cierre']
    # el final es corto (.4) para que el vídeo vuelva a empezar antes de que se vayan
    # --- cacharros ---
    pal = [p for tr in sol['trozos'] for p in tr]
    def cuando(palabra, desde=0):
        k = ''.join(llano(palabra)); return next((p[1] for p in pal if p[1] >= desde and ''.join(llano(p[0])) == k), None)
    ca, ant = [], sol['ini']+.5
    for c in g['cartones']: ini = max(ant, (cuando(c['palabra']) or ant)-.05); ca.append(dict(txt=c['texto'].upper(), ini=ini)); ant = ini+.12
    ca = [c for c in ca if c['ini'] < sol['fin']-.35]; mano = None
    if g.get('coge') and len(ca) > 1 and ca[-1]['ini']+1.35 < sol['fin']: mano = max(ca[-1]['ini']+.75, sol['fin']-1.6)
    ic = None
    if g.get('icono'):
        ini = max(sol['ini']+.4, (cuando(g['icono']['palabra']) or sol['ini']+.6)-.1); ic = dict(id=g['icono']['id'], color=r.choice(['#e8443a', '#2f7d6b', '#3a5fa8', '#8c3f8a']), ini=ini, fin=max(ini+1.2, min(ini+2.6, sol['fin']+.1)))
    # --- planos ---
    planos, ultimo = [], [None]
    CLI = [((1.14, 1.24), M, dict(rot=-2)), ((1.2, 1.32), (540, 960), dict(rot=3)), ((1.08, 1.3), (520, 900), dict(golpe=.3, rot=3)), ((1.12, 1.18), M, dict(rot=-3)), ((1.3, 1.22), (540, 950), dict(rot=2))]
    BAR = [((1.08, 1.14), M, {}), ((1.3, 1.42), (540, 930), dict(rot=-5)), ((1.06, 1.34), (540, 930), dict(golpe=.35)), ((1.2, 1.36), (540, 930), dict(rot=3)), ((1.34, 1.24), (540, 950), dict(rot=-2))]
    def plano(ini, quien, forma=None):
        if forma is None: forma = r.choice([x for x in (BAR if quien == CAM else CLI) if x is not ultimo[0]])
        ultimo[0] = forma; z, foco, ex = forma
        if planos: planos[-1]['fin'] = ini
        planos.append(dict(ini=ini, quien=quien, tipo='camarero' if quien == CAM else 'cliente', zoom=z, foco=foco, **ex))
    for i, f in enumerate(fs):
        ini = 0 if i == 0 else (fs[i-1]['fin']+f['ini'])/2; cortes = [ini]
        for a, b in zip(f['trozos'], f['trozos'][1:]):
            c = (a[-1][2]+b[0][1])/2
            if c-cortes[-1] > 1.15 and f['fin']-c > .75: cortes.append(c)
        if f['id'] == 'gancho':
            plano(0, f['quien'], ((1.6, 1.08), (520, 985), dict(golpe=.4)))
            for n, c in enumerate(cortes[1:]): plano(c, CAM if n == 1 and len(cortes) > 3 else f['quien'])
        elif f['id'] == 'solucion':
            prim = min([c['ini'] for c in ca]+([ic['ini']] if ic else [])+[f['fin']])
            if prim-ini > .55: plano(ini, CAM, ((1.06, 1.34), (540, 930), dict(golpe=.35)))
            plano(max(ini, prim-.08) if prim-ini > .55 else ini, CAM, ((1.06, 1.1), M, {}))
        elif f['id'] == 'remate':
            plano(ini, CAM, ((1.2, 1.46), (540, 930), dict(rot=r.choice((-2, 2))))); u = f['trozos'][-1]; corte = u[0][1]-.05   # el golpe final, en plano abierto
            plano(corte if corte-ini > .8 else f['fin']-.25, CAM, ((1.06, 1.06), (540, 985), {}))
        elif f['id'] != 'cierre':
            for c in cortes: plano(c, f['quien'])
    planos[-1]['fin'] = total
    # --- gestos, micros que se cuelan y bichos ---
    gag = dict(tipo=g['gag'], ini=rem['fin']-.02); micro = []
    for q in ('pulla', 'reaccion'):
        p = max((p for p in planos if F[q]['ini']-.2 <= p['ini'] < F[q]['fin']), key=lambda p: p['fin']-p['ini'], default=None)
        if p and g['gag'] != 'microfono': micro.append(dict(ini=p['ini'], fin=p['ini']+min(1.3, p['fin']-p['ini']), **r.choice([dict(x=800, y=570, ang=.22), dict(x=290, y=530, ang=-.2)])))
    bichos = [dict(tipo=p['tipo'], ini=p['ini'], fin=max(p['fin'], p['ini']+.9), **r.choice([dict(de=1000, a=60), dict(de=100, a=1000)])) for p in r.sample([p for p in planos if p['ini'] > 2], 3)] if g['gag'] != 'cucarachas' else []
    gestos = [dict(quien=CAM, ini=gag['ini']+.31, fin=cie['ini'], abre=1.1, modo='arriba')] if g['gag'] in ('jamon', 'botella', 'microfono') else []
    gestos.append(dict(quien=CAM, ini=cie['fin']+.1, fin=total-.1, abre=.9, modo='arriba'))
    json.dump(dict(dur=total, semilla=g['semilla'], rotulo=dict(lineas=[x.upper() for x in g['rotulo']], fin=min(2.7, F['gancho']['fin'])), pizarra=[x.upper() for x in g['pizarra']], decorado=g['decorado'], cartel=g.get('cartel') or ['Más tapas de IA en', 'tokentapas.com'],
        voz=[dict(quien=f['quien'], ini=f['ini'], fin=f['fin'], trozos=f['trozos']) for f in fs], planos=planos, gestos=gestos,
        props=dict(cartones=ca, cartones_fin=sol['fin']+.1, mano=mano, icono=ic, campana=sol['ini']+.5, gag=gag, cartel=cie['ini']+.55, rompe=cie['fin']+.05, micro=micro, bichos=bichos)), open(sal_escena, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    sonido(g, carpeta, fs, total, sal_voz); print(f'escena de {total:.1f} s, {len(planos)} planos, remate «{g["gag"]}»')
if __name__ == '__main__': main(*sys.argv[1:5])
