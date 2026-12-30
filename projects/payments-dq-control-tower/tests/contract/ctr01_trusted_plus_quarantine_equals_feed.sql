{{ config(severity='error', meta={'check_id': 'CTR-01', 'layer': 'pipeline', 'dimension': 'Completeness', 'priority': 'Critical', 'threshold_pct': 0, 'owner': 'Data Engineering', 'title': "Every feed record is in revenue or quarantine, exactly once, and the dollars match"}) }}
-- Returns a row only if the feed does not reconcile to trusted revenue plus quarantine.
with feed as (select count(*) n, round(sum(total_amount), 2) amt from {{ ref('stg_trips') }}),
     kept as (select count(*) n, round(sum(total_amount), 2) amt from {{ ref('fct_trip_revenue') }}),
     held as (select count(*) n, round(sum(total_amount), 2) amt from {{ ref('qtn_trips') }}),
     overlap as (select count(*) n from {{ ref('fct_trip_revenue') }} f join {{ ref('qtn_trips') }} q using (trip_id))
select feed.n as feed_rows, kept.n + held.n as accounted_rows, feed.amt as feed_amount,
       round(kept.amt + held.amt, 2) as accounted_amount, overlap.n as in_both
from feed, kept, held, overlap
where feed.n <> kept.n + held.n or abs(feed.amt - (kept.amt + held.amt)) > 0.01 or overlap.n > 0
