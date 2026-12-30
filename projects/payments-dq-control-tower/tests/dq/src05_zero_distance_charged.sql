{{ config(severity='warn', meta={'check_id': 'SRC-05', 'layer': 'source', 'dimension': 'Validity', 'priority': 'Low', 'threshold_pct': 5, 'owner': 'Vendor feed', 'title': "Zero distance but a fare was charged"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where trip_distance = 0 and fare_amount > 0
