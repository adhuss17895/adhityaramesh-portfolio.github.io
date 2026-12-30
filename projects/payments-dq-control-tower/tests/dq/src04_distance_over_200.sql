{{ config(severity='warn', meta={'check_id': 'SRC-04', 'layer': 'source', 'dimension': 'Validity', 'priority': 'Medium', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Trip distance over 200 miles"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where trip_distance > 200
