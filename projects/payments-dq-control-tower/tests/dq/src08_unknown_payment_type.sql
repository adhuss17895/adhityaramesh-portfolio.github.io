{{ config(severity='warn', meta={'check_id': 'SRC-08', 'layer': 'source', 'dimension': 'Validity', 'priority': 'Medium', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Payment type 5 (unknown)"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where payment_type = 5
