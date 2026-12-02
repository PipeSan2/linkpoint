-- Overture Maps (release 2026-11-18.0) -> negocios visitables por comuna, con la familia de la app LinkPoint.
LOAD spatial;

CREATE OR REPLACE TABLE neg AS
WITH base AS (
  SELECT *, split_part(jerarquia, '>', 1) AS raiz FROM lugares
  WHERE confidence >= 0.5 AND nombre IS NOT NULL AND length(trim(nombre)) >= 2
    AND coalesce(estado, '') NOT IN ('permanently_closed', 'temporarily_closed')
    AND marca IS NULL -- con marca = cadena: no decide en el local
    AND NOT regexp_matches(lower(nombre), 'starbucks|juan valdez|dunkin|mcdonald|burger king|kfc|subway|domino|papa john|pizza hut|telepizza|little caesar|wendy|doggis|tarragona|castaño|cruz verde|salcobrand|ahumada|oxxo|ok market|spacio 1|pronto copec|unimarc|lider|jumbo|santa isabel|tottus|copec|shell|petrobras|banco|santander|bci|scotiabank|itau|falabella|ripley|paris|easy|sodimac|walmart|mall ')
),
fam AS (
  SELECT *, CASE
    -- no visitar: lo que no es un comercio que decida en el local
    WHEN raiz IN ('cultural_and_historic','community_and_government','travel_and_transportation','lodging','geographic_entities','arts_and_entertainment','') THEN 'novisitar'
    WHEN raiz = 'education' AND cat IN ('language_school','driving_school','art_school','music_school','specialty_school','tutoring_center','dance_school','cooking_school') THEN 'servicios'
    WHEN raiz = 'education' THEN 'novisitar'
    WHEN cat IN ('hospital','emergency_department','medical_service_organization','outpatient_care_facility','health_care','retirement_home','day_care_preschool','funeral_service',
                 'bank','bank_or_credit_union','financial_service','money_transfer_service','insurance_agency','post_office','corporate_or_business_office','home_developer','real_estate_service',
                 'real_estate_agent','manufacturer','commercial_industrial','industrial_equipment_manufacturer','industrial_company','chemical_plant','b2b_mining','farm','agriculture',
                 'agricultural_service','freight_and_cargo_service','storage_facility','telecommunications_company','shopping_mall','department_store','superstore','warehouse_club_store',
                 'park','national_park','hiking_trail','soccer_field','tennis_court','swimming_pool','sport_league','winery','pharmaceutical_products_wholesaler','food_beverage_distributor',
                 'bottled_water_company','metal_fabricator','machine_shop','auto_company','information_technology_company','engineering_service','building_or_construction_service','contractor') THEN 'novisitar'
    -- comida
    WHEN cat IN ('coffee_shop','cafe','bakery','ice_cream_shop','cupcake_shop','dessert_shop','candy_store','chocolatier','tea_room','juice_bar','donut_shop','patisserie','pastry_shop') THEN 'cafe'
    WHEN cat IN ('fast_food_restaurant','pizza_restaurant','sandwich_shop','burger_restaurant','chicken_restaurant','food_truck_stand','hot_dog_restaurant','empanada_restaurant','food_delivery_service') THEN 'rapida'
    WHEN raiz = 'food_and_drink' THEN 'comida'
    -- belleza, mascotas, salud
    WHEN cat IN ('beauty_salon','barber','spa','hair_salon','tattoo_and_piercing','nail_salon','laser_hair_removal','personal_or_beauty_service','beauty_supply_store','hair_supply_store','cosmetics_and_fragrance_store','massage','eyelash_service','waxing') THEN 'belleza'
    WHEN cat IN ('veterinarian','animal_or_pet_service','pet_groomer','pet_store','pet_sitting','dog_trainer') THEN 'mascotas'
    WHEN raiz = 'health_care' THEN 'salud'
    WHEN cat IN ('eyewear_store') THEN 'salud'
    -- autos y bicis
    WHEN cat IN ('auto_parts_store','auto_dealer','used_auto_dealer','motorcycle_dealer','bike_store','bike_repair_maintenance','automotive_repair','car_wash','tire_shop','auto_body_shop','auto_detailing') OR raiz = 'automotive' THEN 'autos'
    -- servicios y clases
    WHEN raiz IN ('lifestyle_services','services_and_business','sports_and_recreation') THEN 'servicios'
    WHEN cat = 'pharmacy' THEN 'tiendas'
    WHEN raiz = 'shopping' THEN 'tiendas'
    ELSE 'novisitar' END AS fam
  FROM base
),
-- un mismo negocio repetido (mismo nombre a pocos metros) queda una vez
dedup AS (
  SELECT * FROM fam QUALIFY row_number() OVER (PARTITION BY lower(trim(nombre)), round(lat, 3), round(lon, 3) ORDER BY confidence DESC) = 1
)
SELECT c.nombre AS comuna, d.id, trim(d.nombre) AS nombre, round(d.lat, 6) AS lat, round(d.lon, 6) AS lon, coalesce(d.cat, d.basica, 'otro') AS tipo, d.fam, coalesce(d.dir, '') AS dir, round(d.confidence, 2) AS conf
FROM dedup d JOIN comunas c ON d.lon BETWEEN ST_XMin(c.geometry) AND ST_XMax(c.geometry) AND d.lat BETWEEN ST_YMin(c.geometry) AND ST_YMax(c.geometry)
 AND ST_Contains(c.geometry, ST_Point(d.lon, d.lat))
WHERE d.fam <> 'novisitar';
