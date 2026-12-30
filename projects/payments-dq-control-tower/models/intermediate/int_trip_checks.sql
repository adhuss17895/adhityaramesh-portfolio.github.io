-- Per-trip derived fields that the checks and marts share.
with t as (select * from {{ ref('stg_trips') }}),

items as (
    select *,
        -- Naive reading of the dictionary: total = sum of every line item.
        fare_amount + extra + mta_tax + tip_amount + tolls_amount + improvement_surcharge
          + coalesce(congestion_surcharge, 0) + coalesce(airport_fee, 0) + coalesce(cbd_congestion_fee, 0)
          as items_naive,
        -- Vendor-aware reading: Creative Mobile (vendor 1) already rolls the congestion and CBD
        -- charges into "extra" and repeats them in their own columns, so they are not added again.
        fare_amount + extra + mta_tax + tip_amount + tolls_amount + improvement_surcharge
          + coalesce(airport_fee, 0)
          + case when vendor_id = 1 then 0 else coalesce(congestion_surcharge, 0) + coalesce(cbd_congestion_fee, 0) end
          as items_vendor_aware
    from t
),

pos as (select * from t where total_amount > 0),

reversal_match as (
    -- A negative record is a genuine reversal when the same vendor sent a positive twin:
    -- same pickup, dropoff, zones and the exact opposite total.
    select n.trip_id, count(p.trip_id) > 0 as has_original
    from t n
    left join pos p
      on  p.vendor_id = n.vendor_id
      and p.pickup_at = n.pickup_at and p.dropoff_at = n.dropoff_at
      and p.pickup_zone_id = n.pickup_zone_id and p.dropoff_zone_id = n.dropoff_zone_id
      and abs(p.total_amount + n.total_amount) < 0.01
    where n.total_amount < 0
    group by n.trip_id
),

dupes as (
    select trip_id,
           row_number() over (partition by vendor_id, pickup_at, dropoff_at, pickup_zone_id,
                                           dropoff_zone_id, total_amount, trip_distance
                              order by trip_id) as copy_no
    from t
)

select
    i.*,
    round(i.total_amount - i.items_naive, 2)        as gap_naive,
    round(i.total_amount - i.items_vendor_aware, 2) as gap_vendor_aware,
    i.payment_type = 0                              as is_flex,
    i.total_amount < 0                              as is_negative,
    coalesce(r.has_original, false)                 as reversal_has_original,
    d.copy_no
from items i
left join reversal_match r using (trip_id)
left join dupes d using (trip_id)
