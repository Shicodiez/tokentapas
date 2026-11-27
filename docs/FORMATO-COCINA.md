# La cocina — panel de control privado de TokenTapas

Un panel separado de la web pública, solo para Sergio. Desde aquí ve cómo funciona todo y da las órdenes.
- Carpeta: `cocina/`. Es otro proyecto de Cloudflare Pages, con carpeta raíz `cocina` y sin comando de build.
- Dirección: `cocina.tokentapas.com` (cuando esté el dominio), protegida con Cloudflare Access. Para entrar pide el correo de Sergio y le manda un código.
- No se enlaza desde la web y lleva `noindex`, así que Google no la encuentra.
- Ahora mismo funciona en **modo ejemplo** (`MODO_EJEMPLO = true` en `cocina/index.html`), con datos inventados.

## Secciones
| Sección | Qué enseña |
|---|---|
| Comandas pendientes | Los cambios que proponen los agentes: por qué, cómo está ahora, cómo quedaría y el riesgo. Botones «Vale», «No» y «Decirle algo». |
| Los cocineros | Los 8 agentes: qué hace cada uno, su estado y qué hizo la última vez. Botones «Que trabaje ya» y «Pausar» o «Reanudar». |
| El comedor | Las visitas de los últimos 7 días, de dónde vienen y las páginas más vistas (Cloudflare Web Analytics). |
| El chivato | Los avisos del Vigilante. |
| Lo que has decidido | El historial de decisiones y órdenes de Sergio. |

## Contrato con los agentes (para Kilo) — carpeta `control/` del repositorio
Los agentes **escriben** su estado y sus propuestas. El panel las **lee**. Cuando Sergio decide algo, el panel lo **escribe** para que el agente lo lea.

1. `control/agentes.json` → lista con un objeto por agente: `{ "id", "nombre", "que", "estado": "ok|fallo|trabajando|pausado", "ultima": "AAAA-MM-DDTHH:MM", "resumen" }`. Cada agente actualiza su propia línea cada vez que trabaja.
2. `control/propuestas/<id>.json` → `{ "id", "agente", "fecha", "riesgo": "bajo|medio|alto", "titulo", "porque", "antes", "despues", "cambio": { …lo que haría falta para aplicarlo… } }`. Todo se escribe en lenguaje sencillo, sin jerga.
3. `control/decisiones/<id>.json` → lo escribe el panel: `{ "propuesta", "decision": "si|no", "mensaje", "fecha" }`. El agente solo aplica el cambio si `decision` es `si`, y siempre lee el `mensaje` de Sergio.
4. `control/ordenes/<fecha>-<agente>.json` → lo escribe el panel: `{ "agente", "orden": "trabajar|pausar|reanudar", "fecha" }`.
5. `control/avisos.json` → `[ { "fecha", "nivel": "grave|ojo|info", "texto" } ]`. Lo escribe el Vigilante.

**Regla:** ningún agente aplica una propuesta sin una decisión `si` de Sergio.

## Lo que falta para que funcione de verdad
- Unas funciones de Cloudflare (`cocina/functions/api/`) que lean y escriban `control/` en GitHub con un token guardado como secreto. Las hace Claude.
- Que los agentes usen la carpeta `control/` (Kilo).
- Activar Cloudflare Access para proteger la dirección.
- Poner `MODO_EJEMPLO = false`.
