{{ config(severity='warn', meta={'check_id': 'SRC-09', 'layer': 'source', 'dimension': 'Completeness', 'priority': 'Medium', 'threshold_pct': 20, 'owner': 'Vendor feed', 'title': "Flex-fare trips arrive without itemised surcharges"}) }}
select trip_id, vendor_id, vendor_name, total_amount
from {{ ref('int_trip_checks') }}
where is_flex and (congestion_surcharge is null or airport_fee is null or passenger_count is null or ratecode_id is null)
