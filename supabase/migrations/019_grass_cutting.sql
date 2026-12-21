-- Grass cutting status, reported daily on the DGR's cleaning screen.
--
-- Grass grows between the module rows and shades the bottom of the panels, so
-- how much of the site has been cut is worth tracking alongside module cleaning.
--
-- Counted in ROWS. site_config has no row count — total_modules exists (and is
-- missing for 20 of 48 sites), rows do not — so all three figures are entered:
-- total, cleaned and uncleaned. Cleaned and uncleaned are not derived from each
-- other on purpose; when the two do not add up to the total the screen says so,
-- which catches a miscount that a derived field would have hidden.
--
-- RUN THIS BEFORE DEPLOYING the matching app version: submitReport() writes both
-- columns on every report, so without them every submission fails.

ALTER TABLE dgr_submissions
  ADD COLUMN IF NOT EXISTS grass_rows_cleaned   INTEGER,
  ADD COLUMN IF NOT EXISTS grass_rows_uncleaned INTEGER,
  ADD COLUMN IF NOT EXISTS grass_rows_total     INTEGER;

-- Grass cutting progress by site over the last month:
--   SELECT site_name, report_date,
--          grass_rows_cleaned, grass_rows_uncleaned, grass_rows_total,
--          round(100.0 * grass_rows_cleaned
--                / NULLIF(coalesce(grass_rows_total,
--                         grass_rows_cleaned + grass_rows_uncleaned), 0)) AS pct_done
--     FROM dgr_submissions
--    WHERE grass_rows_cleaned IS NOT NULL
--      AND report_date >= current_date - 30
--    ORDER BY site_name, report_date DESC;
