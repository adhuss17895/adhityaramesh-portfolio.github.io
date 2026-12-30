-- Revenue-eligible trips. total_amount is the authoritative charge (TLC: "the total amount charged
-- to passengers"); line items are kept for analysis but never re-summed into revenue.
select
    trip_id, vendor_id, vendor_name, pickup_at, cast(pickup_at as date) as service_date,
    payment_type, payment_label, is_flex, is_negative,
    fare_amount, tip_amount, tolls_amount, total_amount,
    gap_vendor_aware
from {{ ref('int_trip_checks') }}
where trip_id not in (select trip_id from {{ ref('qtn_trips') }})
