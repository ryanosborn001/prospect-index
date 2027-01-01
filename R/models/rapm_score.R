# rapm_score.R: the Score on the site. Runs after R/score_model.R and puts its numbers into site/score.js; also data/models/score_past.csv
#   Both predict a player's peak three-year NBA RAPM (R/models/peak_rapm.R). score: college stats, age and size only. score2 (bScore): the same plus the pre-draft big board (ESPN's own ranks for past classes, data/scouting/; the site's board this year)
#   Each is the average of three models: a straight-line one, one that follows curves, and boosted trees in which a better BPM+ can never lower a projection. They learn from drafted and undrafted college players.
# Past picks are scored by models that never saw their class. Setup and learners: R/models/rapm_lab.R
source("R/models/rapm_lab.R")
# stats, learner, weight of an undrafted player. Chosen on classes never seen, out of about 45 kinds of model (1 Jan 2027). Learning from drafted players only, the Score put too many big men at the top: it had never seen the productive ones nobody drafted
# Fourth number: weight of an undrafted player from a smaller school. Without them the Score overrated players with weak schedules by about 0.7 RAPM (small-school stars who never made it were missing), so it also gets schedule strength in all three models.
# The bScore does not use them: the board already allows for competition, and its tests came out slightly worse with them
SOS <- c(SH, "sos"); C1 <- list(list(SOS, L_ridge(), .25, .125), list(SOS, L_kern(), .5, .25), list(ALL, L_xgb(), 1, .5)); C2 <- list(list(c(SH, "lb"), L_ridge(0, "lb"), .25), list(c(SH, "lb"), L_kern(), .25), list(c(SH, "lb"), L_xgb(n = 200, cols = .6), .5))
AN <- data.table(p = c(-3.2, -.7, 1.3, 2.6, 4.2), s = c(0, 50, 75, 90, 100)); scx <- function(p) approx(AN$p, AN$s, p, rule = 2)$y; sc <- function(p) round(scx(p), 1)   # fixed anchors: projected peak three-year RAPM -> Score
STAR <- 2; BUST <- -2   # of the 2016 to 2021 picks, 16% peaked at +2 or better and 40% never got above -2

# ---- the big board. Not on it = 110th
info <- fread("data/prospects_out.csv", colClasses = list(character = "id"))
CF[, brank := as.numeric(BD$rank[fcoalesce(match(paste(draft, nm2(name)), paste(BD$draft, nm2(BD$name))), match(key(CF), key(BD)))])][draft == THIS, brank := info$rank[match(id, info$id)]][, lb := lb(brank)]; CE[, lb := CF$lb[match(key(CE), key(CF))]]
D0 <- use(CF); E0 <- use(CE)

# ---- what moved a projection: each family of stats set to the average draftee's, one family at a time
stem <- function(v) { b <- sub("_(age|ht|sh|aa)$", "", v); ifelse(b %in% DIC$column, b, v) }
fam <- function(v) { g <- DIC$group[match(stem(v), DIC$column)]; fcase(v == "lb", "Big board", v == "sos", "Strength of schedule", v == "big_skill", "Big-man skill", v == "age" | grepl("_x_young$|^age_|^is_fr$", v), "Age", v == "ht", "Height", stem(v) %in% c("bpm", "est_bpm", "career_est_bpm", "est_bpm_career", "gs_avg", "obpm", "bpm_x_sos") | v == "bpm_aa", "Overall production (BPM)", v == "dbpm" | g == "Defence and activity" | v %in% c("athletic", "three_d"), "Defence and rebounding",
  g %in% c("Shooting") | v %in% c("tpar", "ts", "efg", "shoot_idx"), "Shooting", g == "Scoring" | v %in% c("usg", "usg_x_ts"), "Scoring and usage", g == "Playmaking" | v %in% c("feel", "pass_shoot_dribble"), "Playmaking", g == "Minutes load", "Minutes", default = "Form and other") }
GR <- c("Overall production (BPM)", "Defence and rebounding", "Shooting", "Scoring and usage", "Playmaking", "Big-man skill", "Age", "Height", "Minutes", "Strength of schedule", "Form and other", "Big board")
one <- function(tr, N, k) { if (length(k) < 4) tr <- tr[small == 0]; pr <- make_prep(tr, k[[1]], den, kk); set.seed(1); X0 <- pr$X(tr); f <- k[[2]](X0, half(tr), tr$tw * ifelse(tr$small == 1, if (length(k) > 3) k[[4]] else 0, ifelse(tr$nod == 1, k[[3]], 1)), tr$draft); av <- colMeans(X0[tr$nod == 0, , drop = FALSE]); X <- pr$X(N); g <- fam(colnames(X)); p <- f(X)
  cbind(p, sapply(GR, function(h) { i <- which(g == h); if (!length(i)) return(rep(0, nrow(X))); Z <- X; Z[, i] <- rep(av[i], each = nrow(X)); p - f(Z) })) }
HOLD <- CF[draft < THIS & min >= 1 & !is.na(age)]; B <- CF[draft == THIS & min >= 1 & !is.na(age)]
J <- c(lapply(2016:2026, function(y) list("full", y)), lapply(2016:2025, function(y) list("dec", y)), list(list("nowE", 0), list("nowF", 0))); J <- unlist(lapply(J, function(j) c(lapply(1:3, function(k) c(j, 1, k)), lapply(1:3, function(k) c(j, 2, k)))), recursive = FALSE)
pick_job <- function(j) { k <- (if (j[[3]] == 1) C1 else C2)[[j[[4]]]]; y <- j[[2]]; switch(j[[1]], full = one(D0[draft != y], HOLD[draft == y], k), dec = one(E0[draft != y], E0[draft == y], k), nowE = one(E0, B, k), nowF = one(D0, B, k)) }
cl <- makeCluster(max(2, detectCores() - 3)); clusterExport(cl, setdiff(ls(), c("cl", "J"))); invisible(clusterEvalQ(cl, suppressPackageStartupMessages({ library(data.table); library(glmnet); library(xgboost); setDTthreads(1) }))); O <- parLapplyLB(cl, J[order(sapply(J, function(j) -(j[[4]] == 3)))], function(j) list(j, pick_job(j))); stopCluster(cl)
grab <- function(what, y, s) { L <- Filter(function(o) o[[1]][[1]] == what && o[[1]][[2]] == y && o[[1]][[3]] == s, O); Reduce(`+`, lapply(L, `[[`, 2)) / length(L) }
fill <- function(D, what, s) { M <- matrix(NA_real_, nrow(D), length(GR) + 1); for (y in unique(D$draft)) M[D$draft == y, ] <- grab(what, y, s); M }
P1 <- fill(HOLD, "full", 1); P2 <- fill(HOLD, "full", 2); HOLD[, `:=`(p = P1[, 1], p2 = P2[, 1])]; P1 <- P1[HOLD$nod == 0, ]; PAST <- HOLD[nod == 0]; E0[, `:=`(p = fill(E0, "dec", 1)[, 1], p2 = fill(E0, "dec", 2)[, 1])]
OLDJS <- fromJSON(sub("^window\\.SCORE = (.*);\\s*$", "\\1", paste(readLines("site/score.js", warn = FALSE), collapse = "")), simplifyVector = FALSE); through <- as.Date(OLDJS$meta$through)
LEFT <- max(0, min(1, as.numeric(as.Date("2027-04-05") - through) / as.numeric(as.Date("2027-04-05") - as.Date("2026-12-23"))))   # December model now, full-season model by April
N1 <- LEFT * grab("nowE", 0, 1) + (1 - LEFT) * grab("nowF", 0, 1); N2 <- LEFT * grab("nowE", 0, 2) + (1 - LEFT) * grab("nowF", 0, 2); B[, `:=`(p = N1[, 1], p2 = N2[, 1])]

# ---- how it does on classes it never saw
i <- match(key(D0), key(HOLD)); D0[, `:=`(p = HOLD$p[i], p2 = HOLD$p2[i])]
# rank: within each class of 2016 to 2023, draftees only. all_r: every college player in the table, drafted or not. top10: average peak of the ten highest projected in each class, drafted or not
sp <- function(a, b) cor(a, b, method = "spearman"); judge <- function(name, p, D = D0) { Y <- 2016:2023; m <- function(f) mean(sapply(Y, f)); i <- D$draft %in% Y; data.table(model = name, rank = m(function(y) { k <- D$draft == y & D$nod == 0; sp(p[k], D$y3[k]) }), all_r = cor(p[i], D$y3[i]), top10 = m(function(y) { k <- which(D$draft == y); mean(D$y3[k[order(-p[k])[1:10]]]) }), big10 = m(function(y) { k <- which(D$draft == y); sum(D$ht[k[order(-p[k])[1:10]]] >= 81, na.rm = TRUE) }), err = mean(abs(p - D$t3)[i & D$nod == 0])) }
TESTS <- rbind(judge("Score", D0$p), judge("bScore", D0$p2), judge("Big board alone", D0$lb), judge("BPM+ alone", D0$bpm_aa)); DEC <- rbind(judge("Score, December", E0$p, E0), judge("With June board, December", E0$p2, E0)); k <- D0$nod == 0; DO <- mean(sapply(2016:2023, function(y) { i <- k & D0$draft == y; sp(-D0$pick[i], D0$y3[i]) })); TESTS <- rbind(TESTS, data.table(model = "Draft order", rank = DO, top10 = mean(sapply(2016:2023, function(y) { i <- which(k & D0$draft == y); mean(D0$y3[i[order(D0$pick[i])[1:10]]]) }))), fill = TRUE)
print(rbind(TESTS, DEC)[, lapply(.SD, function(x) if (is.numeric(x)) round(x, 3) else x)]); cat("real top tens had", mean(sapply(2016:2023, function(y) { k <- which(D0$draft == y); sum(D0$ht[k[order(-D0$y3[k])[1:10]]] >= 81, na.rm = TRUE) })), "players 6-9 or taller\n")

# ---- the best single stats on their own, for How it works: rank correlation with the outcome within a class, draftees of 2016 to 2023, full seasons. Close versions of one stat are shown once (picked from all 237, 1 Jan 2027)
D0[, stl_tov := (stl40 * min / 40 + 1) / (tov + 2)]; ONE <- c(bpm_aa = "BPM+", dbpm = "Defensive BPM", gs_cv = "Consistency from game to game", stocks_pf = "Steals and blocks per foul", stocks100 = "Steals and blocks per 100 possessions", career_ts = "Career true shooting", rim_pct = "FG% at the rim", ast_tov_sh_ht = "Assists per turnover, for his height", unrim_100 = "Unassisted baskets at the rim per 100", stl_tov = "Steals per turnover")
SOLO <- sapply(names(ONE), function(v) abs(mean(sapply(2016:2023, function(y) { i <- D0$draft == y & D0$nod == 0 & !is.na(D0[[v]]); sp(D0[[v]][i], D0$y3[i]) })))); SOLO <- sort(SOLO, decreasing = TRUE)

# ---- range and chances: what happened to the past picks with projections like his (held out, classes to 2022). Nobody is read off beyond the 99th percentile of past projections
# An undrafted player counts a quarter, as in the models
hist <- function(D, k) D[draft <= 2022 & (k == "p" | small == 0), .(p = get(k), y = t3, w = ifelse(small == 1, .125, ifelse(nod == 1, .25, 1)))]
odds <- function(H, p) { s <- glm(y >= STAR ~ p, quasibinomial, H, weights = w); b <- glm(y < BUST ~ p, quasibinomial, H, weights = w); r <- H$y - H$p; q <- pmin(quantile(H$p, .995), pmax(quantile(H$p, .01), p)); N <- data.table(p = q); wq <- function(x, w, u) { o <- order(x); x[o][which(cumsum(w[o]) >= u * sum(w))[1]] }; z <- t(sapply(q, function(v) { i <- order(abs(H$p - v))[1:100]; c(wq(r[i], H$w[i], .1), wq(r[i], H$w[i], .9)) }))
  data.table(star = round(100 * predict(s, N, type = "response")), bust = round(100 * predict(b, N, type = "response")), lo = round(pmax(REPL, p + z[, 1]), 1), hi = round(p + z[, 2], 1)) }
two <- function(D, H1, H2) { D[, c("star", "bust", "lo", "hi") := odds(H1, p)]; D[, c("star2", "bust2", "lo2", "hi2") := odds(H2, p2)]; D[, `:=`(score = sc(p), score2 = sc(p2))]; D }
two(PAST, hist(D0, "p"), hist(D0, "p2")); two(B, hist(E0, "p"), hist(E0, "p2"))
i <- match(key(PAST), key(TG)); PAST[, `:=`(y = TG$y[i], open = TG$open[i], nba_min = TG$minutes[i], pick = TG$pick[i])]
m <- match(key(E0), key(D0)); MISS <- mean(abs(scx(E0$p) - scx(D0$p[m])), na.rm = TRUE); MISS2 <- mean(abs(scx(E0$p2) - scx(D0$p2[m])), na.rm = TRUE)

# ---- into the site's file
pool <- PAST[!is.na(score) & min >= 100, score]; r2 <- function(x) round(x, 2)
why <- function(M, p) { lapply(seq_along(p), function(i) { v <- M[i, -1]; tot <- scx(p[i]); d <- tot - scx(p[i] - v); o <- order(-abs(d)); o <- head(o[abs(d[o]) >= .5], 7); o <- o[order(-d[o])]; lapply(o, function(k) list(label = GR[k], v = round(d[k], 1))) }) }
pack <- function(D, i) list(score = D$score[i], all_pct = round(100 * mean(pool < D$score[i])), r3 = r2(D$p[i]), star = D$star[i], bust = D$bust[i], lo = D$lo[i], hi = D$hi[i], score2 = D$score2[i], p2 = r2(D$p2[i]), star2 = D$star2[i], bust2 = D$bust2[i], lo2 = D$lo2[i], hi2 = D$hi2[i])
WP <- why(P1, PAST$p); WB <- why(N1, B$p); S <- OLDJS; DROP <- c("score", "all_pct", "r3", "r3o", "r3d", "why", "ar3", "ar3f", "star", "bust", "lo", "hi", "score2", "p2", "star2", "bust2", "lo2", "hi2", "board")   # everything this script writes, so a second run replaces it
S$p27 <- setNames(lapply(seq_len(nrow(B)), function(i) c(pack(B, i), list(why = WB[[i]]))), B$id)
kp <- paste(PAST$draft, PAST$pick); kt <- TG[, ifelse(group == "drafted", paste(draft, pick), "")]
S$past <- lapply(S$past, function(x) { x[names(x) %in% DROP | grepl("[.]1$", names(x))] <- NULL; k <- paste(x$draft, x$pick); i <- match(k, kp); j <- match(k, kt); if (!is.na(i)) x <- c(x, pack(PAST, i), list(why = WP[[i]], board = if (is.na(PAST$brank[i])) NA else PAST$brank[i])); x$ar3 <- if (!is.na(j) && TG$minutes[j] > 0) r2(TG$y[j]) else NA; x$ar3f <- !is.na(j) && TG$open[j]; x })
sdv <- apply(P1[PAST$min >= 100, -1], 2, sd); S$weights <- lapply(order(-sdv)[sdv[order(-sdv)] > 1e-6], function(k) list(k = GR[k], label = GR[k], b = r2(sdv[k])))
S$classes <- lapply(sort(unique(c(PAST$draft, THIS))), function(y) { D <- if (y == THIS) B else PAST[draft == y]; D <- D[order(-score)]; list(draft = y, n = nrow(D), top10 = round(mean(D$score[1:10]), 1), top30 = round(mean(D$score[1:30]), 1), n60 = sum(D$score >= 60), best = list(name = D$name[1], score = D$score[1])) })
S$meta[grepl("[.]1$", names(S$meta))] <- NULL; S$meta[c("anchors", "bust", "rho2", "dec", "dec2", "n_undrafted", "top", "r3_top", "r3_low", "per", "year_older", "bands", "tests", "early", "solo")] <- NULL; old <- PAST[draft <= 2021 & min >= 100]
S$meta <- c(S$meta[!names(S$meta) %in% c("r3_repl", "r3_good", "r3_good_pct", "r3_rho", "n_train", "target", "built")], list(built = format(Sys.time(), "%d %b %Y, %H:%M"), target = "rapm3", r3_repl = REPL, r3_good = STAR, bust = BUST, r3_good_pct = round(100 * mean(old$y >= STAR)), r3_rho = round(TESTS$rank[1], 2), rho2 = round(TESTS$rank[2], 2), dec = round(DEC$rank[1], 2), dec2 = round(DEC$rank[2], 2), n_train = D0[nod == 0, .N], n_undrafted = D0[nod == 1, .N], anchors = lapply(1:5, function(i) c(AN$p[i], AN$s[i])),
  bands = lapply(list(c(0, 35), c(35, 50), c(50, 60), c(60, 70), c(70, 100)), function(b) list(lo = b[1], hi = b[2])), solo = lapply(names(SOLO), function(v) list(name = ONE[[v]], rank = round(SOLO[[v]], 2))), early = list(miss = round(MISS, 1), miss2 = round(MISS2, 1)), tests = lapply(seq_len(nrow(TESTS)), function(i) list(name = TESTS$model[i], rank = round(TESTS$rank[i], 2), top10 = round(TESTS$top10[i], 2), all = round(TESTS$all_r[i], 2)))))
if (nrow(B) < 100 || anyNA(B$score) || anyNA(PAST[min >= 100, score])) stop("Some players came out without a Score. site/score.js was left as it was.")
writeLines(paste0("window.SCORE = ", toJSON(S, auto_unbox = TRUE, na = "null", null = "null", digits = NA), ";"), "site/score.js", useBytes = TRUE)
keep <- c("draft", "pick", "name", "p", "p2", "y", "min", "score", "star", "bust", "lo", "hi", "score2", "star2", "bust2", "lo2", "hi2"); B[, `:=`(pick = brank, y = NA_real_)]; out <- rbind(PAST[, ..keep], B[, ..keep]); out[, `:=`(p = r2(p), p2 = r2(p2))]; fwrite(out[order(draft, -score)], "data/models/score_past.csv", na = "NA")
cat("Wrote the Scores into site/score.js:", nrow(PAST), "past picks,", nrow(B), "prospects | December v full season: typical change", round(MISS, 1), "points, with board", round(MISS2, 1), "\n"); print(B[order(-score2)][1:8, .(name, score, star, bust, lo, hi, score2, star2, bust2, lo2, hi2)]); print(S$weights |> sapply(function(w) paste(w$label, w$b)))
