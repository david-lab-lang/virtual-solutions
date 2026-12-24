# Finalegre

App sencilla para administrar el dinero personal (o el de un negocio) en tiempo real. Usa una paleta de azul marino, azul y verde pensada para transmitir seguridad y control, con las tipografías de Virtual Solutions.

## Qué hace

- **Saldo en vivo** dividido en tres bolsillos (Disponible, Ahorrado e Invertido), con lo que se debe en tarjeta restado del total.
- **Ocho tipos de movimiento**, cada uno con su explicación:
  | Tipo | Qué pasa con el dinero |
  |---|---|
  | Recibir | Entra a Disponible (salario, pagos, regalos) |
  | Vender | Entra a Disponible |
  | Comprar | Sale de Disponible, o suma a la deuda si se paga con tarjeta (gastos del día) |
  | Pagar | Igual que Comprar (arriendo, servicios, préstamos) |
  | Pagar tarjeta | Disponible → baja la deuda de la tarjeta. Solo los intereses cuentan como gasto |
  | Guardar | Disponible → Ahorrado |
  | Invertir | Disponible → Invertido |
  | Liquidar | Ahorrado o Invertido → Disponible (la ganancia suma al total) |
- **Guía de bienvenida** de 4 pasos la primera vez (se puede repetir desde Ajustes → Ayuda o desde el asistente).
- **Recordatorio de copia de seguridad** cada 30 días, si no está activa la copia en la nube.
- **Cuenta opcional** con correo y código (sin contraseña), **copia en la nube**, **suscripción** con prueba (Wompi), límite de preguntas a la IA por persona, **huella o rostro** y **recordatorio diario**. Se encienden al configurar el servidor: ver `servidor/README.md`. Sin él, la app funciona igual, solo en el dispositivo.
- **Instalable y sin conexión** (manifiesto, ícono y service worker) y lista para empaquetar como app de tiendas con Capacitor: ver `movil/README.md`.
- **Términos y condiciones** (`terminos.html`) y política de privacidad (`privacidad.html`), enlazados desde la bienvenida y Ajustes.
- **Gráfico circular por mes** en Análisis: lo que entró en el mes repartido en gastos, guardado, invertido y lo que queda disponible, con flechas para pasar de mes.
- **Asistente a la vista desde Inicio**: una tarjeta para preguntar con sugerencias. A quien empieza le aparece arriba de todo, con preguntas de uso de la app.
- **Movimientos**: historial agrupado por día, filtros por tipo y mes, búsqueda, edición y borrado con opción de deshacer.
- **Análisis**: entradas y salidas por mes, en qué categorías se va el dinero, cuánto se ahorra e invierte.
- **Diagnóstico**: revisa los movimientos y dice en palabras simples qué se está haciendo mal y qué bien:
  - gastar más de lo que entra;
  - no "pagarse primero", o apartar solo al final del mes;
  - la categoría que más pesa;
  - gastos hormiga, con su proyección al año;
  - el porcentaje del ingreso que se va en deudas;
  - las categorías que subieron frente al mes pasado;
  - qué parte de los gastos cubre ya el ingreso pasivo.

  Los dos puntos más urgentes aparecen en Inicio. Los principios vienen de la educación financiera clásica (por ejemplo, *El cuadrante del flujo de dinero*), con textos propios.
- **Asistente con IA** (Claude) que responde con base en los datos del usuario y conoce cómo funciona la app (guía en `guia.json`). Si no hay IA (por ejemplo, usuarios sin plan premium), funciona un asistente guiado sin conexión: usa la misma guía y, después de cada respuesta, muestra botones con los siguientes pasos.
- **Seguridad y control**:
  - Los datos se guardan en el dispositivo. Solo se copian al servidor, cifrados, si la persona activa la copia en la nube.
  - PIN de 6 dígitos: cifra todo con AES-256 (clave derivada con PBKDF2) y bloquea la app por inactividad. Tras 5 intentos fallidos hay esperas crecientes.
  - Botón para ocultar saldos, no permite mover más dinero del que hay, confirma antes de borrar.
  - Copia de seguridad (JSON, incluye la conversación del asistente), exportación a Excel (CSV) y restauración.
  - Historial del asistente guardado en el dispositivo (últimos 60 mensajes, cifrado con el PIN si hay PIN). "Nueva conversación" lo borra.
  - Se sincroniza al instante entre pestañas abiertas.

## Cómo usarla

### Solo la app (sin IA)
Sube la carpeta `finanzas/` a cualquier hosting (por ejemplo, Hostinger) y abre `https://tu-dominio.com/finanzas/`. El asistente funcionará en **modo guiado** (sin IA).

> El PIN necesita que la página se abra con **https** (o en `localhost`).

### Con el asistente de IA
El asistente usa la API de Claude a través de un pequeño servidor Node incluido en `servidor/`, para que la clave nunca llegue al navegador.

```bash
cd finanzas/servidor
npm install
ANTHROPIC_API_KEY=tu_clave npm start
# Abre http://localhost:3000
```

Variables opcionales:

| Variable | Para qué |
|---|---|
| `PORT` | Puerto (por defecto 3000) |
| `MODELO_IA` | Modelo de Claude (por defecto `claude-haiku-5-5`) |
| `ORIGEN_PERMITIDO` | Si la app vive en otro dominio, sus orígenes separados por coma (ej. `https://misitio.com,https://localhost,capacitor://localhost` para la web y la app de las tiendas); además cambia `iaUrl` en `config.js` a la URL completa del servidor |

Privacidad: si el usuario lo permite (Ajustes → "Compartir resumen con el asistente"), la IA recibe sus saldos, totales del mes y los últimos 20 movimientos **sin las notas**. Si lo desactiva, solo recibe la pregunta.

## Archivos

```
finanzas/
├── index.html      Pantallas de la app
├── app.css         Estilos (paleta de confianza y tipografías de la web)
├── app.js          Lógica: saldos, cifrado, gráficos, asistente
├── cuenta.js       Cuenta, nube, suscripción, huella y recordatorio
├── config.js       Dirección del servidor de IA
├── guia.json       Guía de uso que conoce el asistente (edítala para enseñarle cosas nuevas)
├── instrucciones-ia.md  Personalidad, temas y reglas del asistente con IA (incluye "explicar como profesor")
├── calculo.js      Calculadora exacta (sin eval) que la IA usa como herramienta
└── servidor/       Servidor Node: IA, cuentas, copias, pagos y recordatorios (opcional)
```

## Cómo funciona el asistente

El asistente elige solo el mejor modo disponible:

1. **Dentro de claude.ai** (vista previa): conversa con Claude directamente. La primera vez pide permiso al usuario.
2. **Con el servidor** (`finanzas/servidor`): conversa con Claude usando tu clave de la API.
3. **Asistente guiado**: sin IA. Después de cada respuesta muestra botones con los siguientes pasos, para que nadie quede sin saber qué hacer. Responde a preguntas frecuentes, da consejos distintos y explica cálculos (porcentajes, regla 50/30/20, metas de ahorro, interés compuesto, operaciones) paso a paso.

En los modos con IA, Claude recibe `instrucciones-ia.md` + `guia.json` y una herramienta `calcular` (de `calculo.js`): hace cada operación con la herramienta para que los números sean exactos y explica el proceso como un profesor.

## Enseñarle al asistente

Todo lo que el asistente sabe sobre la app está en `guia.json`. Cada tema tiene:
- `claves`: frases (en minúsculas y sin tildes) con las que el asistente guiado reconoce la pregunta.
- `respuesta`: el texto que se muestra. Admite `**negrita**`, `*cursiva*` y listas con `- `.

El asistente con IA recibe la guía completa en sus instrucciones, así que al editar este archivo ambos modos aprenden lo mismo. Para cambiar su personalidad, temas o límites, edita `instrucciones-ia.md`. Reinicia el servidor después de cambiar cualquiera de los dos.
