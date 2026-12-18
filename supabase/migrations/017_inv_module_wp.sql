-- Per-inverter module wattage, entered by the engineer on screen 2.
--
-- DC per inverter used to be `strings x 15.4 kW`, with 15.4 written straight into
-- five different files. That number is really 28 modules x 550 Wp, and 550 Wp is
-- not what every site runs: derived from site_config (dc_capacity_kw, total_modules
-- and strings_per_inv), the modules across the 27 sites that have all three range
-- from 534 to 740 Wp. Sites on anything other than 550 Wp had a wrong DC, and so a
-- wrong DC CUF% and loss.
--
-- DC per inverter is now `strings x 28 x module_Wp / 1000`. Reports with no value
-- stored fall back to 550 Wp, which reproduces the old 15.4 exactly, so nothing
-- already filed changes.
--
-- KNOWN GAP: 28 modules per string is still fixed in code. It is not 28 everywhere
-- — Bidasar works out to ~22 and Ratnania Cohra to ~21 — so those two sites still
-- compute a wrong DC. Entering modules-per-string as well would close it.
--
-- RUN THIS BEFORE DEPLOYING the matching app version: submitReport() writes the
-- column on every report, so without it every submission fails.

ALTER TABLE dgr_submissions
  ADD COLUMN IF NOT EXISTS inv_module_wp jsonb DEFAULT '[]'::jsonb;

-- Which sites are actually on something other than 550 Wp (derived, not stored —
-- only as good as the site_config figures behind it; Khakholi's come out at an
-- impossible 1909 Wp, so its total_modules needs fixing):
--   SELECT site_name,
--          round((dc_capacity_kw * 1000.0) / NULLIF(total_modules, 0))        AS module_wp,
--          round(total_modules / NULLIF((SELECT sum(x::numeric)
--                FROM jsonb_array_elements_text(strings_per_inv) AS x), 0), 1) AS modules_per_string
--     FROM site_config
--    WHERE total_modules IS NOT NULL AND dc_capacity_kw IS NOT NULL
--    ORDER BY module_wp;
