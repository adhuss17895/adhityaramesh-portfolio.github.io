-- Transform v1 (as found on 3 Dec). Deviates from the mapping spec in three places:
--   1. divides every currency by 100 (spec: use the currency's minor-unit exponent; JPY has 0)
--   2. INNER JOIN to merchants silently drops payments without a known merchant (spec: keep, country UNKNOWN)
--   3. no de-duplication of replayed source rows (spec: one row per txn_id)
-- The settlement report is a snapshot taken at the daily close (D+1 06:00) and never restated.
CREATE TABLE tgt_payments AS
SELECT t.txn_id                                   AS payment_id,
       t.merchant_id,
       m.country                                  AS merchant_country,
       substr(t.created_at, 1, 10)                AS payment_date,
       t.currency,
       t.amount_minor / 100.0                     AS amount_local,
       ROUND(t.amount_minor / 100.0 * c.rate_to_usd, 2) AS amount_usd,
       s.target_status                            AS status,
       t.loaded_at
FROM src_transactions t
JOIN src_merchants m      ON m.merchant_id = t.merchant_id
JOIN ref_status_codes r   ON r.code = t.status AND r.in_scope = 1
LEFT JOIN map_status s    ON s.source_status = t.status
LEFT JOIN ref_currencies c ON c.currency = t.currency;

CREATE TABLE qtn_payments (payment_id TEXT, reason TEXT);

CREATE TABLE rpt_settlement_lines AS
SELECT payment_id, payment_date, currency, amount_usd
FROM tgt_payments
WHERE status = 'SETTLED'
  AND datetime(loaded_at) <= datetime(payment_date, '+1 day', '+6 hours');
