{{ config(severity='warn', meta={'check_id': 'SRC-13', 'layer': 'source', 'dimension': 'Consistency', 'priority': 'Critical', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Negative charge with no original trip to reverse"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where is_negative and not reversal_has_original
