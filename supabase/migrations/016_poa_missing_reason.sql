-- POA is what PR is worked out from. Left blank it used to pass silently and the
-- report stored PR 0, which reads the same as a genuinely terrible day: in the
-- first half of December, 105 of 300 reports (35%) had no POA at all.
--
-- Blank is still allowed, because the pyranometer does fail. It now has to carry
-- a reason, entered on screen 3 and validated before the report can be submitted.
--
-- RUN THIS BEFORE DEPLOYING the matching app version. submitReport() writes this
-- column on every report, so without it every submission fails.

ALTER TABLE dgr_submissions
  ADD COLUMN IF NOT EXISTS poa_missing_reason TEXT;

-- How often POA is missing, and why, once the app has been collecting reasons:
--   SELECT report_date, site_name, submitted_by_name, poa_missing_reason
--     FROM dgr_submissions
--    WHERE (poa_kwh_m2 IS NULL OR poa_kwh_m2 <= 0)
--      AND report_date >= current_date - 30
--    ORDER BY report_date DESC;
