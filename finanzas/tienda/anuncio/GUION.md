> **Historial.** La app ahora se llama **Suma Lukas**. En los videos `suma-lukas-FINAL-*` la voz termina en "la plata te alcance" y el nombre sale solo en pantalla. Los textos de abajo conservan el nombre anterior. El siguiente anuncio usa `GUION-NUEVO.md`.

# Anuncio de Cuentas Claras: guion

- **Formato:** vertical 9:16 (1080 × 1920), 49 segundos. Sirve para Reels, TikTok, Shorts y Stories.
- **Archivos:**
  - `cuentas-claras-anuncio-9x16.mp4`: el video animado, sin audio, con subtítulos.
  - `anuncio.html`: la fuente del video. Se puede cambiar un texto o una cifra y volver a generarlo.
- **Público:** personas de 22 a 40 años con ingreso fijo o independientes, a quienes "no les alcanza" la plata aunque trabajan todo el mes.

## Versión final con voz (35 s)

`cuentas-claras-anuncio-9x16.mp4` ya trae la voz de ElevenLabs (Alberto Rodríguez, *Serious Narrative*), sincronizada frase por frase:
- La voz termina en "Pruébala gratis" (32,9 s). Lo que venía después en el audio se quitó.
- El volumen está normalizado para redes (−14 LUFS).
- La tarjeta final se queda en pantalla hasta el segundo 35.

**Con música:** los archivos `suma-lukas-FINAL-35s.mp4`, `-15s` y `-8s` están listos para publicar. La música es original (la genera `musica.py`), empieza triste y cambia a optimista en "Ahora imagina verlo todo claro". Los archivos sin "FINAL" traen solo la voz, por si quieren usar otra canción.

Si graban otra voz, en `anuncio.html` solo hay que cambiar la lista `MAPA`: el segundo en que empieza y termina cada frase.

La tabla de abajo es la versión original de 49 segundos y sirve de guía para el ritmo y la emoción.

## La emoción que buscamos

El anuncio sigue un arco de tres partes. Así es como un anuncio genera emoción y no solo informa.

1. **Identificación (0–16 s): "ese soy yo".** El espectador se reconoce. Trabaja, le pagan y a los pocos días ya no tiene nada. El tono es cansancio y frustración, y la figura se pone roja y agacha la cabeza.
2. **Revelación (16–25 s): "ah, por eso".** La culpa no es del sueldo: es no ver a dónde se va la plata. Los gastos pequeños suman una cifra que duele ($ 380.000). Esa cifra es el golpe emocional.
3. **Alivio y esperanza (25–49 s): "esto lo puedo arreglar".** La app muestra todo claro, explica qué corregir y protege los datos. La figura levanta los brazos, se pone verde y el ahorro sube. Cierra con un llamado a la acción.

La regla: **primero el dolor, después la solución.** Nunca abrir con el logo.

## Guion con tiempos

La voz debe ser cercana y en español colombiano neutro, como alguien que te habla de frente y no como un locutor de radio. En la primera parte va más lenta y grave; desde el segundo 25 sube de energía.

| Tiempo | En pantalla | Voz en off | Música y sonido |
|---|---|---|---|
| 0,0 – 4,4 | La figura trabaja; un calendario se llena del día 1 al 30. | "Trabajas todo el mes." | Piano suave, tono menor. *Tic* por cada día. |
| 4,5 – 7,9 | Llega la notificación **+$ 2.500.000**. | "Por fin llega el pago…" | Sonido de notificación. Pequeño respiro. |
| 8,0 – 12,4 | El saldo baja hasta **$ 0** y se pone rojo; la figura se encoge. | "…y a los diez días, ya no queda nada." | La música baja. Un golpe grave cuando llega a $ 0. |
| 12,5 – 15,9 | La figura, triste, se lleva la mano a la cabeza. | "Y no es que ganes poco." | Casi silencio. **Pausa de 1 segundo antes de la siguiente frase.** |
| 16,0 – 20,9 | Las monedas salen volando a Domicilios, Antojos, Suscripciones y Tarjeta. | "Es que no ves a dónde se va." | Sonido de monedas. |
| 21,0 – 25,4 | Se llena una cuadrícula de gastos pequeños: **$ 380.000**. | "Un tinto aquí, un domicilio allá… trescientos ochenta mil pesos al mes." | Pausa breve antes de decir la cifra. Golpe grave al final. |
| 25,5 – 29,4 | Aparece el celular con la app y su gráfico circular. | "Ahora imagina verlo todo claro." | **Cambio de tono:** la música pasa a mayor, entra el ritmo y sube la energía. |
| 29,5 – 33,4 | Pantalla del diagnóstico. | "Qué estás haciendo mal… y cómo corregirlo." | |
| 33,5 – 37,0 | Pantalla del asistente. | "Con un asistente que te lo explica paso a paso." | |
| 37,1 – 40,4 | Candado y tres frases: sin banco, sin cuenta, datos en tu celular. | "Sin conectar tu banco. Tus datos se quedan en tu celular." | Sonido suave de candado. |
| 40,5 – 44,4 | La figura celebra y el ahorro sube a **$ 1.200.000**. | "Y por fin… que la plata te alcance." | Momento más alto de la música. |
| 45,0 – 49,0 | Tarjeta final: **Cuentas Claras**. Ve en qué se va tu dinero. **Pruébala gratis**. | "Cuentas Claras. Pruébala gratis." | La música termina en un acorde limpio. |

**Texto completo de la voz** (unos 40 segundos leído con calma, para pegar en un generador de voz o leer al grabar):

> Trabajas todo el mes. Por fin llega el pago… y a los diez días, ya no queda nada.
> Y no es que ganes poco. Es que no ves a dónde se va.
> Un tinto aquí, un domicilio allá… trescientos ochenta mil pesos al mes.
> Ahora imagina verlo todo claro. Qué estás haciendo mal… y cómo corregirlo. Con un asistente que te lo explica paso a paso.
> Sin conectar tu banco. Tus datos se quedan en tu celular.
> Y por fin… que la plata te alcance. Cuentas Claras. Pruébala gratis.

## Cómo terminarlo (voz y música)

1. **Voz:**
   - **Opción A:** grabarla con el celular en un cuarto pequeño y sin eco (un clóset con ropa funciona muy bien).
   - **Opción B:** usar un generador de voz con IA en español latino y elegir una voz cálida, no de locutor.
2. **Música:** usar la biblioteca de música libre de la plataforma (TikTok, Instagram o YouTube Audio Library) para no tener problemas de derechos. Busquen "emotional piano to uplifting" o una pista que empiece triste y se vuelva optimista cerca de la mitad.
3. **Unir todo** en CapCut o el editor de la plataforma:
   - Ajusten la voz a los tiempos de la tabla.
   - Bajen la música mientras habla la voz (entre −18 y −22 dB).
   - Suban la música en el cambio del segundo 25 y en el cierre.
4. **Subtítulos:** el video ya los trae. No agreguen los automáticos de la plataforma, porque se verían dos veces.

## Versiones cortas para pautar

- **15 segundos** (el mejor para pauta pagada): usen 0–4,4, 8–12,4, 21–25,4, 25,5–29,4 y el cierre 45–49. Texto: "Trabajas todo el mes… y a los diez días no queda nada. Un tinto aquí, un domicilio allá: $ 380.000 al mes. Mira a dónde se va tu plata. Cuentas Claras."
- **6 segundos** (gancho): de 21 a 25,4 más el cierre. Texto: "$ 380.000 al mes en gastos pequeños. ¿Sabes en qué se te va? Cuentas Claras."

## Texto para la publicación

> ¿Te pagan y a los 10 días ya no tienes nada? 😮‍💨
> No es que ganes poco: es que no ves a dónde se va.
> Cuentas Claras te muestra en qué se va tu plata, qué estás haciendo mal y cómo corregirlo. Sin conectar tu banco: tus datos se quedan en tu celular.
> 👉 Pruébala gratis.
> #FinanzasPersonales #Ahorro #Colombia #PlataQueAlcanza

## Para que la pauta funcione

- Prueben **dos ganchos distintos** con el mismo video: "Trabajas todo el mes" contra "¿A los 10 días ya no tienes nada?". Dejen el que tenga mejor retención a los 3 segundos.
- Las cifras del video ($ 2.500.000, $ 380.000, $ 1.200.000) son **de ejemplo**. Si en algún texto prometen ahorros, deben poder sostenerlos: no digan "ahorrarás $ 1.200.000" como garantía. El video lo muestra como una historia, no como una promesa.
- Antes de pautar, la app debe estar publicada y el botón debe llevar a la tienda o a la página de descarga.

## Volver a generar el video

Si cambian un texto o una cifra en `anuncio.html`:
- Para verlo en vivo, abran `anuncio.html?vivo` en el navegador.
- Para exportarlo, se toma cada cuadro a 30 fps y se une con ffmpeg: `ffmpeg -framerate 30 -i f%05d.jpg -c:v libx264 -crf 19 -pix_fmt yuv420p anuncio.mp4`.
