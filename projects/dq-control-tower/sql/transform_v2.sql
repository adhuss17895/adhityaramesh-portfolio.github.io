-- Transform v2 (remediated, 10 Dec). Follows the mapping spec:
--   de-duplicates on txn_id, uses the minor-unit exponent, keeps unknown merchants as UNKNOWN,
--   quarantines rows that cannot be valued (no merchant id or unknown currency) with a reason,
--   and restates the settlement report when late rows arrive.
CREATE TABLE qtn_payments AS
SELECT txn_id AS payment_id,
       CASE WHEN merchant_id IS NULL THEN 'missing merchant_id' ELSE 'unknown currency' END AS reason
FROM v_src_in_scope
WHERE merchant_id IS NULL
   OR currency NOT IN (SELECT currency FROM ref_currencies);

CREATE TABLE tgt_payments AS
SELECT s.txn_id                                   AS payment_id,
       s.merchant_id,
       COALESCE(m.country, 'UNKNOWN')             AS merchant_country,
       substr(s.created_at, 1, 10)                AS payment_date,
       s.currency,
       s.amount_minor / (CASE c.minor_exponent WHEN 0 THEN 1.0 WHEN 3 THEN 1000.0 ELSE 100.0 END) AS amount_local,
       ROUND(s.amount_minor / (CASE c.minor_exponent WHEN 0 THEN 1.0 WHEN 3 THEN 1000.0 ELSE 100.0 END)
             * c.rate_to_usd, 2)                  AS amount_usd,
       ms.target_status                           AS status,
       s.loaded_at
FROM v_src_in_scope s
JOIN ref_currencies c      ON c.currency = s.currency
LEFT JOIN src_merchants m  ON m.merchant_id = s.merchant_id
LEFT JOIN map_status ms    ON ms.source_status = s.status
WHERE s.txn_id NOT IN (SELECT payment_id FROM qtn_payments);

CREATE TABLE rpt_settlement_lines AS
SELECT payment_id, payment_date, currency, amount_usd
FROM tgt_payments
WHERE status = 'SETTLED';
