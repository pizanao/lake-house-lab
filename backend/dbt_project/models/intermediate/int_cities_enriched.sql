-- intermediate/int_cities_enriched.sql
-- Cidades com contagem por estado e região

with cities as (
    select * from {{ ref('stg_cities') }}
),

aggregated as (
    select
        state_id,
        state_code,
        state_name,
        region_name,
        count(*) as city_count
    from cities
    group by state_id, state_code, state_name, region_name
)

select * from aggregated
