# build.R: the private 2027 prospect board's data (site/data.js and data/prospects_out.csv).  Rscript R/build.R
#
# College ratings: BPM (Box Plus/Minus, BPM 2.0 form, team-adjusted to each team's schedule-adjusted margin) and
# its age-adjusted version: the BPM aging curve (DSMok1, developer of BPM) from each prospect's draft-night age to
# 22. Stats come from data/features_2027.csv (py/features.py), the same inputs the Projected RAPM model uses.

setwd(normalizePath(file.path(dirname(sub("--file=", "", grep("--file=", commandArgs(FALSE), value = TRUE)[1])), "..")))
suppressPackageStartupMessages({ library(data.table); library(jsonlite) }); source("R/pad_bpm.R")
TARGET_AGE <- 22; SMALL <- 200   # small sample: under 200 minutes (about 300 possessions)
log_msg <- function(...) cat(format(Sys.time(), "[%H:%M:%S] "), sprintf(...), "\n", sep = "")

# Age adjustment: the BPM aging curve (DSMok1, APBRmetrics 2020): expected yearly change in BPM (points per 100)
# from age a to a+1. Each prospect is moved along it from his draft-night age to TARGET_AGE: a 19-year-old adds
# 1.69 + 1.35 + 1.06, a 23-year-old has the 22-23 step taken off. Part-years count proportionally; under 18 uses the 18-19 step.
BPM_DELTA <- c(`18` = 2.07, `19` = 1.69, `20` = 1.35, `21` = 1.06, `22` = 0.80, `23` = 0.57, `24` = 0.38, `25` = 0.22, `26` = 0.08, `27` = -0.04)
growth_to_target <- function(a) {
  if (is.na(a)) return(NA_real_)
  step <- function(t) BPM_DELTA[[as.character(min(27, max(18, floor(t))))]]
  lo <- min(a, TARGET_AGE); hi <- max(a, TARGET_AGE); g <- 0; t <- lo
  while (t < hi - 1e-9) { nxt <- min(hi, floor(t) + 1); g <- g + (nxt - t) * step(t); t <- nxt }
  if (a <= TARGET_AGE) g else -g
}

ros <- fromJSON("data/rosters.json", simplifyVector = FALSE)
RO <- rbindlist(lapply(names(ros), function(t) rbindlist(lapply(ros[[t]], function(a)
  data.table(id = a$id, tm = t, rname = a$name, ht = if (is.null(a$ht)) NA_real_ else a$ht, htd = if (is.null(a$htd)) NA_character_ else a$htd,
             cls = if (is.null(a$cls)) NA_integer_ else as.integer(a$cls), rpos = if (is.null(a$pos)) NA_character_ else a$pos)))))
RO <- unique(RO, by = "id")

# ---- prospects
PR <- fread("prospects.csv", colClasses = list(character = c("height")))
# ESPN's ages are as of its board date; move them to draft night (2027 draft: Thursday 24 June 2027, not yet confirmed)
BOARD_DATE <- as.IDate("2026-12-17"); DRAFT_DATE <- as.IDate("2027-06-24")
PR[, age := round(age + as.numeric(DRAFT_DATE - BOARD_DATE) / 365.25, 1)]
teams <- fromJSON("data/teams.json")
`%||%` <- function(a, b) if (is.null(a)) b else a
TM <- data.table(tm = names(teams), tname = sapply(teams, function(x) x$name), tloc = sapply(teams, function(x) x$loc %||% NA_character_),
                 tshort = sapply(teams, function(x) x$short %||% NA_character_))
norm <- function(x) { x <- tolower(iconv(x, to = "ASCII//TRANSLIT")); x <- gsub("[^a-z ]", "", x); x <- gsub("\\b(jr|sr|ii|iii|iv)\\b", "", x); gsub("\\s+", " ", trimws(x)) }
PG <- fread("data/pgames_2027.csv", colClasses = list(character = c("game", "id", "tm", "opp")))
PG[, date := as.IDate(date)]
who <- unique(PG[order(date)], by = "id", fromLast = TRUE)[, .(id, pname = name, ptm = tm)]
who[, key := norm(pname)]
school_tm <- function(s) {
  ns <- norm(s)
  hit <- TM[norm(tshort) == ns | norm(tloc) == ns | norm(tname) == ns | startsWith(norm(tname), paste0(ns, " "))]
  if (nrow(hit) > 1) hit <- hit[norm(tshort) == ns | norm(tloc) == ns]
  if (nrow(hit) >= 1) hit$tm[1] else NA_character_
}
PR[, tm := ifelse(college == 1, sapply(school, school_tm), NA_character_)]
PR[, key := norm(name)]
PR[, id := mapply(function(k, t, c) {
  if (c != 1) return(NA_character_)
  h <- who[key == k]; if (nrow(h) > 1 && !is.na(t)) h <- h[ptm == t]
  if (nrow(h) == 0 && !is.na(t)) {               # fall back: same team, surname + first initial
    ln <- tail(strsplit(k, " ")[[1]], 1); h <- who[ptm == t & grepl(paste0("\\b", ln, "\\b"), key)]
  }
  if (nrow(h) >= 1) h$id[1] else NA_character_
}, key, tm, college)]
# not yet played (injured etc.): take his id from the roster so height and class still show
RN <- unique(rbindlist(lapply(names(ros), function(t) rbindlist(lapply(ros[[t]], function(a) data.table(rid = a$id, rtm = t, rkey = norm(a$name)))))), by = "rid")
PR[college == 1 & is.na(id), id := mapply(function(k, t) { h <- RN[rkey == k & (is.na(t) | rtm == t)]; if (nrow(h)) h$rid[1] else NA_character_ }, key, tm)]
miss <- PR[college == 1 & !(id %in% PG$id)]
if (nrow(miss)) log_msg("No games yet this season: %s", paste(miss$name, collapse = ", "))

# role label: rule-based from listed position, size and how he plays
inches <- function(h) { m <- regmatches(h, regexec("(\\d+)-(\\d+)", h))[[1]]; if (length(m) == 3) 12 * as.numeric(m[2]) + as.numeric(m[3]) else NA_real_ }
role_of <- function(pos, s) {
  big <- grepl("C", pos); fwd <- !big && grepl("PF", pos); guard <- grepl("PG", pos) || pos == "SG"
  if (is.null(s) || is.na(s$usg)) {
    return(switch(pos, PG = "Point guard", "PG/SG" = , "SG/PG" = "Combo guard", SG = "Shooting guard", SF = , "SG/SF" = "Wing",
                  "SF/PF" = , "PF/SF" = "Forward", PF = "Power forward", "PF/C" = "Big", C = "Center", pos))
  }
  rp <- if (!is.na(s$blk_pct) && s$blk_pct >= 7) " · rim protector" else ""
  if (big) {
    if (s$tpar >= 25) return(paste0("Stretch 5", rp))
    if (s$ast_pct >= 20) return(paste0("Playmaking big", rp))
    if (s$rim_rate >= 60) return(paste0("Rim runner", rp))
    if (s$blk_pct >= 7) return("Rim protector")
    return("Post big")
  }
  if (fwd) {
    if (s$ast_pct >= 18) return("Point forward")
    if (s$tpar >= 35) return(paste0("Stretch 4", rp))
    if (s$rim_rate >= 50) return(paste0("Interior forward", rp))
    return("Combo forward")
  }
  if (guard) {
    if (s$ast_pct >= 28 && s$usg >= 22) return("Lead guard")
    if (s$ast_pct >= 20) return("Combo guard")
    if (s$tpar >= 50 && s$usg < 22) return("Off-ball shooter")
    if (s$rim_rate >= 35 && s$usg >= 22) return("Slashing scorer")
    if (s$usg >= 24) return("Scoring guard")
    return("Combo guard")
  }
  if (s$ast_pct >= 24) return("Point wing")
  if (s$usg >= 25 && s$ast_pct >= 18) return("Wing creator")
  if (s$usg >= 25) return("Wing scorer")
  if (s$tpar >= 45 && s$usg < 22) return(if (s$stl_pct >= 2 || s$blk_pct >= 3) "3-and-D wing" else "Spot-up wing")
  if (s$rim_rate >= 40) return("Slashing wing")
  "Two-way wing"
}


FE <- fread("data/features_2027.csv", colClasses = list(character = c("id", "tm")))
THROUGH <- format(max(PG$date)); GAMES <- uniqueN(PG$game)
BX <- PG[id %in% PR$id, .(ppg = mean(pts), rpg = mean(oreb + dreb), apg = mean(ast)), by = id]
out <- merge(PR, FE[, !c("name", "tm", "season"), with = FALSE], by = "id", all.x = TRUE, sort = FALSE)
out <- merge(out, BX, by = "id", all.x = TRUE, sort = FALSE)
out <- merge(out, RO[, .(id, htd, ht, cls, rpos)], by = "id", all.x = TRUE, sort = FALSE)
setorder(out, rank)
out[, age_bonus := ifelse(is.na(bpm), NA_real_, sapply(age, growth_to_target))][, bpm_aa := bpm + age_bonus]; pad_bpm(out)   # *_p: padded for few minutes, what the site shows
out[, height_show := fifelse(!is.na(htd), gsub("\" ?", "", gsub("' ", "-", htd)), fifelse(height != "", height, NA_character_))]
out[, role := mapply(function(p, i) role_of(p, if (is.na(i) || is.na(out[id == i][1]$usg)) NULL else as.list(out[id == i][1])), pos, id)]
out[, cls_lbl := c("Freshman", "Sophomore", "Junior", "Senior", "Graduate")[pmin(cls, 5L)]]
out[, school_name := fifelse(!is.na(tm), TM$tshort[match(tm, TM$tm)], school)]
log_msg("Prospects: %d listed, %d college, %d with games this season, %d under %d minutes",
        nrow(out), sum(out$college), sum(!is.na(out$min)), sum(!is.na(out$min) & out$min < SMALL), SMALL)

# game logs
TN <- setNames(TM$tshort, TM$tm)
GL <- PG[id %in% out$id][order(date)]
logs <- split(GL[, .(d = format(date), opp = TN[opp], h = home, min = as.numeric(box_min), pts, fgm, fga, tpm = three_m, tpa = three_a, ftm, fta,
                     reb = oreb + dreb, ast, stl, blk, tov)], GL$id)

r2 <- function(x) round(x, 2)
cols_num <- c("min", "bpm", "obpm", "dbpm", "bpm_aa", "bpm_p", "obpm_p", "dbpm_p", "bpm_aa_p", "age_bonus", "g", "mpg", "ppg", "rpg", "apg",
              "usg", "ts", "ast_pct", "ftr", "tpar", "stl_pct", "blk_pct", "tov_pct", "rim_rate", "rim_pct", "mid_rate", "mid_pct", "tpa100", "tp_pct", "ft_pct",
              "oreb_pct", "dreb_pct", "unast_pct", "dunk40", "sos", "pf40", "min_share", "pts40", "reb40", "blk40", "stl40", "ast40")
num_fields <- function(o) { x <- list(); for (k in cols_num) { v <- o[[k]]; x[[k]] <- if (is.null(v) || is.na(v)) NULL else if (k %in% c("min", "g")) round(v) else r2(v) }; x }
players <- lapply(seq_len(nrow(out)), function(i) {
  o <- out[i]
  x <- c(list(rank = o$rank, name = o$name, school = o$school_name, pos = o$pos, ht = o$height_show, age = o$age, cls = o$cls_lbl,
              college = o$college == 1, role = o$role, id = o$id), num_fields(o))
  if (!is.na(o$id) && !is.null(logs[[o$id]])) x$log <- logs[[o$id]]
  x
})
meta <- list(built = format(Sys.time(), "%d %b %Y, %H:%M"), through = THROUGH, games = GAMES, small = SMALL, target_age = TARGET_AGE,
             draft_date = format(DRAFT_DATE), bpm_delta = as.list(BPM_DELTA), age_est = fromJSON("data/age_estimates.json"),
             board = "Consensus of public big boards and mock drafts (py/consensus.py), then the earlier order")
dir.create("site", showWarnings = FALSE)
writeLines(paste0("window.PB = ", toJSON(list(meta = meta, players = players), auto_unbox = TRUE, null = "null", na = "null", digits = NA), ";"), "site/data.js")
fwrite(out[, c("rank", "id", "college", "name", "school_name", "pos", "role", "height_show", "age", "cls_lbl", cols_num), with = FALSE], "data/prospects_out.csv")
log_msg("Wrote site/data.js")
