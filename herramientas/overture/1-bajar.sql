-- Baja de Overture Maps los límites de las comunas y todos los lugares de la Región Metropolitana.
-- Uso (desde esta carpeta, con duckdb.exe de https://github.com/duckdb/duckdb/releases):
--   duckdb overture.duckdb -c ".read 1-bajar.sql" -c ".read 2-negocios.sql"
--   powershell -File 3-exportar.ps1
-- Cambiar RELEASE por la versión más nueva (ver la lista en s3://overturemaps-us-west-2/release/).
INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial;
SET s3_region = 'us-west-2';
SET VARIABLE RELEASE = '2026-11-18.0';

CREATE OR REPLACE TABLE comunas AS
SELECT names.primary AS nombre, subtype, geometry
FROM read_parquet('s3://overturemaps-us-west-2/release/' || getvariable('RELEASE') || '/theme=divisions/type=division_area/*.parquet', hive_partitioning = 1)
WHERE country = 'CL' AND subtype = 'locality'
  AND bbox.xmin > -71.8 AND bbox.xmax < -69.7 AND bbox.ymin > -34.35 AND bbox.ymax < -32.85;

CREATE OR REPLACE TABLE lugares AS
SELECT id, names.primary AS nombre, taxonomy.primary AS cat, basic_category AS basica, array_to_string(taxonomy.hierarchy, '>') AS jerarquia,
  confidence, addresses[1].freeform AS dir, (bbox.xmin + bbox.xmax) / 2 AS lon, (bbox.ymin + bbox.ymax) / 2 AS lat,
  operating_status AS estado, brand.names.primary AS marca, len(socials) AS n_redes, sources[1].dataset AS fuente, sources[1].license AS licencia
FROM read_parquet('s3://overturemaps-us-west-2/release/' || getvariable('RELEASE') || '/theme=places/type=place/*.parquet', hive_partitioning = 1)
WHERE bbox.xmin > -71.8 AND bbox.xmax < -69.7 AND bbox.ymin > -34.35 AND bbox.ymax < -32.85;
