# Agentes y horarios

## Pasada diaria (Madrid)
- **06:10** — Explorador → Verificador → Cadena (Archivista → Redactor → Revisor → Publicador → Vigilante). Respaldo a las **07:10**.
- **07:40** — Despensero. Respaldo a las **08:40**.
- Los horarios `schedule` de GitHub se mantienen como respaldo del respaldo.

## El despertador de Cloudflare
GitHub a veces no lanza sus ejecuciones programadas. Para no depender de eso, Sergio tiene un Worker de Cloudflare («despertador», código en `despertador/despertador.js`, fuera del repositorio) que llama a la API de GitHub y arranca los workflows con `workflow_dispatch`:

```json
{ "ref": "main", "inputs": { "origen": "despertador" } }
```

- Explorador: 06:10 y 07:10.
- Despensero: 07:40 y 08:40.

Una ejecución con `origen = "despertador"` se trata **exactamente igual que una pasada de `schedule`**: respeta la hora, no repite la pasada del día y deja las marcas con `modo: "programado"`. Un lanzamiento manual de verdad (botón «Run workflow», `origen` vacío) sigue funcionando como siempre.

El campo `origen` **no se toca a mano**: es solo para el despertador. En el repositorio no hay ninguna clave; el token de GitHub vive como secreto en Cloudflare.

## El Analista (lunes)
- **08:10** — Analista: lee las visitas de Cloudflare, revisa el SEO, junta las tendencias de IA de la semana y las visitas de Wikipedia, y deja 3-5 propuestas para Sergio. Solo propone; no cambia nada.
- El **Despensero** lee cada día el feed RSS oficial de «Tendencias del momento» de Google Trends en 13 países y guarda solo las búsquedas de IA en `agentes/analista/estado/tendencias.json` (máximo 60 días). Ese paso es solo código, sin DeepSeek, y va con `continue-on-error`.
- Fuentes: Google Trends (solo `/trending/rss`) y Wikimedia pageviews (CC0). Prohibido `/explore`, `/trends/api`, pytrends y los servicios de pago.

## Secciones nuevas (sin workflows nuevos)
- **Trucos de la gente:** el Revisor ya no rechaza la propuesta del día por encontrarse a sí misma; los usados quedan como `publicado` o `rechazado`. Como mucho 1 de cada 3 trucos publicados puede ser de imagen; el resto son tareas de texto.
- **Lo que monta la gente:** va dentro del Redactor, el Revisor y el Publicador que ya corren en la Cadena. Coge «Show HN» de IA de los últimos 14 días con 20 puntos o más, escribe la ficha y la publica en `data/montajes.json` (máximo 1 al día y 30 a la vez). Se puede saltar con `--sin-montajes`.
- **Complementos:** también dentro de la Cadena. Busca extensiones y programas pequeños en GitHub con licencia libre, 200 estrellas o más y cambios recientes; publica en `data/complementos.json` (máximo 1 al día y 40 a la vez) y repasa cada 30 días los que ya están. Se puede saltar con `--sin-complementos`.
- **Vigilante:** avisa con nivel `ojo` si pasan 3 días seguidos sin publicar nada en estas tres secciones.
