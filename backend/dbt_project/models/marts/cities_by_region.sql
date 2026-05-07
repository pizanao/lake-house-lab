-- marts/cities_by_region.sql
-- Gold: Resumo de municípios por região do Brasil

with states as (
    select * from {{ ref('int_cities_enriched') }}
)

select
    region_name as regiao,
    count(*) as total_estados,
    sum(city_count) as total_municipios,
    round(avg(city_count), 1) as media_municipios_por_estado
from states
group by region_name
order by total_municipios desc
