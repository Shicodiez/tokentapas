# Antes de publicar: lo que hay que comprobar

El 21 dic 2026 Google dejó de enseñar la web y nadie lo vio en diez días. El 31 dic se publicaron 20 artículos en 12 idiomas sin mirar antes los datos. Esto es para que no se repita. **Manda sobre cualquier prisa, también sobre un «hazlo todo».**

## Siempre, antes de tocar algo que vea Google
1. **Mirar las apariciones día por día**, no el total: `control/indexacion.json` → `busquedas.dia`. Si han bajado, se para y se busca la causa.
2. **Escribir qué puede salir mal** y cómo se deshace. Si no se puede deshacer, decide Sergio.
3. **Contar las direcciones nuevas.** El tope está en `control/tope-google.json`; pasarse hace fallar la compilación local.
4. **Leer la norma del sitio que toque** (Google, cada red, cada web a la que se escribe), no fiarse de la memoria.
5. **Un cambio grande cada vez**, y esperar a ver el efecto. Con dos a la vez no se sabe cuál ha sido.

## Límites
- Como mucho **una guía nueva por semana**. Nada de tandas.
- **Ningún idioma nuevo para Google.** Volver a enseñar uno: de uno en uno, y solo si las apariciones llevan cuatro semanas subiendo.
- Una página nueva tiene que dar algo que no esté ya en otra nuestra. Si más de la mitad de su texto se repite, no se publica.
- Correos: un mensaje propio por sitio, una sola vez, y nunca a quien pide mensajes escritos por personas.

## Si Sergio pide algo que puede perjudicar
Se le dice **antes**, en una frase y con el dato, y se le propone la versión segura. Luego decide él.

## Después de publicar
- Ver en vivo lo que ha cambiado.
- Apuntarlo en `historial.md` con la fecha, para poder comparar.
- La alarma (`agentes/vigilante/lib/google.mjs`) avisa si las apariciones caen a menos de la mitad, si Google suelta páginas o si aparecen demasiadas de golpe.

## Intercambios de enlaces: no (2 ene 2027)
Ni Distribb ni otra red que cambie enlaces por enlaces, los ponga sola o los venda. Google lo pone como ejemplo de abuso («Link to me and I'll link to you») y avisa de que esas webs pueden bajar o desaparecer de los resultados. Los enlaces se consiguen pidiéndolos a quien le pueda servir la página (los correos) y publicando datos propios que otros quieran citar (el laboratorio).
