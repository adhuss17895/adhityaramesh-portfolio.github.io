{{ config(severity='warn', meta={'check_id': 'SRC-06', 'layer': 'source', 'dimension': 'Validity', 'priority': 'Low', 'threshold_pct': 1, 'owner': 'Vendor feed', 'title': "Passenger count of zero"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where passenger_count = 0
