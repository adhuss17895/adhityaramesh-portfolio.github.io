-- One row per record in the TLC yellow taxi file, with a stable trip_id (file order).
-- Nothing is fixed here: staging mirrors the vendor feed so every check sees the raw truth.
select
    row_number() over ()                       as trip_id,
    VendorID                                   as vendor_id,
    case VendorID when 1 then 'Creative Mobile Technologies'
                  when 2 then 'Curb Mobility'
                  when 6 then 'Myle Technologies'
                  when 7 then 'Helix'
                  else 'Unknown vendor' end    as vendor_name,
    tpep_pickup_datetime                       as pickup_at,
    tpep_dropoff_datetime                      as dropoff_at,
    passenger_count,
    trip_distance,
    RatecodeID                                 as ratecode_id,
    store_and_fwd_flag,
    PULocationID                               as pickup_zone_id,
    DOLocationID                               as dropoff_zone_id,
    payment_type,
    case payment_type when 0 then 'Flex fare' when 1 then 'Credit card' when 2 then 'Cash'
                      when 3 then 'No charge' when 4 then 'Dispute' when 5 then 'Unknown'
                      when 6 then 'Voided' end as payment_label,
    fare_amount,
    extra,
    mta_tax,
    tip_amount,
    tolls_amount,
    improvement_surcharge,
    congestion_surcharge,
    Airport_fee                                as airport_fee,
    cbd_congestion_fee,
    total_amount
from read_parquet('{{ var("raw_path") }}')
