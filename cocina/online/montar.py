# Hace cocina-online.zip a partir de ../index.html y puerta.mjs. Uso, desde esta carpeta: python montar.py
# Luego: Cloudflare > Workers y Pages > cocina-tokentapas > Crear implementación > subir el zip en Producción.
import base64, hashlib, json, os, re, zipfile
os.makedirs('sitio', exist_ok=True)
h=open('../index.html',encoding='utf-8').read()
for a,b in (("en este navegador de tu ordenador</strong>","en este navegador</strong>"),): assert a in h; h=h.replace(a,b)
# Solo se ejecuta el programa de La cocina, reconocido por su huella (31 dic 2026): si alguien colara otro, el navegador no lo abre.
prog=re.findall(r'<script>(.*?)</script>',h,re.S); assert len(prog)==1 and h.count('<script')==1 and not re.search(r'<[^>]+\son[a-z]+=',re.sub(r'<script>.*?</script>','',h,flags=re.S)); assert h.count("script-src 'unsafe-inline'")==1
h=h.replace("script-src 'unsafe-inline'","script-src 'sha256-"+base64.b64encode(hashlib.sha256(prog[0].encode()).digest()).decode()+"'")
s=open('puerta.mjs',encoding='utf-8').read(); m="/*PAGINA*/''"; assert s.count(m)==1
open('sitio/_worker.js','w',encoding='utf-8').write(s.replace(m,json.dumps(h,ensure_ascii=False).replace('\u2028','\\u2028').replace('\u2029','\\u2029')))
open('sitio/robots.txt','w').write('User-agent: *\nDisallow: /\n')
z=zipfile.ZipFile('cocina-online.zip','w',zipfile.ZIP_DEFLATED); [z.write('sitio/'+f,f) for f in ('_worker.js','robots.txt')]; z.close()
