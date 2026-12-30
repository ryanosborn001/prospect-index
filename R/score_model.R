# score_model.R: the Score out of 100 for every prospect and every college pick since 2016 -> site/score.js, data/scores.csv.
#
# The Score is a player's projected PEAK THREE-YEAR NBA RAPM, put on a 0 to 100 scale. RAPM: points per 100 possessions once team-mates and opponents are
# accounted for. Target: the best three seasons in a row, fitted together (R/models/rapm3.R -> data/models/rapm3_targets.csv), few possessions topped up with
# replacement level, replacement level if he never played. The formula is a regression of that on his final college season.
# Careers still going: recent classes count less, and the formula allows for how many seasons each class has had, so a short window is not read as a low peak.
# No big-board rank, no draft pick, no listed position; height counts at 60% of its fitted weight.
# Past picks are scored by a model that never saw their draft class. 100 = the best projection of any class, 0 = the lowest of any past pick.
# R/test_rapm_score.R reads this file down to "past classes" and runs it, so keep that heading and the names CORE, PEN, SHRINK, W, prep, fit, pred.

# ==================== THE SCORE'S RECIPE: change it here and nowhere else ====================
CORE <- c("bpm_aa", "dbpm", "age", "mpg", "ht", "usg")   # inputs always in, full weight
PEN <- c("tpar", "ft_pct")                               # inputs shrunk by ridge
# others that can be added to either list: obpm, net_aa, net, onet, dnet, stl_pct, ast_pct, blk_pct, tov_pct, ts, ftr, oreb_pct, dreb_pct, crapm_aa, crapm, crapm_o, crapm_d (cr* = college RAPM)
SPLIT <- FALSE                                           # TRUE: offence and defence fitted separately, each with its own inputs below, then added
OFF_IN <- list(core = c("obpm", "age", "mpg", "ht", "usg"), pen = c("tpar", "ft_pct"))
DEF_IN <- list(core = c("dbpm", "age", "mpg", "ht"), pen = "stl_pct")   # blk_pct moves big men up a lot (52% of the top 25 against 44% before): leave it out
BLEND <- 0                                               # share given to a second ridge on every reliable college stat (R/models/data.R). 0 = off, 0.5 = an even mix
CLASS_W <- c(until = 2026.7, years = 5)                  # a class counts (until - draft) / years, at most 1
GOOD <- 1.7                                              # peak three-year RAPM that makes a good player: about the top fifth of 2016-2021 picks
TARGET <- list(file = "data/models/rapm3_targets.csv", train = "total_filled_pace", total = "total_filled", o = "o_filled", d = "d_filled", poss = "poss", open = "could_improve")   # its columns. train: 2024 and 2025 picks only need the possessions they have had time for; total: what everything is judged on and shown
CRAPM <- list(file = "data/models/college_rapm.csv", id = "id", season = "season", total = "total", o = "o", d = "d")                          # only read if an input needs it
# =============================================================================================

suppressPackageStartupMessages({ library(data.table); library(glmnet); library(jsonlite) })
setwd(normalizePath(file.path(dirname(sub("--file=", "", grep("--file=", commandArgs(FALSE), value = TRUE)[1])), "..")))
log_msg <- function(...) cat(format(Sys.time(), "[%H:%M:%S] "), sprintf(...), "\n", sep = "")
`%||%` <- function(a, b) if (is.null(a)) b else a
MIN_MIN <- 100; K_MIN <- 250; HT_KEEP <- 0.6; THIS <- 2027; YEARS <- 2016:2026
# age is taken in late June every year; the 2020 and 2021 drafts were held late, which would make the same college season look older
DRAFT_DATE <- c(`2016` = "2016-06-23", `2017` = "2017-06-22", `2018` = "2018-06-21", `2019` = "2019-06-20", `2020` = "2020-06-25", `2021` = "2021-06-24",
                `2022` = "2022-06-23", `2023` = "2023-06-22", `2024` = "2024-06-26", `2025` = "2025-06-25", `2026` = "2026-06-24", `2027` = "2027-06-24")
V <- c(CORE, PEN)
USED <- unique(c(V, if (SPLIT) unlist(c(OFF_IN, DEF_IN))))
LABEL <- c(bpm_aa = "Age-adjusted BPM", dbpm = "Defensive BPM", age = "Age", mpg = "Minutes per game", ht = "Height", usg = "Usage",
           tpar = "Share of shots from three", ft_pct = "FT%",
           obpm = "Offensive BPM", net = "Net points", net_aa = "Age-adjusted net points", onet = "Offensive net points", dnet = "Defensive net points", stl_pct = "STL%", ast_pct = "AST%", blk_pct = "BLK%", tov_pct = "TOV%", ts = "TS%",
           ftr = "FT rate", oreb_pct = "OREB%", dreb_pct = "DREB%", crapm = "College RAPM", crapm_aa = "Age-adjusted college RAPM", crapm_o = "College offensive RAPM", crapm_d = "College defensive RAPM")
NET <- c("onet", "dnet", "net"); CR <- c("crapm", "crapm_o", "crapm_d"); base <- function(k) sub("_aa$", "", k); NET_AGE <- .6
SHRINK <- unique(c("bpm", "dbpm", "usg", "tpar", "ft_pct", setdiff(base(USED), c("age", "mpg", "ht"))))
if (length(k <- setdiff(USED, names(LABEL)))) stop("Not a known input: ", paste(k, collapse = ", "))

# BPM aging curve (DSMok1), the same one R/build.R uses: moves BPM from draft-night age to 22
BPM_DELTA <- c(`18` = 2.07, `19` = 1.69, `20` = 1.35, `21` = 1.06, `22` = 0.80, `23` = 0.57, `24` = 0.38, `25` = 0.22, `26` = 0.08, `27` = -0.04)
growth <- function(a) sapply(a, function(a) {
  if (is.na(a)) return(NA_real_)
  step <- function(t) BPM_DELTA[[as.character(min(27, max(18, floor(t))))]]
  lo <- min(a, 22); hi <- max(a, 22); g <- 0; t <- lo
  while (t < hi - 1e-9) { nxt <- min(hi, floor(t) + 1); g <- g + (nxt - t) * step(t); t <- nxt }
  if (a <= 22) g else -g })
inches <- function(h) sapply(h, function(x) { m <- regmatches(x, regexec("(\\d+)-(\\d+)", x))[[1]]; if (length(m) == 3) 12 * as.numeric(m[2]) + as.numeric(m[3]) else NA_real_ })
nm <- function(x) { x <- tolower(iconv(enc2utf8(x), "UTF-8", "ASCII//TRANSLIT")); x <- gsub("[^a-z ]", "", x); x <- gsub("\\b(jr|sr|ii|iii|iv)\\b", "", x); gsub("\\s+", " ", trimws(x)) }
feat <- function(s, tag = "") fread(sprintf("data/features_%d%s.csv", s, tag), colClasses = list(character = c("id", "tm")))
TMS <- fromJSON("data/teams.json")
# inputs kept in other files: net points and college RAPM, joined by player and college season
add <- function(D, s, tag = "") {
  if (any(NET %in% base(USED))) { F <- rbindlist(lapply(unique(s), function(y) fread(sprintf("data/netpts_%d%s.csv", y, tag), colClasses = list(character = c("id", "tm")))[, .yr := y]), fill = TRUE); m <- match(paste(D$id, s), paste(F$id, F$.yr)); for (k in NET) set(D, j = k, value = F[[k]][m]) }
  if (any(CR %in% base(USED))) { if (tag != "") stop("College RAPM has no December copy: leave it out"); if (!file.exists(CRAPM$file)) stop("The recipe uses college RAPM but ", CRAPM$file, " is missing: run R/models/college_rapm.R"); F <- fread(CRAPM$file); m <- match(paste(D$id, s), paste(F[[CRAPM$id]], F[[CRAPM$season]])); for (k in 1:3) set(D, j = CR[k], value = F[[CRAPM[[c("total", "o", "d")[k]]]]][m]) }
  D }

# ---- every college pick 2016-2026 with his final college season
K <- rbindlist(lapply(YEARS, function(y) as.data.table(fromJSON(sprintf("data/draft_%d.json", y))$picks)[, draft := y]), fill = TRUE)[college == TRUE]
FIX <- fread("draft,name,id,dob
2018,Moritz Wagner,3150844,1997-04-26
2018,Kostas Antetokounmpo,4066490,1997-11-20
2023,Jalen Hood-Schifino,5105797,2003-06-19", colClasses = list(character = c("id", "dob")))   # ids ESPN's draft list is missing or has wrong
for (i in seq_len(nrow(FIX))) K[draft == FIX$draft[i] & name == FIX$name[i], `:=`(id = FIX$id[i], dob = FIX$dob[i])]
K[is.na(id) | id == "", id := paste0("p", draft, "-", overall)]
K[, row := .I][, yr := draft]
K[draft == 2018 & name == "De'Anthony Melton", yr := 2017]; K[draft == 2019 & name == "Dewan Hernandez", yr := 2018]   # sat out their draft year: last season played
Fh <- rbindlist(lapply(YEARS, function(s) feat(s)[, yr := s]), fill = TRUE)
A <- merge(K[, .(row, id, yr, draft, pick = overall, round, name, dob, ht, pos, school_id)], Fh[, !c("name", "tm", "season")], by = c("id", "yr"), all.x = TRUE)[order(row)]
A[ht <= 60, ht := NA][, age := as.numeric(as.IDate(DRAFT_DATE[as.character(draft)]) - as.IDate(dob)) / 365.25][, bpm_aa := bpm + growth(age)]; A <- add(A, A$yr)

# ---- his ESPN id in the NBA where it differs from his college one (data/nba/espn_ids.csv), and the NBA team he is on today (data/nba/rosters.json, py/nba_rosters.py)
NI <- fread("data/nba/espn_ids.csv", colClasses = list(character = c("id", "nid"))); A[, nid := NI$nid[match(paste(draft, id), paste(NI$draft, NI$id))]][is.na(nid), nid := id]
RO <- rbindlist(lapply(fromJSON("data/nba/rosters.json", simplifyVector = FALSE), function(L) data.table(id = sapply(L, function(p) as.character(p$id)))), idcol = "tm")
A[, team := RO$tm[match(nid, RO$id)]]

# ---- training set and inputs. Small samples are pulled toward the average draftee; young careers count less, and the formula
# allows for how many seasons each class has had (everyone is projected as if five seasons in).
T <- A[!is.na(min) & min >= MIN_MIN & !is.na(age) & draft < 2026]
W <- function(d) pmin(1, (CLASS_W[["until"]] - d) / CLASS_W[["years"]])
mu_of <- function(D) sapply(c(SHRINK, "mpg"), function(k) weighted.mean(D[[k]], W(D$draft), na.rm = TRUE))
prep <- function(D, MU) {
  D <- copy(D); sf <- D$min / (D$min + K_MIN)
  for (k in unique(SHRINK)) { v <- D[[k]]; v[is.na(v)] <- MU[[k]]; set(D, j = k, value = MU[[k]] + (v - MU[[k]]) * sf) }
  D[is.na(ht), ht := 78][, bpm_aa := bpm + growth(age)]; if ("net_aa" %in% USED) D[, net_aa := net + NET_AGE * growth(age)]; if ("crapm_aa" %in% USED) D[, crapm_aa := crapm + CR_AGE * growth(age)]; D }
CR_AGE <- if ("crapm_aa" %in% USED) sd(T$crapm, na.rm = TRUE) / sd(T$bpm, na.rm = TRUE) else NA   # the BPM age curve, on college RAPM's narrower scale
fit <- function(tr, y, core = CORE, pen = PEN) { V <- c(core, pen)
  X <- as.matrix(tr[, ..V]); m <- colMeans(X); s <- apply(X, 2, sd); X <- cbind(sweep(sweep(X, 2, m), 2, s, "/"), exp = pmin(5, THIS - tr$draft)); w <- W(tr$draft)
  one <- function(X, y) { set.seed(1); as.numeric(coef(cv.glmnet(X, y, weights = w, alpha = 0, foldid = as.integer(factor(tr$draft)), standardize = FALSE, penalty.factor = ifelse(colnames(X) %in% pen, 1, 0)), s = "lambda.min")) }
  h <- match("ht", V); if (is.na(h)) { b <- one(X, y); return(list(a = b[1] + 5 * b[length(b)], b = setNames(b[2:(length(V) + 1)], V), m = m, s = s)) }; bh <- one(X, y)[h + 1] * HT_KEEP; b <- one(X[, -h], y - bh * X[, h]); b <- append(b, bh, h)
  list(a = b[1] + 5 * b[length(b)], b = setNames(b[2:(length(V) + 1)], V), m = m, s = s) }
contrib <- function(f, D) sweep(sweep(sweep(as.matrix(D[, names(f$b), with = FALSE]), 2, f$m), 2, f$s, "/"), 2, f$b, "*")
pred <- function(f, D) as.numeric(f$a + rowSums(contrib(f, D)))

# ---- past classes: each scored by a model that never saw it (2026 isn't in the training set)
# the Score's target: peak three-year RAPM, joined by draft year and ESPN id
if (!file.exists(TARGET$file)) stop(TARGET$file, " is missing, so there is nothing to fit the Score to. Run Rscript R/models/rapm3.R first. Nothing was written: the site keeps its last Score.", call. = FALSE)
TF <- fread(TARGET$file); COL <- unlist(TARGET[-1]); if (!SPLIT) COL <- COL[!(names(COL) %in% c("o", "d") & !COL %in% names(TF))]
if (length(k <- setdiff(c("id", "draft", COL), names(TF)))) stop(TARGET$file, " has no column ", paste(k, collapse = ", "), ". Its columns: ", paste(names(TF), collapse = ", "), call. = FALSE)
j <- match(paste(A$draft, A$id), paste(TF$draft, TF$id)); if (any(k <- is.na(j[T$row]))) stop("No peak three-year RAPM row for: ", paste(T[k, paste(draft, name)], collapse = "; "), call. = FALSE)
A[, `:=`(y3 = as.numeric(TF[[COL[["total"]]]])[j], p3 = as.numeric(TF[[COL[["poss"]]]])[j], open3 = as.logical(TF[[COL[["open"]]]])[j], t3 = as.numeric(TF[[COL[["train"]]]])[j])]; YK <- c("y3", "t3")
if ("o" %in% names(COL)) { A[, `:=`(y3o = as.numeric(TF[[COL[["o"]]]])[j], y3d = as.numeric(TF[[COL[["d"]]]])[j])]; A[, `:=`(t3o = y3o + (t3 - y3) / 2, t3d = y3d + (t3 - y3) / 2)]; YK <- c(YK, "y3o", "y3d", "t3o", "t3d"); if (A[!is.na(y3), max(abs(y3o + y3d - y3))] > .05) stop("Offence and defence do not add up to the total in ", TARGET$file) }
A[, played := TF$played[j]]; A[is.na(p3), p3 := 0]; R3 <- A[p3 == 0 & !is.na(y3), median(y3)]; if (A[p3 == 0 & !is.na(y3), diff(range(y3))] > .01) stop("Players who never played do not all have the same replacement level in ", TARGET$file)
T <- cbind(T, A[T$row, ..YK])

# the second ridge: every reliable college stat, set up as on the Models page. This year's players use a copy trained on December numbers, fading to the full-season one by April
if (BLEND > 0) { ME <- new.env(parent = globalenv()); sys.source("R/models/lib.R", ME); eval(parse(text = grep("^source", readLines("R/models/data.R"), value = TRUE, invert = TRUE)), ME); ME$W <- W
  for (k in setdiff(ME$WIDE, names(LABEL))) LABEL[k] <- ME$DIC$label[match(k, ME$DIC$column)] }
wide <- function(D, yy, N) {   # D: rows of the feature table to train on; N: rows to project. Gives the constant and each stat's share
  p <- ME$make_prep(D, ME$WIDE, ME$den, ME$kk); set.seed(1); f <- ME$wide_fit(p$X(D), yy, W(D$draft), D$draft); X <- p$X(N); b <- attr(f, "coef")[ME$WIDE]; X[, "ht"] <- X[, "ht"] * HT_KEEP; list(a = f(X * 0)[1], C = sweep(X, 2, b, "*"), b = b * ifelse(ME$WIDE == "ht", HT_KEEP, 1)) }
who <- function(D) paste(D$draft, D$id)
# one projection (total, offence or defence): constant and contributions, whose sum is the projection. `now` = this year's board
part <- function(tr, k, In, D, now, src) {
  f <- fit(tr, tr[[k]], In$core, In$pen); C <- contrib(f, D); a <- rep(f$a, nrow(D)); b <- f$b; if (BLEND == 0) return(list(a = a, C = C, b = b))
  g <- function(F) { i <- match(who(F), who(tr)); F <- F[!is.na(i)]; list(F, tr[[k]][i[!is.na(i)]]) }; N <- ME[[src]][match(who(D), who(ME[[src]]))]; ok <- !is.na(N$draft) & !is.na(N$age); u <- g(ME$Z); w <- wide(u[[1]], u[[2]], N[ok]); wb <- w$b
  if (now) { u <- g(ME$ZE); e <- wide(u[[1]], u[[2]], N[ok]); w <- list(a = LEFT * e$a + (1 - LEFT) * w$a, C = LEFT * e$C + (1 - LEFT) * w$C); wb <- LEFT * e$b + (1 - LEFT) * wb }
  K <- union(colnames(C), ME$WIDE); X <- matrix(0, nrow(D), length(K), dimnames = list(NULL, K)); X[, colnames(C)] <- C; X[ok, ] <- X[ok, ] * (1 - BLEND); X[ok, ME$WIDE] <- X[ok, ME$WIDE] + BLEND * w$C; a[ok] <- (1 - BLEND) * a[ok] + BLEND * w$a
  B <- setNames(numeric(length(K)), K); B[names(b)] <- (1 - BLEND) * b; B[ME$WIDE] <- B[ME$WIDE] + BLEND * wb; list(a = a, C = X, b = B) }
join <- function(x, y) { K <- union(colnames(x$C), colnames(y$C)); C <- matrix(0, nrow(x$C), length(K), dimnames = list(NULL, K)); b <- setNames(numeric(length(K)), K); for (z in list(x, y)) { C[, colnames(z$C)] <- C[, colnames(z$C)] + z$C; b[names(z$b)] <- b[names(z$b)] + z$b }; list(a = x$a + y$a, C = C, b = b) }
r3 <- function(tr, D, now = FALSE, src = "CF") { tot <- function(p) p$a + rowSums(p$C); if (!SPLIT) { p <- part(tr, "t3", list(core = CORE, pen = PEN), D, now, src); return(c(p, list(r3 = tot(p)))) }
  o <- part(tr, "t3o", OFF_IN, D, now, src); d <- part(tr, "t3d", DEF_IN, D, now, src); p <- join(o, d); c(p, list(r3 = tot(p), r3o = tot(o), r3d = tot(d))) }
RK <- c("r3", if (SPLIT) c("r3o", "r3d"))

have <- A[!is.na(min) & min >= 1 & !is.na(age), row]; A[, (RK) := NA_real_]; C <- NULL
MU <- mu_of(T); PT <- prep(T, MU)
for (cy in YEARS) { i <- which(A$draft == cy & A$row %in% have); tr <- T[draft != cy]; mu <- mu_of(tr); ptr <- prep(tr, mu); D <- prep(A[i], mu)
  G <- r3(ptr, D); if (is.null(C)) C <- matrix(NA_real_, nrow(A), ncol(G$C), dimnames = list(NULL, colnames(G$C))); C[i, ] <- G$C; for (k in RK) set(A, i = i, j = k, value = G[[k]]) }

# ---- this year's board, on its numbers so far. Draftees' numbers rise from December to April, but only because the ones who fade aren't drafted:
# the 110 best December 2025 projections fell 3.5 points on average by April. So nothing is added for time of season.
PBJ <- fromJSON(sub("^window\\.PB = (.*);\\s*$", "\\1", paste(readLines("site/data.js", warn = FALSE), collapse = "")), simplifyVector = FALSE)
PB <- fread("data/prospects_out.csv", colClasses = list(character = "id"))[college == 1 & !is.na(id) & id != ""]
B <- merge(PB[, .(id, pname = name, rank, age, height_show)], feat(THIS), by = "id")[, ht := inches(height_show)]
if (B[, any(is.na(age))]) stop("No age for: ", paste(B[is.na(age), pname], collapse = ", "))
B <- add(B, rep(THIS, nrow(B))); if (length(k <- USED[sapply(base(USED), function(k) all(is.na(B[[k]])))])) stop("No figures for this year's board: ", paste(k, collapse = ", "))
through <- as.Date(PBJ$meta$through); LEFT <- max(0, min(1, as.numeric(as.Date("2027-04-05") - through) / as.numeric(as.Date("2027-04-05") - as.Date("2026-12-23"))))
D27 <- prep(B[, draft := THIS], MU);
G27 <- r3(PT, D27, TRUE); C27 <- G27$C; for (k in RK) set(B, j = k, value = G27[[k]])
chk <- if (any(CR %in% base(USED))) c(r = NA, miss = NA) else { E26 <- feat(2026, "_early")[id %in% A[draft == 2026, id] & min >= 100]; L26 <- add(feat(2026)[match(E26$id, id)], rep(2026, nrow(E26))); E26 <- add(E26, rep(2026, nrow(E26)), "_early")
  for (D in list(E26, L26)) D[, `:=`(age = A$age[match(id, A$id)], ht = A$ht[match(id, A$id)], draft = 2026)]
  a <- r3(PT, prep(E26, MU), src = "CE")$r3; b <- r3(PT, prep(L26, MU))$r3; c(r = cor(a, b), miss = mean(abs(a - b))) }

# ---- the score
top <- max(c(A$r3, B$r3), na.rm = TRUE); low <- min(A$r3, na.rm = TRUE); per <- 100 / (top - low); sc <- function(p) round(pmin(100, pmax(0, (p - low) * per)), 1)
A[, score := sc(r3)]; B[, score := sc(r3)]; pool <- A[!is.na(score), score]; pct <- function(s) round(100 * sapply(s, function(x) mean(pool < x) + mean(pool == x) / 2))
A[!is.na(score), all_pct := pct(score)]; B[, all_pct := pct(score)]
why <- function(C) { v <- C * per; o <- order(-abs(v)); o <- head(o[abs(v[o]) >= .5], 6); o <- o[order(-v[o])]; data.table(label = unname(LABEL[names(v)[o]]), v = round(v[o], 1)) }

# ---- how the formula does on classes it never saw, against simpler ones and the real draft order
sp <- function(a, b) cor(a, b, method = "spearman"); TT <- A[row %in% T$row]; w <- W(TT$draft)
line <- function(fm) { p <- numeric(nrow(TT)); for (cy in unique(TT$draft)) { i <- TT$draft == cy; mu <- mu_of(TT[!i]); p[i] <- predict(lm(as.formula(paste("y3 ~", fm, "+ pmin(5, THIS - draft)")), prep(TT[!i], mu), weights = w[!i]), prep(TT[i], mu)[, draft := 2018]) }; p }
sm <- function(name, p, r2 = TRUE, y = TT$y3) { cl <- split(seq_along(p), TT$draft); data.table(name = name, rank = round(mean(sapply(cl, function(i) sp(p[i], y[i]))), 2), r = round(cov.wt(cbind(p, y), w, cor = TRUE)$cor[1, 2], 2),
  r2 = if (r2) round(1 - sum(w * (y - p)^2) / sum(w * (y - weighted.mean(y, w))^2), 2) else NA, top10 = round(mean(sapply(cl, function(i) mean(y[i][order(-p[i])[1:10]]))), 2)) }
TESTS <- rbind(sm("This formula", TT$r3), sm("Real draft order", -log(TT$pick), FALSE), sm("Age-adjusted BPM alone", line("bpm_aa")), sm("Raw BPM alone", line("bpm")), sm("Age alone", line("age")))   # all judged on peak three-year RAPM
OLDC <- TT[draft <= 2021];
# what each score has meant: players and average result by score band, held-out scores of the 2016-2021 picks, who have had time. The pages count the good ones themselves
BANDS <- TT[draft <= 2021, .(n = .N, r3g = round(100 * mean(y3 >= GOOD)), r3a = round(mean(y3), 1)), keyby = .(lo = pmin(60, pmax(20, 10 * floor(score / 10))))][lo == 20, lo := 0][, hi := c(shift(lo, -1)[-.N], 100)]
print(TESTS); print(BANDS); WT <- data.table(k = names(G27$b), label = unname(LABEL[names(G27$b)]), b = round(G27$b, 2), group = ifelse(names(G27$b) %in% c("tpar", "ft_pct"), "shooting", ifelse(names(G27$b) %in% CORE, "core", "other")))[order(-abs(b))]
log_msg("Weights: %s", paste(sprintf("%s %+.2f", WT$label, WT$b)[1:min(15, nrow(WT))], collapse = ", "))
log_msg("%d picks trained on, replacement %.2f, good player %+.1f (%.0f%% of 2016-2021 picks) | 100 = %+.2f, 0 = %+.2f | 2026 class, December against full season: r %.2f, average miss %.1f points", nrow(T), R3, GOOD, 100 * mean(OLDC$y3 >= GOOD), top, low, chk[["r"]], chk[["miss"]] * per)
SZ <- function(h) cut(h, c(0, 76.9, 81.9, 99), c("under 6-5", "6-5 to 6-9", "6-10 and up")); big <- function(D, v) round(100 * mean(D$ht[order(-D[[v]])[1:25]] >= 82, na.rm = TRUE))
log_msg("Height check, this year's board: mean Score %s | 6-10 and up in the top 25: %d%%", B[!is.na(ht), .(m = mean(score)), keyby = .(z = SZ(ht))][, paste(z, round(m, 1), collapse = ", ")], big(B, "score"))

# ---- write
source("R/pad_bpm.R"); pad_bpm(A)   # shown on the site only, after the Score is done
r2 <- function(x) round(x, 2); STAT <- c("bpm", "obpm", "dbpm", "bpm_aa", "bpm_p", "obpm_p", "dbpm_p", "bpm_aa_p", "ts", "usg", "ast_pct", "tov_pct", "ftr", "tpar", "stl_pct", "blk_pct", "oreb_pct", "dreb_pct", "rim_rate", "rim_pct", "mid_rate", "mid_pct", "tp_pct", "ft_pct", "tpa100", "unast_pct", "dunk40", "sos", "pf40", "min_share", "pts40", "reb40", "ast40", "stl40", "blk40", "mpg")
pj <- function(D, i) c(list(score = D$score[i], all_pct = D$all_pct[i]), lapply(setNames(RK, RK), function(k) r2(D[[k]][i])))
past <- lapply(A[order(-draft, pick), row], function(i) { a <- A[row == i]; ok <- !is.na(a$score)
  x <- list(draft = a$draft, pick = a$pick, round = a$round, name = a$name, school = TMS[[a$school_id]]$short %||% NA, school_id = a$school_id, pos = a$pos, ht = if (is.na(a$ht)) NA else sprintf("%d-%d", as.integer(a$ht %/% 12), as.integer(round(a$ht %% 12))),
            age = round(a$age, 1), id = a$id, nid = a$nid, g = a$g, min = round(a$min))
  if (a$yr != a$draft) x$season <- a$yr
  for (k in STAT) x[[k]] <- r2(a[[k]])
  if (ok) x <- c(x, pj(a, 1), list(why = why(C[i, ])))
  x$ar3 <- if (!is.na(a$y3) && a$p3 > 0) r2(a$y3) else NA; x$ar3f <- isTRUE(a$open3)   # his real peak three-year RAPM so far, as the Score's target counts it; true if it can still rise
  if (isTRUE(a$played == 1)) x$nba <- list(team = if (is.na(a$team)) NA else a$team)   # has played in the NBA; team: today's roster
  x })
stopifnot(identical(A$row, seq_len(nrow(A))))
cls <- rbind(A[!is.na(score), .(draft, name, score)], B[, .(draft = THIS, name = pname, score)])[order(-score)]
CL <- cls[, .(n = .N, top10 = round(mean(score[1:10]), 1), top30 = round(mean(score[1:30]), 1), n60 = sum(score >= 60), best = list(list(name = name[1], score = score[1]))), by = draft][order(draft)]
AGE <- { o <- copy(B)[, age := age + 1]; mean(r3(PT, prep(o, MU), TRUE)$r3 - B$r3) * per }
out <- list(meta = list(built = format(Sys.time(), "%d %b %Y, %H:%M"), through = as.character(through), first = min(YEARS), last = max(YEARS), r3_repl = r2(R3), r3_top = r2(top), r3_low = r2(low), r3_good = GOOD, r3_good_pct = round(100 * mean(OLDC$y3 >= GOOD)), r3_rho = TESTS$rank[1],
                        rule = list(inputs = names(G27$b)[names(G27$b) %in% USED], split = SPLIT, blend = BLEND, until = CLASS_W[["until"]], years = CLASS_W[["years"]], ht = HT_KEEP), n_train = nrow(T), per = r2(per),
                        top = list(name = cls$name[1], draft = cls$draft[1]), tests = TESTS, bands = BANDS, year_older = round(AGE, 1), early = if (!is.na(chk[["r"]])) list(r = r2(chk[["r"]]), miss = round(chk[["miss"]] * per, 1))),
            weights = WT, p27 = setNames(lapply(seq_len(nrow(B)), function(i) c(pj(B, i), list(why = why(C27[i, ])))), B$id), classes = CL, past = past)
writeLines(paste0("window.SCORE = ", toJSON(out, auto_unbox = TRUE, dataframe = "rows", na = "null", null = "null", digits = NA), ";"), "site/score.js")
cols <- function(D) as.data.table(lapply(setNames(c("r3", "r3o", "r3d"), c("r3", "r3o", "r3d")), function(k) if (k %in% names(D)) D[[k]] else NA_real_))
fwrite(rbind(A[, .(draft, pick, name, score, bpm_aa, cols(A), ar3 = fifelse(p3 > 0, y3, NA_real_), ar3f = open3, r3_y = y3)], B[, .(draft = THIS, pick = rank, name = pname, score, bpm_aa = bpm + growth(age), cols(B), ar3 = NA, ar3f = NA, r3_y = NA)])[order(-score)], "data/scores.csv")   # r3 and r3_y: projected and actual peak three-year RAPM
log_msg("Wrote site/score.js: %d past picks (%d scored), %d prospects | a year older with the same stats: %+.1f points", nrow(A), A[, sum(!is.na(score))], nrow(B), AGE)
