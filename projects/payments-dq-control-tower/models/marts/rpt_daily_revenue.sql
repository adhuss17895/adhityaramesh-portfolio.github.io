-- Trusted daily revenue: from the authoritative total, after quarantine.
select service_date, count(*) as trips, round(sum(total_amount), 2) as revenue
from {{ ref('fct_trip_revenue') }}
group by service_date
