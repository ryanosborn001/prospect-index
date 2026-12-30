# data.R: one table of college stats and NBA outcomes for every pick, shared by the tests and the final models
source("R/models/lib.R")
DIC <- fread("data/models/college_dictionary.csv"); KEYC <- list(character = c("id", "tm"))
GROWTH <- c(2.07, 1.69, 1.35, 1.06, .80, .57, .38, .22, .08, -.04)   # DSMok1 ageing curve, ages 18-27, as in score_model.R
growth <- function(a) sapply(a, function(a) { if (is.na(a)) return(NA_real_); lo <- min(a, 22); hi <- max(a, 22); g <- 0; t <- lo; while (t < hi - 1e-9) { n <- min(hi, floor(t) + 1); g <- g + (n - t) * GROWTH[min(27, max(18, floor(t))) - 17]; t <- n }; if (a <= 22) g else -g })
ready <- function(f) { D <- fread(f, colClasses = KEYC); if (max(D[draft == 2020, age], na.rm = TRUE) > 0) { D[draft == 2020, age := age - 146 / 365.25]; D[draft == 2021, age := age - 35 / 365.25] }   # late drafts: age as of late June like every year
  for (v in names(D)) if (is.integer(D[[v]]) || is.logical(D[[v]])) set(D, j = v, value = as.numeric(D[[v]]))
  D[, ht := fifelse(is.na(ht_col), ht, ht_col)][, bpm_aa := bpm + growth(age)][ht <= 60, ht := NA]; D }   # college listing for height: the same source every year
CF <- ready("data/models/college_features.csv"); CE <- ready("data/models/college_features_early.csv")
TG <- fread(if (file.exists("data/models/nba_targets.csv")) "data/models/nba_targets.csv" else "data/models/nba_picks.csv", colClasses = list(character = c("id", "nba_id", "espn_nba_id"))); TG[, pname := name]
join <- function(D) { X <- merge(D, TG[, !"name"], by = c("id", "draft")); stopifnot(!anyDuplicated(X[, .(id, draft)])); X }
Z <- join(CF)[draft <= 2025 & min >= 100 & !is.na(age)]; ZE <- join(CE)[draft <= 2025 & min >= 100 & !is.na(age)]
bad <- c("age_exact", "has_prior", "cls", "extra_years")
VARS <- DIC[!group %in% c("ID", "Sample size") & !column %in% bad, column]; VARS <- VARS[sapply(VARS, function(v) v %in% names(Z) && is.numeric(Z[[v]]) && sd(Z[[v]], na.rm = TRUE) > 0 && mean(is.na(Z[[v]])) < .6)]
den <- setNames(DIC$denominator, DIC$column); den[den == "" | grepl("_sh$|_sh_|_true|career|^yoy|^imp|_drop", names(den))] <- NA; den <- den[!is.na(den) & den %in% names(Z)]
kk <- sapply(unique(den), function(v) .25 * median(Z[[v]], na.rm = TRUE)); names(kk) <- unique(den)
SHAKY <- c(DIC[group == "Shot location", column], "transfer", "n_schools", "putback_rate", "blk_jump_share", "live_tov_share", grep("^imp_|^mid_rate|^mid100|^exp_pps|^cl_|^close_|^late_bpm", DIC$column, value = TRUE), "nonrim2_pct", "stl100", "team_ppp", "tov40", "bpm_close")   # recorded differently by year, or gone by the next month: tested one at a time, kept out of the models
SIZE <- c("ht", "ht_col", "wt", "wt_ht", "bmi", "wt_age")   # height enters models once, damped to 60%; the rest of these only appear in the one-stat tests
CORE <- c("bpm_aa", "dbpm", "age", "mpg", "ht", "usg", "tpar", "ft_pct")
WIDE <- setdiff(VARS, c(setdiff(SIZE, "ht"), SHAKY))
core_fit <- enet(0, c("bpm_aa", "dbpm", "age", "mpg", "ht", "usg")); wide_fit <- enet(0)
TGT <- c(blend = "blend_peak_shrunk_filled", rapm = "rapm_peak_shrunk_filled", darko = "darko_peak_shrunk_filled", npv = "npv_peak_shrunk_filled")
