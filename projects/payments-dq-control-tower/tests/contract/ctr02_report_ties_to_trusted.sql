{{ config(severity='error', meta={'check_id': 'CTR-02', 'layer': 'downstream', 'dimension': 'Consistency', 'priority': 'Critical', 'threshold_pct': 0, 'owner': 'Finance Reporting', 'title': "Daily revenue report ties to trusted trips, day by day"}) }}
select r.service_date, r.revenue, f.revenue as trusted
from {{ ref('rpt_daily_revenue') }} r
full join (select service_date, round(sum(total_amount), 2) revenue from {{ ref('fct_trip_revenue') }} group by 1) f
  using (service_date)
where r.revenue is null or f.revenue is null or abs(r.revenue - f.revenue) > 0.01
