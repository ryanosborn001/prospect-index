# rapm3.R: joint three-season NBA RAPM from possession files (SportsDataverse, CC BY 4.0) and each drafted college player's best three-year window.
# Run from the project folder: Rscript R/models/rapm3.R [stints|tune|fit|rel|targets|all]
# Points per 100 possessions, 0 = league average, defence positive = good. No box score, no time decay. possessions = mean of his offensive and defensive possessions.
suppressPackageStartupMessages({ library(arrow); library(data.table); library(Matrix) }); options(width = 200)
Q <- "data/possessions/"; WK <- paste0(Q, "work/"); dir.create(WK, FALSE); step <- c(commandArgs(TRUE), "all")[1]; on <- function(s) step %in% c(s, "all")
OP <- paste0("off_player_", 1:5); DP <- paste0("def_player_", 1:5); YRS <- 2016:2027; ENDS <- 2018:2027

# ---- 1. possessions -> stints: regular season (002), playoffs (004), play-in (005), cup final (006). Out: preseason 001, all-star 003, rows without ten known different players
if (on("stints")) { ck <- list()
  S <- rbindlist(lapply(YRS, function(y) { x <- as.data.table(read_parquet(sprintf("%snba_possessions_%d.parquet", Q, y), col_select = all_of(c("game_id", "offense_team_id", "defense_team_id", "points", "count_as_possession", "is_garbage_time", OP, DP))))
    x[, ty := substr(game_id, 1, 3)]; x <- x[ty %in% c("002", "004", "005", "006")]
    s <- as.data.table(read_parquet(sprintf("%snba_schedule_crosswalk_%d.parquet", Q, y))); x[s, on = c(game_id = "nba_game_id"), `:=`(home = as.numeric(i.nba_home_team_id), date = i.game_date, espn = i.espn_game_id)]
    for (v in list(OP, DP)) { m <- as.matrix(x[, ..v]); m[is.na(m)] <- 0; m <- matrix(m[order(row(m), m)], ncol = 5, byrow = TRUE); x[, (v) := as.data.table(m)] }
    m <- as.matrix(x[, c(OP, DP), with = FALSE]); ok <- rowSums(m > 0) == 10; for (i in 1:9) for (j in (i + 1):10) ok <- ok & m[, i] != m[, j]
    ck[[as.character(y)]] <<- x[, .(season = y, games = uniqueN(game_id), home_known = mean(!is.na(home) & (home == offense_team_id | home == defense_team_id)), kept = mean(ok))]
    x[, hs := fifelse(home == offense_team_id, .5, -.5)][y == 2020 & date >= "2020-07-01", hs := 0]      # the 2020 bubble had no home team
    g <- x[ok, .(n = sum(count_as_possession), pts = sum(points)), by = c("game_id", "espn", "ty", "hs", "is_garbage_time", OP, DP)][, season := y]; g[n > 0] }))
  print(rbindlist(ck)); mg <- S[, .(m = sum(pts * sign(hs))), by = .(season, espn)]
  for (y in 2018:2026) { b <- readRDS(sprintf("data/models/nba_work/base_%d.rds", y))$rows[, .(m2 = sum(pts * (2 * home_off - 1))), by = game_id]; j <- merge(mg[season == y], b, by.x = "espn", by.y = "game_id"); cat(y, "game margins v ESPN play-by-play: games", nrow(j), " same", round(mean(j$m == j$m2), 3), " r", round(cor(j$m, j$m2), 4), "\n") }
  S[, g := .GRP, by = game_id]; saveRDS(S, paste0(WK, "nba_stints.rds")) }

# ---- 2. ridge by normal equations
S <- readRDS(paste0(WK, "nba_stints.rds")); S[, y := 100 * pts / n]
design <- function(D) { P <- sort(unique(unlist(D[, c(OP, DP), with = FALSE]))); k <- length(P); N <- nrow(D); i <- rep(1:N, 5); s <- sort(unique(D$season))
  X <- sparseMatrix(i = c(i, i), j = c(match(unlist(D[, ..OP]), P), k + match(unlist(D[, ..DP]), P)), x = rep(c(1, -1), each = 5 * N), dims = c(N, 2 * k))
  list(X = cbind(X, sparseMatrix(1:N, match(D$season, s), x = 1, dims = c(N, length(s))), Matrix(D$hs, sparse = TRUE)), P = P, k = k, f = length(s) + 1) }
eq <- function(d, D, i = seq_len(nrow(D))) { X <- d$X[i, ]; w <- D$n[i]; Z <- X * sqrt(w); list(A = as.matrix(crossprod(Z)), b = as.numeric(crossprod(X, w * D$y[i]))) }
solve_r <- function(e, d, l) { A <- e$A; diag(A) <- diag(A) + c(rep(l[1], d$k), rep(l[2], d$k), rep(1e-6, d$f)); R <- chol(A); backsolve(R, backsolve(R, e$b, transpose = TRUE)) }
np <- function(D, P) { o <- D[, .(p = unlist(.SD), n = rep(n, 5)), .SDcols = OP][, .(n = sum(n)), by = p]; d <- D[, .(p = unlist(.SD), n = rep(n, 5)), .SDcols = DP][, .(n = sum(n)), by = p]; f <- function(z) { v <- z$n[match(P, z$p)]; fifelse(is.na(v), 0, as.numeric(v)) }; (f(o) + f(d)) / 2 }
fit <- function(D, l) { d <- design(D); b <- solve_r(eq(d, D), d, l); k <- d$k; data.table(nba_id = d$P, o = b[1:k], d = b[k + 1:k], total = b[1:k] + b[k + 1:k], poss = np(D, d$P)) }

# ---- 3. penalty, garbage time and playoffs: five folds of whole games, scored on held-out non-garbage possessions
if (on("tune")) { G <- c(500, 1000, 2000, 3000, 4500, 7000); set.seed(3); fd <- sample(rep(1:5, length.out = max(S$g))); out <- list()
  err <- function(b, d, D, i) { p <- as.numeric(d$X[i, ] %*% b); e <- D[i, .(g, n, hs, r = n * (y - p) / 100, y, p)]; m <- e[, .(m = sum(r * sign(hs))), by = g]; c(sse = sum(e$n * (e$y - e$p)^2), n = sum(e$n), game = sum(m$m^2), ng = nrow(m)) }
  for (w in list(2016:2018, 2020:2022, 2024:2026, 2018L, 2022L, 2026L)) { D <- S[season %in% w]; d <- design(D); f <- fd[D$g]; E <- lapply(1:5, function(k) eq(d, D, which(f == k))); add <- function(ks) list(A = Reduce(`+`, lapply(E[ks], `[[`, "A")), b = Reduce(`+`, lapply(E[ks], `[[`, "b")))
    L <- rbind(cbind(G, G), cbind(c(1000, 2000, 3000, 2000, 3000, 4500), c(2000, 3000, 4500, 1000, 2000, 3000))); tag <- if (length(w) == 3) "3yr" else "1yr"
    for (k in 1:5) { e <- add(setdiff(1:5, k)); te <- which(f == k & !D$is_garbage_time); for (r in seq_len(nrow(L))) out[[length(out) + 1]] <- data.table(tag, end = max(w), what = "all", lo = L[r, 1], ld = L[r, 2], t(err(solve_r(e, d, L[r, ]), d, D, te)))
      te2 <- which(f == k & !D$is_garbage_time & D$ty == "002"); l <- c(3000, 3000)
      for (v in c("all_reg", "no_garbage", "no_playoffs")) { tr <- which(f != k & (v != "no_garbage" | !D$is_garbage_time) & (v != "no_playoffs" | D$ty == "002")); out[[length(out) + 1]] <- data.table(tag, end = max(w), what = v, lo = l[1], ld = l[2], t(err(solve_r(eq(d, D, tr), d, l), d, D, te2))) } }
    cat("tuned", w, "\n") }
  O <- rbindlist(out)[, .(rmse = sqrt(sum(sse) / sum(n)), game_rmse = sqrt(sum(game) / sum(ng))), by = .(tag, end, what, lo, ld)]; saveRDS(O, paste0(WK, "tune.rds")); print(O[, .(rmse = mean(rmse), game_rmse = mean(game_rmse)), keyby = .(tag, what, lo, ld)], digits = 7); print(dcast(O[what == "all"], lo + ld ~ tag + end, value.var = "rmse"), digits = 7) }

# chosen on held-out games: 3000 possessions of league average for one season and for three, offence and defence alike; garbage time and playoffs stay in (no measurable difference either way, and more evidence)
LAM <- c(3000, 3000); center <- function(F) { mo <- F[, weighted.mean(o, poss)]; md <- F[, weighted.mean(d, poss)]; F[, `:=`(o = o - mo, d = d - md)][, total := o + d][] }   # 0 = average player on the floor in every window
if (on("fit")) { R3 <- rbindlist(lapply(ENDS, function(e) center(fit(S[season %in% (e - 2):e], LAM))[, end := e])); R1 <- rbindlist(lapply(YRS, function(e) center(fit(S[season == e], LAM))[, end := e]))
  PS <- S[, .(p = unlist(.SD), n = rep(n, 5)), by = season, .SDcols = c(OP)][, .(n = sum(n)), by = .(season, p)]; PD <- S[, .(p = unlist(.SD), n = rep(n, 5)), by = season, .SDcols = c(DP)][, .(n = sum(n)), by = .(season, p)]; PP <- merge(PS, PD, by = c("season", "p"), all = TRUE); for (v in c("n.x", "n.y")) set(PP, which(is.na(PP[[v]])), v, 0); PP <- PP[, .(season, nba_id = p, poss = (n.x + n.y) / 2)]
  # replacement level: everyone under 1,000 possessions in a window pooled into one player, so ridge does not pull him to average
  RL <- rbindlist(lapply(ENDS, function(e) rbindlist(lapply(c(500, 1000, 1500), function(cut) { D <- copy(S[season %in% (e - 2):e]); lo <- R3[end == e & poss < cut, nba_id]; for (v in c(OP, DP)) set(D, which(D[[v]] %in% lo), v, 1L); f <- design(D); P <- f$P; X <- f$X
    b <- { k <- f$k; Z <- X * sqrt(D$n); A <- as.matrix(crossprod(Z)); pen <- rep(LAM[1], 2 * k); pen[c(which(P == 1), k + which(P == 1))] <- 1e-6; diag(A) <- diag(A) + c(pen, rep(1e-6, f$f)); R <- chol(A); backsolve(R, backsolve(R, as.numeric(crossprod(X, D$n * D$y)), transpose = TRUE)) }
    w <- np(D, P); q <- data.table(o = b[1:k], d = b[k + 1:k], w)[, `:=`(o = o - weighted.mean(o, w), d = d - weighted.mean(d, w))]; data.table(end = e, cut, players = length(lo), poss = q$w[P == 1], o = q$o[P == 1], d = q$d[P == 1]) }))))
  # the same players dealt at random into made-up players of about 4,000 possessions and measured with the usual penalty: what a replacement player would read on the scale of the targets
  set.seed(9); RM <- rbindlist(lapply(ENDS, function(e) { D <- copy(S[season %in% (e - 2):e]); lo <- R3[end == e & poss < 1000][sample(.N)]; lo[, grp := pmin(1L + as.integer(cumsum(poss) / 4000), max(1L, as.integer(sum(poss) / 4000)))]; for (v in c(OP, DP)) { i <- match(D[[v]], lo$nba_id); u <- which(!is.na(i)); set(D, u, v, as.integer(lo$grp[i[u]])) }
    f <- center(fit(D, LAM))[nba_id < 1000]; data.table(end = e, groups = nrow(f), poss = mean(f$poss), o = mean(f$o), d = mean(f$d), sd = sd(f$total)) })); cat("replacement as measured at 4,000 possessions\n"); print(RM)
  print(RL[, .(o = mean(o), d = mean(d), total = mean(o + d), lo = min(o + d), hi = max(o + d), poss = mean(poss), players = mean(players)), by = cut]); saveRDS(list(R3 = R3, R1 = R1, PP = PP, RL = RL, RM = RM), paste0(WK, "nba_fits.rds")) }

# ---- 4. reliability: games split at random into two halves, ten times
if (on("rel")) { P3 <- readRDS(paste0(WK, "nba_fits.rds")); set.seed(5); out <- list()
  for (w in list(2018, 2021, 2024, 2026, 2016:2018, 2019:2021, 2022:2024, 2024:2026)) { D <- S[season %in% w]; d <- design(D); gs <- unique(D$g); full <- np(D, d$P); a <- eq(d, D)
    for (b in 1:4) { h <- D$g %in% sample(gs, length(gs) %/% 2); e1 <- eq(d, D, which(h)); e2 <- list(A = a$A - e1$A, b = a$b - e1$b); k <- d$k; f <- function(e) { z <- solve_r(e, d, LAM); cbind(z[1:k], z[k + 1:k], z[1:k] + z[k + 1:k]) }; x <- f(e1); y <- f(e2)
      for (r in list(c(500, 2000), c(2000, 4000), c(4000, 7000), c(7000, 11000), c(11000, 99999), c(2000, 99999))) { i <- full >= r[1] & full < r[2]; if (sum(i) > 25) out[[length(out) + 1]] <- data.table(yrs = length(w), lo = r[1], hi = r[2], n = sum(i), o = cor(x[i, 1], y[i, 1]), d = cor(x[i, 2], y[i, 2]), total = cor(x[i, 3], y[i, 3])) } } }
  Z <- rbindlist(out)[, lapply(.SD, mean), keyby = .(yrs, lo, hi)]; Z[, total_full := 2 * total / (1 + total)]; print(Z, digits = 2)
  OR <- fread("data/rapm/openrapm_all_seasons.csv")[, .(nba_id = as.numeric(player_id), end = season, or = total, oro = offense, ord = defense, op = possessions)]
  j <- merge(P3$R1, OR, by = c("nba_id", "end")); cat("one season v OpenRAPM hybrid\n"); print(j[poss >= 2000, .(n = .N, r = cor(total, or), ro = cor(o, oro), rd = cor(d, ord), sd_ours = sd(total), sd_open = sd(or), poss_ratio = median(poss / op)), keyby = end])
  o3 <- rbindlist(lapply(ENDS, function(e) OR[end %in% (e - 2):e, .(or = sum(or * op) / sum(op)), by = nba_id][, end := e])); j <- merge(P3$R3, o3, by = c("nba_id", "end")); cat("three seasons v OpenRAPM, possession-weighted over the same seasons\n"); print(j[poss >= 4000, .(n = .N, r = cor(total, or), rank = cor(total, or, method = "spearman")), keyby = end])
  j <- merge(P3$R3, P3$R3[, .(nba_id, end = end - 3, nx = total, np = poss)], by = c("nba_id", "end")); cat("three-season window v the next, separate three seasons (both 4,000+):", j[poss >= 4000 & np >= 4000, round(cor(total, nx), 2)], "\n") }

# ---- 5. each drafted college player's best three-season window in his NBA years 1-7 (year 1 = the season after his draft)
if (on("targets")) { FT <- readRDS(paste0(WK, "nba_fits.rds")); R3 <- FT$R3; NEED <- 4000; if (is.null(FT$RM)) { q <- FT$RL[cut == 1000, .(o = mean(o), d = mean(d))]; k <- NEED / (NEED + LAM[1]); RO <- q$o * k; RD <- q$d * k } else { RO <- mean(FT$RM$o); RD <- mean(FT$RM$d) }   # without the made-up-player check: the pooled value, pulled in as the penalty would at 4,000 possessions
  cat(sprintf("replacement: offence %.2f, defence %.2f, total %.2f\n", RO, RD, RO + RD))
  K <- fread("data/models/nba_targets.csv", colClasses = list(character = c("id", "nba_id", "espn_nba_id")))[, .(draft, pick, name, id, nba_id, espn_nba_id, career_poss_old = career_poss)]
  xw <- unique(rbindlist(lapply(YRS, function(y) as.data.table(read_parquet(sprintf("%snba_player_crosswalk_%d.parquet", Q, y), col_select = c("season", "espn_athlete_id", "nba_player_id", "nba_player_name", "espn_full_name")))))[!is.na(espn_athlete_id) & !is.na(nba_player_id)], by = c("espn_athlete_id", "nba_player_id"))
  K[, xn := xw$nba_player_id[match(espn_nba_id, xw$espn_athlete_id)]][is.na(xn), xn := xw$nba_player_id[match(id, xw$espn_athlete_id)]]; cat("ids: our table", K[, sum(!is.na(nba_id) & nba_id != "")], "crosswalk", K[, sum(!is.na(xn))], "agree", K[!is.na(xn) & nba_id != "", mean(xn == nba_id)], "\n"); print(K[!is.na(xn) & nba_id != "" & xn != nba_id]); print(K[(is.na(nba_id) | nba_id == "") & !is.na(xn)])
  K[is.na(nba_id) | nba_id == "", nba_id := xn]; K[, nid := as.numeric(nba_id)]; stopifnot(!anyDuplicated(K[!is.na(nid), nid]))
  FR <- S[season == 2027 & ty == "002", uniqueN(g)] / 1230; yr <- FT$PP[K[!is.na(nid), .(nid, draft)], on = c(nba_id = "nid"), nomatch = NULL][season > draft & season <= draft + 7]
  W <- rbindlist(lapply(2019:2027, function(e) K[(e - 2 >= draft + 1 | e == 2027) & e <= draft + 7 & e > draft, .(draft, id, nid, end = e)])); W <- merge(W, R3[, .(nid = nba_id, end, o, d, total)], by = c("nid", "end"), all.x = TRUE)
  W[, c("poss", "seasons_in") := { q <- yr[nba_id == nid & season %in% (end - 2):end]; list(sum(q$poss), sum(q$poss > 0)) }, by = .(draft, id, end)]; W[poss == 0, `:=`(o = NA, d = NA, total = NA)]
  pad <- function(x, p, r, need) { a <- pmin(1, p / need); fifelse(p <= 0, r, a * fcoalesce(x, 0) + (1 - a) * r) }
  W[, `:=`(o_filled = pad(o, poss, RO, NEED), d_filled = pad(d, poss, RD, NEED))][, total_filled := o_filled + d_filled]
  av <- function(dr) pmin(1, (pmin(2, 2026 - dr) + FR) / 3); W[, need := fifelse(draft >= 2024, NEED * av(draft), NEED)][, total_filled_pace := pad(o, poss, RO, need) + pad(d, poss, RD, need)]
  B <- W[order(-total_filled)][, .SD[1], by = .(draft, id)]; X <- merge(K, B[, !"nid"], by = c("draft", "id"), all.x = TRUE); X[yr[, .(career7 = sum(poss)), by = nba_id], on = c(nid = "nba_id"), poss_years1_7 := i.career7][is.na(poss_years1_7), poss_years1_7 := 0]
  X[, `:=`(played = as.integer(poss_years1_7 > 0), win = sprintf("%d-%d", pmax(end - 2, draft + 1), end), status = fifelse(draft <= 2019, "final", fifelse(draft <= 2023, "open", "partial")), window_live = as.integer(end == 2027), could_improve = as.integer(draft >= 2020), full_windows_done = pmax(0L, pmin(5L, 2026L - draft - 2L)), seasons_available = pmin(3L, 2027L - draft))][played == 0, `:=`(win = NA, end = NA, seasons_in = 0L, window_live = 0L)]
  X <- X[order(draft, pick), .(draft, pick, name, id, nba_id, played, status, could_improve, full_windows_done, seasons_available, win, win_end = end, window_live, seasons_in, poss = round(poss), o, d, total, o_filled, d_filled, total_filled, total_filled_pace, poss_years1_7 = round(poss_years1_7), career_poss_old)]; num <- c("o", "d", "total", "o_filled", "d_filled", "total_filled", "total_filled_pace"); X[, (num) := lapply(.SD, round, 3), .SDcols = num]
  fwrite(X[, !"career_poss_old"], "data/models/rapm3_targets.csv", na = "NA")
  print(X[, .(picks = .N, nba_id = sum(!is.na(nba_id) & nba_id != ""), played = sum(played), p4000 = sum(poss >= 4000, na.rm = TRUE), mean_filled = round(mean(total_filled), 2), sd = round(sd(total_filled), 2)), by = .(draft, status)])
  cat("played/possessions disagree with the older table:\n"); print(X[(played == 1) != (career_poss_old > 0) | (draft >= 2020 & abs(poss_years1_7 - career_poss_old) > pmax(300, .1 * career_poss_old)), .(draft, name, nba_id, poss_years1_7, career_poss_old)]); print(X[played == 0, .(paste(name, collapse = ", ")), by = draft])
  print(X[order(-total)][poss >= 4000][1:25, .(name, draft, pick, win, poss, o, d, total)]); print(X[order(total_filled)][played == 1 & poss >= 4000][1:10, .(name, draft, win, poss, o, d, total)])
  NM <- unique(xw[, .(nba_id = as.numeric(nba_player_id), name = nba_player_name)], by = "nba_id"); A <- merge(R3[poss >= 4000], NM, by = "nba_id")[order(-total)]; cat("all players: best three-year window, top 25\n"); print(A[, .SD[1], by = nba_id][order(-total)][1:25, .(name, end, poss = round(poss), o = round(o, 1), d = round(d, 1), total = round(total, 1))])
  print(X[name %in% c("Jayson Tatum", "Ben Simmons", "Bam Adebayo", "Edrice Adebayo", "Shai Gilgeous-Alexander", "Trae Young", "Zion Williamson", "Ja Morant", "Tyrese Haliburton", "Anthony Edwards", "Evan Mobley", "Chet Holmgren", "Jalen Brunson", "Cooper Flagg", "Donovan Mitchell"), .(name, draft, status, win, poss, o, d, total, total_filled)])
  j <- merge(X, fread("data/models/nba_targets.csv", colClasses = list(character = "id"))[, .(id, draft, rapm_peak_shrunk_filled, rapm_best3_filled, npv_peak_shrunk_filled, darko_peak_shrunk_filled)], by = c("id", "draft"))[draft <= 2023]; print(round(cor(j[, .(total_filled, rapm_peak_shrunk_filled, rapm_best3_filled, npv_peak_shrunk_filled, darko_peak_shrunk_filled)], method = "spearman", use = "pairwise"), 2)) }
