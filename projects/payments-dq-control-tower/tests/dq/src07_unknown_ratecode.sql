{{ config(severity='warn', meta={'check_id': 'SRC-07', 'layer': 'source', 'dimension': 'Validity', 'priority': 'Low', 'threshold_pct': 2, 'owner': 'Vendor feed', 'title': "Rate code 99 (null or unknown)"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where ratecode_id = 99
