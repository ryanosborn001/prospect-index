# pad_bpm.R: the BPM shown on the site, steadied for players with few minutes. Sourced by R/build.R and R/score_model.R; the Score does not use it.
#   padded = (BPM x minutes + expected BPM x 250) / (minutes + 250)
# Expected BPM: what players on teams that good (schedule-adjusted net rating) who play that many minutes a game average,
# a minutes-weighted fit on every Division I player with 20+ minutes, 2015-16 to 2025-26. Offence and defence are padded the same way, so they still add up.
# Tested 25 Dec 2026. Next college season, 2,806 players: match 0.60, against 0.50 with no padding and 0.56 with net rating alone.
# December 2025 numbers against the rest of 2025-26, 2,818 players: 0.69 against 0.62; under 200 minutes 0.56 against 0.46.
PAD_MIN <- 250
PAD_FIT <- local({
  H <- rbindlist(lapply(2016:2026, function(y) fread(sprintf("data/features_%d.csv", y), select = c("min", "mpg", "team_rtg", "obpm", "dbpm"))))[min >= 20 & is.finite(obpm) & is.finite(dbpm) & is.finite(team_rtg) & is.finite(mpg)]
  lapply(c(obpm = "obpm", dbpm = "dbpm"), function(k) coef(lm(reformulate(c("team_rtg", "mpg"), k), H, weights = min)))
})
# adds obpm_p, dbpm_p, bpm_p and bpm_aa_p (same age step as bpm_aa) to a table with min, mpg, team_rtg, obpm, dbpm, bpm, bpm_aa
pad_bpm <- function(D) {
  for (k in c("obpm", "dbpm")) { b <- PAD_FIT[[k]]; e <- b[[1]] + b[["team_rtg"]] * D$team_rtg + b[["mpg"]] * D$mpg; set(D, j = paste0(k, "_p"), value = (D[[k]] * D$min + e * PAD_MIN) / (D$min + PAD_MIN)) }
  D[, bpm_p := obpm_p + dbpm_p][, bpm_aa_p := bpm_p + bpm_aa - bpm]; invisible(D)
}
