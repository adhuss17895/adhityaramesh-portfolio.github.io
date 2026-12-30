{{ config(severity='error', meta={'check_id': 'CTR-03', 'layer': 'pipeline', 'dimension': 'Consistency', 'priority': 'Critical', 'threshold_pct': 0, 'owner': 'Data Engineering', 'title': "No reversal without an original reaches revenue"}) }}
select f.trip_id from {{ ref('fct_trip_revenue') }} f
join {{ ref('int_trip_checks') }} i using (trip_id)
where i.is_negative and not i.reversal_has_original
