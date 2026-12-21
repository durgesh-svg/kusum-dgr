-- CCTV camera status, reported daily on the DGR's transformer/equipment screen.
--
-- Same shape as the grass rows on screen 6: the engineer enters the total and
-- how many are working, and the shortfall is the remainder rather than a third
-- thing to type. site_config has no camera count, so the total is entered with
-- the report; if a per-site count is ever added there, this becomes one input.
--
-- Both are required, and 0 working is a valid answer — an empty box is not.
-- When any camera is down the screen points the engineer at raising a ticket.
--
-- RUN THIS BEFORE DEPLOYING the matching app version: submitReport() writes all
-- three columns on every report, so without them every submission fails.

ALTER TABLE dgr_submissions
  ADD COLUMN IF NOT EXISTS cameras_total       INTEGER,
  ADD COLUMN IF NOT EXISTS cameras_working     INTEGER,
  ADD COLUMN IF NOT EXISTS cameras_not_working INTEGER;

-- Sites currently running with cameras down, most recent report first:
--   SELECT DISTINCT ON (site_name)
--          site_name, report_date, cameras_working, cameras_total,
--          cameras_not_working
--     FROM dgr_submissions
--    WHERE cameras_total IS NOT NULL
--    ORDER BY site_name, report_date DESC;
