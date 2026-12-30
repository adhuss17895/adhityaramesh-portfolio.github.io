-- What a report would show if it rebuilt revenue by adding up line items on every raw record,
-- with no quarantine. Kept only to size the impact of the definition and quality issues.
select cast(pickup_at as date) as service_date, count(*) as trips, round(sum(items_naive), 2) as revenue
from {{ ref('int_trip_checks') }}
group by 1
