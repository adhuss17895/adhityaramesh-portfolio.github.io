{{ config(severity='warn', meta={'check_id': 'SRC-01', 'layer': 'source', 'dimension': 'Validity', 'priority': 'High', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Pickup time outside the reporting month"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where pickup_at < '{{ var("period_start") }}' or pickup_at >= '{{ var("period_end") }}'
