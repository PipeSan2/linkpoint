# Cómo seguir editando la app

Guía para quien se suma a editar la app. Es para leerla una vez, al empezar.

## Lo que necesitas
- Una cuenta de GitHub, que es donde vive el código. Bastián te invita como colaborador y te llega un
  correo para aceptar.
- **Git**, el programa que guarda el historial de cambios y los sube a GitHub: https://git-scm.com
- **Claude Code**, para editar conversando: https://claude.com/claude-code. Pide una suscripción de
  Claude, así que tiene costo. Para cambios chicos, como un texto, también se puede editar directo en
  la página de GitHub, gratis.
- Python, para probar la app en tu computador. Claude Code te ayuda a instalarlo si no lo tienes.

## Primera vez
1. Acepta la invitación del correo de GitHub.
   **Control:** en https://github.com/bastipanda/ruta-notas aparece el botón para editar archivos.
2. En una terminal, copia el proyecto a tu computador:
   `git clone https://github.com/bastipanda/ruta-notas.git`
   **Control:** queda una carpeta `ruta-notas` con `index.html`, `app.js` y `CLAUDE.md`.
3. Abre Claude Code dentro de esa carpeta y pégale el mensaje de abajo.

## Mensaje para pegarle a Claude Code
> Voy a seguir editando esta app, que uso para vender tarjetas NFC puerta a puerta. Lee CLAUDE.md
> completo, en especial "Quién edita y cómo trabajar" y "Lo que no se puede romper", y BACKLOG.md.
> Después explícame en simple cómo está armada la app, qué partes son delicadas y cómo la pruebo en mi
> computador antes de publicar. No cambies nada todavía.

## Cada vez que edites
1. `git pull`, para traer lo último antes de tocar nada.
2. Pide el cambio. Claude Code te propone qué hará y espera tu OK.
3. Pruébalo en tu computador, sin conectar la hoja real.
4. Commit, y `git push` para publicarlo. Unos minutos después lo ves en el teléfono.

## Si algo se rompe
Tus datos no se pierden: están en la hoja de Google y en tu teléfono. Pídele a Claude Code que deshaga
el último cambio con `git revert` y que lo publique; la app vuelve a como estaba.
