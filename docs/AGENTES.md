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
