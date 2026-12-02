# Negocios por comuna (Overture Maps)

Un archivo por comuna de la Región Metropolitana con los negocios visitables según
[Overture Maps Foundation](https://overturemaps.org), release 2026-11-18.0. La app los junta con
OpenStreetMap al bajar una comuna o una estación de metro y quita los repetidos.

Formato de cada local: `[id, nombre, lat, lon, tipo, familia, dirección]`. El `id` es el identificador
estable de Overture (en la app queda como `ovt-<id>`).

Filtros: confianza 0,5 o más, sin marca (cadenas), sin cerrados, y solo rubros que se pueden visitar
(se excluyen colegios, iglesias, parques, bancos, hospitales, oficinas, industrias, etc.).

Licencias de los datos de origen: CDLA-Permissive-2.0 (Meta, Microsoft y otros), Apache-2.0 (Foursquare)
y CC0-1.0 (AllThePlaces). Todas permiten guardar y redistribuir los datos citando la fuente.
Texto de la licencia CDLA-Permissive-2.0: https://cdla.dev/permissive-2-0/

Para regenerarlos: `herramientas/overture/` (1-bajar.sql, 2-negocios.sql, 3-exportar.ps1).
