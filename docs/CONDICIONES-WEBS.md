# Condiciones de uso de las webs que leen los agentes

> **Qué es:** la ficha legal de cada web de `agentes/comun/dominios-permitidos.json`. Dice qué permite cada una y en qué nos basamos.
> **Quién la mantiene:** solo Claude, en la «Revisión mensual» (día 1 de cada mes). Los agentes NO leen condiciones de uso: es una decisión legal y la toma Claude.
> **Regla:** si las condiciones de una web cambian y ya no está claro que lo permitan, esa web sale de la lista blanca el mismo día y se avisa a Sergio. Una web nueva no entra en la lista blanca sin su fila aquí.
> **Última revisión completa:** 7 dic 2026 (Claude).

| Web (host) | Para qué la usamos | Qué dicen sus condiciones | En qué nos basamos | Revisado |
|---|---|---|---|---|
| huggingface.co + us.aws.cdn.hf.co | Dataset de LMArena | Descarga pública documentada; el dataset es CC BY 4.0 (citar) | Ficha del dataset `lmarena-ai/leaderboard-dataset` y Terms of Service de Hugging Face (no prohíben descargar datasets públicos) | 7 dic 2026 |
| epoch.ai | Benchmarks (CSV) | Datos CC BY 4.0 (citar) | Página de datos de Epoch AI | 1 dic 2026 |
| openrouter.ai | Ranking diario (`/api/v1/`) | API oficial con clave; datos CC BY 4.0, uso comercial permitido citando «Source: OpenRouter… as of <fecha>» | Documentación de la Data API de OpenRouter | 1 dic 2026 |
| models.dev | `api.json` | Proyecto abierto con licencia MIT | Licencia del repositorio de models.dev | 1 dic 2026 |
| trends.google.com | RSS de tendencias | Solo el RSS (hecho para programas); prohibido `/explore` | Condiciones de Google (solo prohíben el acceso automático que vaya contra robots.txt) y robots.txt | 7 dic 2026 |
| wikimedia.org | Visitas a artículos | API oficial, datos CC0; normas de la API (User-Agent con contacto) | Wikimedia REST API y API:Etiquette | 7 dic 2026 |
| www.wikidata.org | Qué hace cada herramienta | API oficial `/w/api.php`, datos CC0; única excepción a robots.txt (fijada en `red.mjs`) | API:Etiquette de MediaWiki | 7 dic 2026 |
| api.github.com | Lanzamientos, README, licencias | API oficial de GitHub | Condiciones y Acceptable Use Policies de GitHub | 7 dic 2026 |
| raw.githubusercontent.com | CSV de prompts.chat | Solo ese archivo, CC0 1.0 (se comprueba en cada pasada) | Licencia del repo `f/awesome-chatgpt-prompts` | 7 dic 2026 |
| hn.algolia.com | Búsqueda de Hacker News | API pública documentada; solo título y enlace | Página de la API de HN Search | 7 dic 2026 |
| hacker-news.firebaseio.com | API oficial de Hacker News | API pública oficial | Repositorio `HackerNews/API` | 7 dic 2026 |
| support.google.com | Ayuda de Gemini (trucos) | Condiciones de Google solo prohíben ir contra robots.txt; robots.txt permite `/gemini/answer/` | Condiciones de Google y robots.txt | 7 dic 2026 |
| openai.com | Solo el RSS de noticias | RSS publicado por la propia compañía para programas; solo título y enlace | Feed oficial + robots.txt | 7 dic 2026 |
| blog.google | Solo los RSS | Igual que arriba | Feed oficial + robots.txt | 7 dic 2026 |
| blogs.microsoft.com | Solo el RSS | Igual que arriba | Feed oficial + robots.txt | 7 dic 2026 |
| mistral.ai | Solo el RSS | Igual que arriba; sus condiciones piden respetar robots.txt | Feed oficial + robots.txt | 7 dic 2026 |
| qwenlm.github.io | Solo el RSS del blog | Igual que arriba | Feed oficial + robots.txt | 7 dic 2026 |

## Webs quitadas o prohibidas (no volver a meter sin revisar)

| Web | Motivo | Fecha |
|---|---|---|
| meta.ai, meta.com, facebook.com, fb.com, about.fb.com, ai.meta.com, about.meta.com | Meta prohíbe la recogida automática sin permiso escrito | 1 dic 2026 |
| x.com, twitter.com | Bloquean a los robots | 1 dic 2026 |
| reddit.com, redd.it | Prohíben robots sin acuerdo | 1 dic 2026 |
| Portadas de «Por temática» (Suno, Ideogram, Runway, Pika, Lovable, ElevenLabs, Midjourney, Leonardo, Udio, Gamma, Luma, GitHub Copilot, Napkin, Perplexity, NotebookLM, Elicit, DeepL, Otter, remove.bg) | Sus condiciones prohíben robots en toda la web o no se pudieron leer | 7 dic 2026 |
| techcrunch.com | Sus condiciones prohíben robots para vigilar o sacar datos; sus RSS son solo para lectores de noticias | 7 dic 2026 |
| feeds.arstechnica.com | Condé Nast prohíbe usar su contenido con IA | 7 dic 2026 |
| theverge.com | No se pudieron leer las condiciones de Vox Media | 7 dic 2026 |
