-- marts/employee_analytics.sql
-- Gold: Métricas de RH por departamento

with employees as (
    select * from {{ ref('stg_employees') }}
)

select
    department as departamento,
    count(*) as total_funcionarios,
    round(avg(salary), 2) as salario_medio,
    min(salary) as menor_salario,
    max(salary) as maior_salario,
    round(avg(date_diff('month', hire_date, current_date)), 1) as tempo_medio_meses
from employees
group by department
order by total_funcionarios desc
