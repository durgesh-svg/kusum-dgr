-- Submission window and late reasons.
--
-- A day's DGR belongs in the 18:00-22:00 slot once that day's generation is in.
-- Before 18:00 was already blocked. From now on:
--   18:00-22:00 on the report's own day  -> normal
--   after 22:00, or any past date        -> allowed, but must carry a reason
--
-- Deliberately not a hard block: stranding an engineer at night with no way to
-- file is worse than a late report. The reason is stored here so a manager can
-- see, in the usual approval queue, which reports came in late and why.
--
-- Staged tightening: while dgr_settings.late_grace_until is a future date, the
-- late banner also counts down and warns that a late report will later need a
-- manager's approval rather than just a reason. Set it when rolling this out:
--   INSERT INTO dgr_settings (key, value)
--        VALUES ('late_grace_until', '"2026-12-24"'::jsonb)
--   ON CONFLICT (key) DO UPDATE SET value = excluded.value;
-- Clear it (or let the date pass) and the countdown simply stops showing.
--
-- RUN THIS BEFORE DEPLOYING the matching app version: submitReport() writes the
-- column on every report, so without it every submission fails.

ALTER TABLE dgr_submissions
  ADD COLUMN IF NOT EXISTS late_reason TEXT;

-- Who is filing late, and why:
--   SELECT report_date, site_name, submitted_by_name, late_reason,
--          created_at AT TIME ZONE 'Asia/Kolkata' AS filed_at
--     FROM dgr_submissions
--    WHERE late_reason IS NOT NULL
--      AND report_date >= current_date - 30
--    ORDER BY report_date DESC;
