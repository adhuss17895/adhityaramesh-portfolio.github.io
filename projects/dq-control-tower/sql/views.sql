-- Spec-level views shared by every scenario. They encode the mapping spec, not the transform code.
CREATE VIEW v_src_dedup AS
SELECT * FROM (
  SELECT t.*, ROW_NUMBER() OVER (PARTITION BY txn_id ORDER BY loaded_at) AS rn
  FROM src_transactions t
) WHERE rn = 1;

-- In-scope source payments: the population the settlement feed must account for.
CREATE VIEW v_src_in_scope AS
SELECT d.* FROM v_src_dedup d
JOIN ref_status_codes r ON r.code = d.status AND r.in_scope = 1;

-- Expected USD amount per the spec: minor units / 10^exponent * rate, rounded to cents.
CREATE VIEW v_expected AS
SELECT s.txn_id,
       ROUND(s.amount_minor / (CASE c.minor_exponent WHEN 0 THEN 1.0 WHEN 3 THEN 1000.0 ELSE 100.0 END)
             * c.rate_to_usd, 2) AS expected_usd
FROM v_src_in_scope s
JOIN ref_currencies c ON c.currency = s.currency;
