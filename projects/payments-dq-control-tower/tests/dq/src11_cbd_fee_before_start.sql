{{ config(severity='warn', meta={'check_id': 'SRC-11', 'layer': 'source', 'dimension': 'Validity', 'priority': 'High', 'threshold_pct': 0, 'owner': 'Vendor feed', 'title': "Congestion-pricing (CBD) fee charged before it started on 5 Jan 2025"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where pickup_at < '{{ var("cbd_fee_start") }}' and cbd_congestion_fee <> 0
