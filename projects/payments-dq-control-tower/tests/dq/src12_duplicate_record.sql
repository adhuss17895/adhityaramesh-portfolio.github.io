{{ config(severity='warn', meta={'check_id': 'SRC-12', 'layer': 'source', 'dimension': 'Uniqueness', 'priority': 'High', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Same trip sent twice"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where copy_no > 1
