{{ config(severity='warn', meta={'check_id': 'SRC-10', 'layer': 'source', 'dimension': 'Consistency', 'priority': 'Low', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Tip recorded on a cash trip (dictionary: cash tips are not captured)"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where payment_type = 2 and tip_amount > 0
