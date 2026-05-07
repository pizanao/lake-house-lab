-- staging/stg_employees.sql
-- Limpa e padroniza dados de funcionários

with source as (
    select * from read_parquet('/app/data/bronze/sample-employees/*.parquet')
),

cleaned as (
    select
        nome as employee_name,
        cargo as role,
        departamento as department,
        salario::decimal(10,2) as salary,
        cidade as city,
        estado as state,
        data_admissao::date as hire_date
    from source
    where nome is not null
)

select * from cleaned
