{{ config(severity='warn', meta={'check_id': 'SRC-14', 'layer': 'source', 'dimension': 'Accuracy', 'priority': 'High', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Line items do not add up to the total, even after the vendor rule"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where not is_flex and abs(gap_vendor_aware) > 0.01
