# Cómo seguir editando la app

Esta guía es para que puedas cambiar la app tú mismo, con Claude Code como copiloto. Configurarlo la
primera vez toma unos 30 a 45 minutos. Después, cada cambio es conversar, probar y publicar.

No necesitas saber programar: Claude Code escribe el código. Lo que sí conviene es entender cómo están
conectadas las piezas, porque eso te permite juzgar si lo que te propone tiene sentido y darte cuenta
cuando algo no calza. Para eso son las dos primeras secciones.

---

## 1. Cómo está armado todo

```
  Tu computador              GitHub                     Tu teléfono
  (donde editas)   push →    (guarda el código y   →    (abre la página
                             lo publica como página)     y la usa)
                                                              ↕
                                                     Puente (Apps Script)
                                                              ↕
                                                     Hoja de Google (los datos)
```

- **La app es una página web.** Son unos pocos archivos (`index.html`, `app.js`, `estilos.css`, etc.).
  No hay servidor propio ni base de datos aparte: GitHub sirve esos archivos gratis con un servicio
  llamado *GitHub Pages*, en https://bastipanda.github.io/ruta-notas/.
- **Los datos no están en el código.** Las visitas que registras se guardan primero en el teléfono y
  después se envían a la hoja de Google. Por eso cambiar el código no borra tus datos, salvo que se
  toque alguna de las piezas delicadas de la sección 7.
- **El puente** es un programa chico que vive dentro de la hoja (en Apps Script) y recibe lo que manda
  la app. Su código está en `apps-script/Codigo.gs`, pero lo que corre de verdad es la copia pegada en
  la hoja. Cambiar ese archivo aquí **no cambia el puente**: hay que pegarlo en la hoja y publicar
  una versión nueva. Claude te guía.

En resumen: los cambios de pantallas, textos, colores y botones se publican con un push. Los que tocan
el puente necesitan además ese paso en la hoja. Puedes hacer cualquier cambio que te parezca
conveniente; las reglas de la sección 7 no son permisos, son las piezas que sostienen tus datos.

---

## 2. Las palabras que vas a ver

- **Terminal:** una ventana donde le das instrucciones al computador escribiendo en vez de hacer clic.
  Se ve como una pantalla con texto y un cursor. Cada línea que escribes y confirmas con Enter es un
  *comando*. Asusta al principio, pero vas a usar cuatro o cinco comandos, siempre los mismos.
- **Git:** un programa que guarda el historial completo de cambios del proyecto. Cada versión queda
  guardada, así que cualquier cambio se puede deshacer.
- **Repositorio (repo):** la carpeta del proyecto con todo su historial. Hay una copia en GitHub (la
  oficial) y otra en tu computador (donde trabajas).
- **Clonar:** descargar el repositorio a tu computador por primera vez.
- **Commit:** una "foto" del proyecto con un mensaje que explica qué cambió y por qué. Queda solo en tu
  computador hasta que lo subes.
- **Push:** subir tus commits a GitHub. **En este proyecto, hacer push = publicar**: unos minutos
  después el cambio está en el teléfono.
- **Pull:** traer a tu computador lo que otro subió a GitHub. Como Bastián también puede editar, se hace
  siempre antes de empezar.
- **Servidor local:** una forma de abrir la app en tu propio navegador, desde tu computador, para
  probarla antes de publicarla. Nadie más la ve.

---

## 3. Instalar lo necesario (una vez)

Sabes que algo quedó instalado cuando, en una terminal nueva, el comando de control responde con un
número de versión en vez de un error.

### Cómo abrir la terminal
Tecla Windows, escribe `PowerShell` y ábrelo (también sirve "Terminal"). Se abre una ventana con una
línea parecida a `PS C:\Users\tu-nombre>`: eso indica en qué carpeta estás parado. Ahí escribes.

Después de instalar algo, **cierra la terminal y abre una nueva**. La que estaba abierta no se entera
de lo recién instalado y te va a decir que no lo encuentra.

### Git
- Descárgalo de https://git-scm.com e instálalo dejando las opciones que vienen marcadas. Son
  muchas pantallas; las opciones por defecto sirven.
- **Control:** `git --version` responde algo como `git version 2.4x`.

### Python (solo para probar la app en tu computador)
- Descárgalo de https://www.python.org. En la primera pantalla del instalador marca
  **"Add python.exe to PATH"**. Si no lo marcas, la terminal no lo encuentra.
- **Control:** `python --version` responde algo como `Python 3.1x`. Si en vez de eso se abre la
  Microsoft Store, es que Python no quedó instalado o falta el PATH: reinstálalo marcando esa casilla.

### Claude Code
- Se instala desde https://claude.com/claude-code. Hay una versión para la terminal y otra dentro de la
  app de escritorio de Claude. La de escritorio es más cómoda para partir.
- Necesita una suscripción de Claude, así que tiene costo. Revisa el precio en esa página.
- Si alguna instrucción de esta guía no calza con lo que ves al instalar, pregúntale a Claude
  directamente: sabe cómo se instala a sí mismo.

### Cuenta de GitHub
- Créala en https://github.com si no tienes, y pásale tu usuario a Bastián para que te invite.
- Te llega un correo de invitación. Acéptalo.
- **Control:** en https://github.com/bastipanda/ruta-notas puedes editar archivos (aparece el ícono
  del lápiz al abrir uno).

---

## 4. Primera vez: traer el proyecto y presentárselo a Claude

1. En la terminal, ve a la carpeta donde quieres guardar el proyecto. Por ejemplo, Documentos:
   `cd $HOME\Documents`

   (`cd` significa "cambiar de carpeta": es como hacer doble clic en una carpeta, pero escribiendo.
   La línea de la terminal cambia y ahora termina en `\Documents>`.)
2. Clona el repositorio:
   `git clone https://github.com/bastipanda/ruta-notas.git`

   **Control:** aparece la carpeta `ruta-notas` en Documentos, con `index.html`, `app.js` y `CLAUDE.md`.
3. Abre Claude Code en esa carpeta. En la app de escritorio, elige la carpeta `ruta-notas` al crear la
   sesión. En la terminal, `cd ruta-notas` y después `claude`.
4. Pégale este mensaje:

> Voy a seguir editando esta app, que uso para vender tarjetas NFC puerta a puerta. Lee CLAUDE.md
> completo, en especial "Quién edita y cómo trabajar" y "Lo que no se puede romper", y BACKLOG.md.
> Después explícame cómo está armada la app, qué partes son delicadas y cómo la pruebo en mi
> computador antes de publicar. No cambies nada todavía.

**Por qué funciona:** `CLAUDE.md` es la memoria del proyecto. Claude Code lo lee solo cada vez que abres
la carpeta y ahí está todo: qué es la app, cómo está construida, qué se decidió y por qué, y qué no se
toca. No tienes que explicarle el proyecto desde cero cada vez.

---

## 5. Cómo trabajar bien con Claude Code

- **Pide el resultado, no la técnica.** "Quiero que en la ficha se vea primero el botón de Google" es
  mejor que "mueve el div". Él sabe dónde está cada cosa.
- **Lee su propuesta antes de aceptar.** El proyecto está configurado para que te proponga antes de
  cambiar. Si menciona algo de la lista "Lo que no se puede romper", detente y pregunta por qué es
  necesario.
- **Un cambio a la vez.** Si pides cinco cosas juntas y algo falla, cuesta saber cuál fue.
- **Te va a pedir permiso** para correr comandos o modificar archivos. Lee qué quiere hacer y, si no
  entiendes, pregúntale antes de aprobar.
- **Si no sabes algo, pregúntale.** "¿Qué es esto?" o "¿por qué hiciste esto así?" son preguntas
  válidas; responderlas es parte de su trabajo.
- **Cuando termines un tema, empieza una conversación nueva.** Las conversaciones largas gastan más y
  él se confunde más. Lo importante queda en `CLAUDE.md` y `BACKLOG.md`, así que no se pierde nada.

---

## 6. El ciclo de cada cambio

1. **Trae lo último:** pídele a Claude que haga `git pull`, o escríbelo tú en la terminal dentro de la
   carpeta. Si Bastián subió algo y no lo traes, después tus cambios y los suyos chocan.
2. **Pide el cambio** y aprueba la propuesta.
3. **Pruébalo en tu computador.** Claude puede levantar el servidor local; si no, en la terminal, dentro
   de la carpeta: `python -m http.server 8123`. Después abre
   http://localhost:8123 en el navegador. Para verlo como teléfono: F12 y el ícono de celular.
   La terminal queda ocupada mientras el servidor corre; para cerrarlo, Ctrl + C.
4. **No conectes la hoja real mientras pruebas.** Lo que registres probando quedaría mezclado con tus
   visitas de verdad. Sin conectar, todo queda solo en ese navegador y se borra desde Resumen.
5. **Commit y push.** Claude te resume qué cambió y espera tu OK antes de subirlo. Unos dos minutos
   después está publicado.
6. **Míralo en el teléfono.** Si sigue igual, cierra la app y ábrela de nuevo. Si aun así no cambia,
   probablemente faltó subir el número `?v=` en `index.html`: el teléfono guarda una copia de los
   archivos y ese número le avisa que hay versión nueva. Pídeselo a Claude.

---

## 7. Lo delicado, en corto

El detalle está en `CLAUDE.md`, pero la idea general es que hay piezas que conectan el código con tus
datos reales, y si se cambian mal los datos quedan "huérfanos":

- **Las columnas de la hoja:** se pueden agregar al final, nunca reordenar ni renombrar.
- **Los nombres internos** (de familias, guiones y locales, y las claves que usa el teléfono para
  guardar): los textos que se ven se cambian libremente; los nombres internos, no.
- **Nada de lo que trae Google se guarda:** lo prohíben sus condiciones de uso.
- **Ninguna clave ni contraseña en el código:** el repositorio es público y cualquiera puede leerlo.

---

## 8. La hoja y el puente

Bastián te comparte la hoja como editor. Con eso puedes ver y editar la hoja, abrir el puente
(**Extensiones > Apps Script**) y publicar versiones nuevas del puente. La primera vez que uses el menú
"Ventas NFC", Google te pide autorizar el script con tu cuenta. Es normal: acepta.

### Cambiar el puente
1. Claude cambia `apps-script/Codigo.gs` en tu computador. Copia el archivo completo.
2. En Apps Script, reemplaza todo el código por el nuevo y guarda (ícono del disquete).
3. **Implementar > Gestionar implementaciones**, toca el lápiz, en "Versión" elige **Versión nueva**
   y luego **Implementar**. La dirección del puente no cambia y la app sigue conectada.
   **Control:** la app abre y la línea de arriba queda verde.

Si en el paso 3 Google no te deja editar la implementación (porque la creó Bastián), crea una propia:
**Implementar > Nueva implementación**, tipo "Aplicación web", ejecutar como "Yo", acceso "Cualquier
usuario". Te da una dirección nueva que termina en `/exec`. Para cambiar la app a esa dirección:
1. **Antes de nada**, revisa que la línea de arriba de la app diga "Conectada: todo está guardado".
   Si dice "registros por enviar", espera a tener señal. **Desconectar borra lo que no se ha enviado.**
2. Resumen > Desconectar. Pega la dirección nueva y la clave (menú de la hoja "Ventas NFC > Ver clave").

Un cambio de puente se publica **antes** que el cambio de la app que lo usa. Al revés, la app le pide
al puente algo que todavía no sabe hacer.

### La clave de Google y el límite
La consulta a Google Maps usa la cuenta de facturación de Bastián, con su tarjeta. El límite de 900
consultas al mes (`LIMITE_MES` en `Codigo.gs`) existe para que eso nunca cueste plata: Google regala
1.000 al mes. Subirlo puede generar cobros en su tarjeta, así que eso sí háblalo con él.
"Ventas NFC > Consultas de Google usadas" te muestra cuántas van.

---

## 9. Si algo sale mal

- **"rejected" o "failed to push" al publicar:** alguien subió algo antes que tú. Haz `git pull` y
  vuelve a intentar. Si aparece la palabra "conflict", pídele a Claude que lo resuelva y que te explique
  qué decidió.
- **La primera vez que publiques, se abre una ventana para iniciar sesión en GitHub.** Viene con Git
  para Windows. Elige iniciar sesión con el navegador y autoriza. Queda guardado y no lo vuelve a
  pedir. Si en cambio la terminal te pide una contraseña y la tuya no funciona, es porque GitHub ya no
  acepta contraseñas por ahí: pídele a Claude que te ayude a configurar el acceso.
- **Publicaste y la app quedó rota:** pídele a Claude "deshaz el último cambio con `git revert` y
  publícalo". Ese comando crea un cambio nuevo que devuelve todo a como estaba, sin borrar el historial.
  Tus visitas no se pierden: están en el teléfono y en la hoja.
- **No sabes qué pasó:** cópiale a Claude el mensaje de error tal cual. Con eso suele bastar.
