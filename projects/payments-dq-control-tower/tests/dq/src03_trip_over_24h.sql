{{ config(severity='warn', meta={'check_id': 'SRC-03', 'layer': 'source', 'dimension': 'Validity', 'priority': 'Medium', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Trip longer than 24 hours"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where date_diff('minute', pickup_at, dropoff_at) > 24 * 60
