-- staging/stg_cities.sql
-- Limpa e padroniza municípios do IBGE

with source as (
    select * from read_parquet('/app/data/bronze/ibge-cities/*.parquet')
),

cleaned as (
    select
        id::integer as city_id,
        nome as city_name,
        microrregiao.mesorregiao.UF.id::integer as state_id,
        microrregiao.mesorregiao.UF.sigla as state_code,
        microrregiao.mesorregiao.UF.nome as state_name,
        microrregiao.mesorregiao.UF.regiao.nome as region_name
    from source
    where microrregiao.mesorregiao.UF.sigla is not null
    qualify row_number() over (partition by id order by id) = 1
)

select * from cleaned
