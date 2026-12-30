-- Records held back from revenue reporting, one reason each (first rule that matches wins).
select trip_id, vendor_id, vendor_name, pickup_at, total_amount, reason
from (
    select *,
        case
            when copy_no > 1                                                   then 'duplicate record'
            when pickup_at < '{{ var("period_start") }}' or pickup_at >= '{{ var("period_end") }}'
                                                                               then 'pickup outside reporting period'
            when dropoff_at < pickup_at                                        then 'dropoff before pickup'
            when date_diff('minute', pickup_at, dropoff_at) > 24 * 60          then 'trip longer than 24 hours'
            when is_negative and not reversal_has_original                     then 'reversal with no original charge'
            when payment_type = 5                                              then 'unknown payment type'
        end as reason
    from {{ ref('int_trip_checks') }}
)
where reason is not null
