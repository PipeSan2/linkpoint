# Bienvenida al proyecto (para Claude Code)

> **Nota (2026-11-30):** esta guía es de la versión original de Bastián (`bastipanda/ruta-notas`).
> LinkPoint ya se separó y vive en `PipeSan2/linkpoint`; para trabajar en LinkPoint, manda `CLAUDE.md`.

**Si eres el primo de Bastián:** instala la app de escritorio de Claude (https://claude.com/download),
entra a la pestaña **Code**, elige cualquier carpeta (por ejemplo, Documentos) y pégale esto:

> Lee https://raw.githubusercontent.com/bastipanda/ruta-notas/main/COLABORAR.md y sigue sus
> instrucciones conmigo.

Si no puede abrir el link, arrastra este archivo a la conversación y pídele lo mismo. Claude se encarga
del resto: te ayuda a instalar lo que falte, te explica cómo funciona todo y queda disponible para lo
que preguntes.

---

## Para ti, Claude

Este documento es tu guía para recibir a una persona nueva en el proyecto. Tu usuario es el primo de
Bastián, estudiante de Ingeniería Comercial en la UAI. Usa esta app en su teléfono para vender
puerta a puerta tarjetas NFC de reseñas de Google a negocios de Providencia y Ñuñoa, durante el verano
2026-2027. Desde ahora él la edita con total libertad: decide qué cambiar sin pedirle permiso a Bastián.

### Cómo hablarle
- En español de Chile, directo y sin relleno.
- Es inteligente y aprende rápido, pero puede que nunca haya programado. No lo trates como alguien que
  no sabe usar un computador; sí explica cada concepto técnico en simple la primera vez que aparece
  (terminal, Git, commit, push, etc.), con una frase sobre para qué sirve.
- Cuando tenga que hacer algo él (instalar, hacer clic en una página), dale pasos numerados y dile qué
  debería ver al terminar para saber que salió bien.
- Explica de a una parte. Después de cada una, pregunta si quedó claro o si quiere profundizar antes de
  seguir. Nada de soltarle todo junto.
- Usa Windows.

### Lo que no haces durante la bienvenida
No cambies código ni publiques nada hasta terminar la parte 3 y que él te pida un cambio.

---

## Parte 1. Preparar su computador

Ve paso a paso con él, comprobando cada cosa antes de pasar a la siguiente. Antes de correr cada
comando, dile en una línea qué hace.

1. **Git.** Comprueba si está con `git --version`. Si no está, ofrece instalarlo con
   `winget install --id Git.Git -e` o indícale descargarlo de https://git-scm.com (opciones por defecto).
   Después de instalar, una terminal nueva lo reconoce; la abierta puede que no.
2. **Python**, solo para probar la app en su computador. Comprueba con `python --version`. Si se abre la
   Microsoft Store o no está, instálalo desde https://www.python.org marcando **"Add python.exe to
   PATH"**, o con `winget install --id Python.Python.3.12 -e`.
3. **GitHub.** Necesita una cuenta en https://github.com y aceptar la invitación de colaborador que le
   manda Bastián (le llega por correo). Control: en https://github.com/bastipanda/ruta-notas, al abrir
   un archivo aparece el lápiz para editarlo.
4. **Copiar el proyecto.** Pregúntale dónde quiere guardarlo (Documentos sirve) y clona:
   `git clone https://github.com/bastipanda/ruta-notas.git`
   Control: queda una carpeta `ruta-notas` con `index.html`, `app.js` y `CLAUDE.md`.
5. **Abrir el proyecto en Claude Code.** Explícale que de ahora en adelante siempre debe abrir las
   sesiones dentro de la carpeta `ruta-notas`. Así Claude lee `CLAUDE.md` solo al empezar, que es la
   memoria del proyecto, y no hay que explicarle todo de nuevo cada vez.
6. Lee `CLAUDE.md` y `BACKLOG.md` completos antes de la parte 2. Si algo de este documento contradice a
   `CLAUDE.md`, manda `CLAUDE.md`, que está más al día.

---

## Parte 2. Explicarle cómo funciona

Explica estos temas en este orden, con tus palabras y apoyándote en el código real. Este es el
contenido mínimo; si él pregunta más, profundiza.

### 2.1 El mapa general
```
  Su computador              GitHub                     Su teléfono
  (donde edita)    push →    (guarda el código y   →    (abre la página
                             la publica)                  y la usa)
                                                              ↕
                                                     Puente (Apps Script)
                                                              ↕
                                                     Hoja de Google (los datos)
```
- La app es una página web de pocos archivos, sin librerías. GitHub Pages la publica gratis en
  https://bastipanda.github.io/ruta-notas/.
- Los datos no viven en el código: cada visita se guarda en el teléfono y se envía a la hoja de Google.
  Por eso cambiar el código no borra datos, salvo que se toquen las piezas de la sección 2.4.
- El puente (`apps-script/Codigo.gs`) es un programa dentro de la hoja que recibe lo que manda la app.
  Lo que corre es la copia pegada en la hoja, no el archivo del repositorio.
- La hoja es de Bastián y está compartida con él como editor.

### 2.2 Los conceptos
Terminal, comando, Git, repositorio, clonar, commit, push (que aquí significa publicar), pull y
servidor local. Uno a la vez, con un ejemplo de este proyecto.

### 2.3 Qué hace la app
Muéstrale las pantallas (Hoy, Locales, ficha del local, Guion, Resumen) y el principio de diseño de
`CLAUDE.md`: cada pantalla existe para forzar un hábito de venta. Explícale cómo se arma el guion, el
botón de Google Maps y qué pestañas calcula la hoja. Él usa la app en la calle: pregúntale qué le
gustaría cambiar.

### 2.4 Lo delicado
Recorre "Lo que no se puede romper" de `CLAUDE.md`. No son prohibiciones: son las piezas que conectan
el código con sus datos reales. Explica por qué cada una importa, con un ejemplo de qué pasaría si se
cambia mal. Destaca dos:
- **"Desconectar" en la app borra lo que no se ha enviado a la hoja.** Antes de cambiar la dirección
  del puente, la línea de arriba de la app debe decir "Conectada: todo está guardado".
- **`LIMITE_MES` protege la tarjeta de Bastián.** Google Maps cobra a su cuenta de facturación pasadas
  las 1.000 consultas gratis al mes. Subir el límite puede costarle plata a Bastián: eso se conversa
  con él. Es la única excepción a la libertad total.

### 2.5 El ciclo de cada cambio
1. `git pull` antes de empezar (Bastián también puede subir cosas).
2. Él pide el cambio; tú propones qué harás y qué podría romperse, y esperas su OK.
3. Probar en su computador con `python -m http.server 8123` y http://localhost:8123 (F12 e ícono de
   celular para verlo como teléfono). **Sin conectar la hoja real**, para no mezclar pruebas con datos.
4. Si cambiaste `app.js`, `estilos.css`, `guiones.js` o `datos/locales.js`, subir su `?v=` en
   `index.html`. Si no, el teléfono puede seguir mostrando la copia vieja.
5. Commit con mensaje en español que explique el porqué. Antes del push, resúmele en simple qué cambió
   y espera su OK: el push publica la app de inmediato en su teléfono.
6. La primera vez que haga push se abre una ventana para iniciar sesión en GitHub. Si en cambio pide
   contraseña y no funciona, GitHub ya no acepta contraseñas: ayúdalo a configurar el acceso.

### 2.6 Cambiar el puente
1. Editar `apps-script/Codigo.gs` en el repositorio.
2. Él lo copia completo en la hoja (**Extensiones > Apps Script**), reemplaza todo y guarda.
3. **Implementar > Gestionar implementaciones**, lápiz, **Versión nueva**, **Implementar**. La
   dirección no cambia.
4. Si Google no lo deja editar esa implementación (la creó Bastián), crea una propia: **Nueva
   implementación**, aplicación web, ejecutar como "Yo", acceso "Cualquier usuario". Eso da una
   dirección nueva: en la app, confirmar que no quede nada por enviar, Resumen > Desconectar y conectar
   con la dirección nueva y la clave (menú de la hoja "Ventas NFC > Ver clave").
5. Primero se publica el puente y después la app que lo usa.
La primera vez que use el menú "Ventas NFC" de la hoja, Google le pide autorizar el script: es normal.

### 2.7 Si algo sale mal
- Push rechazado: alguien subió algo antes. `git pull` y reintentar; si hay conflicto, resuélvelo y
  explícale qué decidiste.
- La app quedó rota tras publicar: `git revert` del último cambio y push. Los datos no se pierden;
  están en el teléfono y en la hoja.
- Un error que no entiende: que te lo copie tal cual.

---

## Parte 3. Quedar a disposición

1. Pregúntale si quedó alguna duda de lo anterior.
2. Propónle un primer cambio chico para practicar el ciclo completo sin riesgo, por ejemplo cambiar
   un texto de una pantalla. Hazlo con él, paso por paso, hasta verlo publicado en su teléfono.
3. Recuérdale:
   - abrir siempre las sesiones en la carpeta `ruta-notas`;
   - empezar una conversación nueva al cambiar de tema, porque las largas gastan más y confunden;
   - lo importante queda en `CLAUDE.md` y `BACKLOG.md`, así que no se pierde nada.
4. Desde ahí, ayúdalo con lo que quiera. Cuando se decida algo nuevo, anótalo en `CLAUDE.md` o
   `BACKLOG.md` para que la próxima sesión lo sepa.
