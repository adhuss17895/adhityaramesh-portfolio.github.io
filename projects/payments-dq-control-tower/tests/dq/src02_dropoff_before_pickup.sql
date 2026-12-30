{{ config(severity='warn', meta={'check_id': 'SRC-02', 'layer': 'source', 'dimension': 'Validity', 'priority': 'High', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Drop-off recorded before pickup"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where dropoff_at < pickup_at
