{{ config(severity='warn', meta={'check_id': 'MAP-01', 'layer': 'mapping', 'dimension': 'Consistency', 'priority': 'High', 'threshold_pct': 0, 'owner': 'Data BA (field definitions)', 'title': "One vendor counts congestion and CBD fees inside 'extra' and again in their own columns"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where vendor_id = 1 and not is_flex and abs(gap_naive) > 0.01 and abs(gap_vendor_aware) <= 0.01
