# darko_score.R: the Score on the site (PRELIMINARY, 30 Dec 2026). Runs after R/score_model.R and puts its numbers into site/score.js; also data/models/darko_score_prelim.csv
#   score   stats, age and size only: average of five models of best-three-year DARKO DPM (ridge on base + shooting stats, ridge on every reliable stat, curve-fitting kernel models on both, ridge on eight main stats)
#   score2  the same stats plus the pre-draft big board (ESPN's own ranks for past classes, data/scouting/; the site's big board this year): average of three ridges
# Past picks are scored by models that never saw their class. Target: R/models/darko3.R. Tests: R/models/darko_lab.R.
source("R/models/darko_lab.R"); suppressPackageStartupMessages({ library(jsonlite); library(parallel) }); F6 <- c("bpm_aa", "dbpm", "age", "mpg", "ht", "usg"); base <- c("bpm_aa", "bpm", "dbpm", "obpm", "age", "mpg", "ht", "usg", "tpar", "ft_pct")
# big-man skill (1 Jan 2027): passing and baskets he makes for himself, against the average tall college draftee, counted from 6-8 up and growing to 7-1. Past bigs who lived on dunks and assisted baskets fell short of their
# Score; those who could pass and create beat it. Held-out classes: rank .479 -> .487, December .381 -> .402, error on 6-10+ 1.35 -> 1.30, and better on 2013-2015, which the idea did not come from. Capping or dropping height, steals and fouls, weight, and age x production did not help
tallref <- sapply(c("ast_pct", "unast_pct"), function(v) { x <- CF[draft <= 2025 & ht >= 81][[v]]; c(mean(x, na.rm = TRUE), sd(x, na.rm = TRUE)) })
bigskill <- function(D) { z <- function(v) { x <- (D[[v]] - tallref[1, v]) / tallref[2, v]; x[is.na(x)] <- 0; pmax(-3, pmin(3, x)) * D$min / (D$min + 250) }; D[, big_skill := pmin(pmax(0, fcoalesce(ht, 78) - 79) / 3, 2) * (z("ast_pct") + z("unast_pct")) / 1.5][] }
bigskill(CF); bigskill(CE); bigskill(D0); WIDE <- c(WIDE, "big_skill"); CORE <- c(CORE, "big_skill"); base <- c(base, "big_skill")
SH <- unique(c(base, intersect(DIC[group == "Shooting", column], WIDE)))
C1 <- list(list(SH, L_ridge()), list(WIDE, L_ridge()), list(WIDE, L_kern(c(.25, .5, 1), c(10, 30, 100))), list(CORE, L_ridge(0, F6)), list(SH, L_kern(c(.25, .5, 1), c(10, 30, 100))))
C2 <- list(list(c(SH, "lb"), L_ridge(0, "lb")), list(c(WIDE, "lb"), L_ridge(0, "lb")), list(c(CORE, "lb"), L_ridge(0, c(F6, "lb"))))
AN <- data.table(p = c(-2.5, -.5, 1, 2.5, 4), s = c(0, 50, 75, 90, 100)); scx <- function(p) approx(AN$p, AN$s, p, rule = 2)$y; sc <- function(p) round(scx(p), 1)   # fixed anchors: DPM -> Score
STAR <- 2; BUST <- -1
# what the models learn (31 Dec 2026): half a pick's rating, half his place in his own draft class on the same scale. Better than the rating alone on unseen classes: Score .482 v .467, with board .512 v .502, and smaller errors
half <- function(D) { q <- ave(D$t3, D$draft, FUN = function(t) qnorm(rank(t) / (length(t) + 1))); (D$t3 + mean(D$t3) + sd(D$t3) * q) / 2 }

# ---- the big board. Not on it = 110th
nm2 <- function(x) { x <- tolower(iconv(enc2utf8(x), "UTF-8", "ASCII//TRANSLIT")); x <- gsub("[^a-z ]", "", x); x <- gsub("\\b(jr|sr|ii|iii|iv)\\b", "", x); gsub("\\s+", " ", trimws(x)) }
BD <- rbindlist(lapply(2016:2026, function(y) as.data.table(fromJSON(sprintf("data/scouting/board_%d.json", y)))[, .(draft = y, name, id = as.character(id), rank = as.numeric(rank))]))
lb <- function(k) { k[is.na(k) | k <= 0 | k > 110] <- 110; -log(k) }
info <- fread("data/prospects_out.csv", colClasses = list(character = "id"))
CF[, brank := as.numeric(BD$rank[fcoalesce(match(paste(draft, nm2(name)), paste(BD$draft, nm2(BD$name))), match(key(CF), key(BD)))])][draft == THIS, brank := info$rank[match(id, info$id)]][, lb := lb(brank)]; CE[, lb := CF$lb[match(key(CE), key(CF))]]
D0[, lb := CF$lb[match(key(D0), key(CF))]]
tgt <- function(D) { i <- match(key(D), key(T3)); D[, `:=`(y3 = T3$y[i], t3 = T3$t[i], tw = T3$tw[i], pick = T3$pick[i])]; D[draft <= 2025 & min >= 100 & !is.na(age) & !is.na(t3)] }
E0 <- tgt(copy(CE))

# ---- what moved a projection: each family of stats set to the average draftee's, one family at a time
stem <- function(v) { b <- sub("_(age|ht|sh|aa)$", "", v); ifelse(b %in% DIC$column, b, v) }
fam <- function(v) { g <- DIC$group[match(stem(v), DIC$column)]; fcase(v == "lb", "Big board", v == "big_skill", "Big-man skill", v == "age" | grepl("_x_young$|^age_|^is_fr$", v), "Age", v == "ht", "Height", stem(v) %in% c("bpm", "est_bpm", "career_est_bpm", "est_bpm_career", "gs_avg", "obpm", "bpm_x_sos") | v == "bpm_aa", "Overall production (BPM)", v == "dbpm" | g == "Defence and activity" | v %in% c("athletic", "three_d"), "Defence and rebounding",
  g %in% c("Shooting") | v %in% c("tpar", "ts", "efg", "shoot_idx"), "Shooting", g == "Scoring" | v %in% c("usg", "usg_x_ts"), "Scoring and usage", g == "Playmaking" | v %in% c("feel", "pass_shoot_dribble"), "Playmaking", g == "Minutes load", "Minutes", default = "Schedule, form and other") }
GR <- c("Overall production (BPM)", "Defence and rebounding", "Shooting", "Scoring and usage", "Playmaking", "Big-man skill", "Age", "Height", "Minutes", "Schedule, form and other", "Big board")
one <- function(tr, N, k) { pr <- make_prep(tr, k[[1]], den, kk); set.seed(1); f <- k[[2]](pr$X(tr), half(tr), tr$tw, tr$draft); X <- pr$X(N); g <- fam(colnames(X)); p <- f(X); cbind(p, sapply(GR, function(h) { if (!any(g == h)) return(rep(0, nrow(X))); Z <- X; Z[, g == h] <- 0; p - f(Z) })) }
PAST <- CF[draft < THIS & min >= 1 & !is.na(age)]; B <- CF[draft == THIS & min >= 1 & !is.na(age)]
J <- c(lapply(2016:2026, function(y) list("full", y)), lapply(2016:2025, function(y) list("dec", y)), list(list("nowE", 0), list("nowF", 0))); J <- unlist(lapply(J, function(j) c(lapply(1:5, function(k) c(j, 1, k)), lapply(1:3, function(k) c(j, 2, k)))), recursive = FALSE)
pick_job <- function(j) { k <- (if (j[[3]] == 1) C1 else C2)[[j[[4]]]]; y <- j[[2]]; switch(j[[1]], full = one(D0[draft != y], PAST[draft == y], k), dec = one(E0[draft != y], E0[draft == y], k), nowE = one(E0, B, k), nowF = one(D0, B, k)) }
cl <- makeCluster(max(2, detectCores() - 2)); clusterExport(cl, setdiff(ls(), c("cl", "J"))); invisible(clusterEvalQ(cl, suppressPackageStartupMessages({ library(data.table); library(glmnet); setDTthreads(1) }))); O <- parLapplyLB(cl, J[order(sapply(J, function(j) -(j[[3]] == 1 && j[[4]] %in% c(3, 5))))], function(j) list(j, pick_job(j))); stopCluster(cl)
grab <- function(what, y, s) { L <- Filter(function(o) o[[1]][[1]] == what && o[[1]][[2]] == y && o[[1]][[3]] == s, O); Reduce(`+`, lapply(L, `[[`, 2)) / length(L) }
fill <- function(D, what, s) { M <- matrix(NA_real_, nrow(D), length(GR) + 1); for (y in unique(D$draft)) M[D$draft == y, ] <- grab(what, y, s); M }
P1 <- fill(PAST, "full", 1); P2 <- fill(PAST, "full", 2); PAST[, `:=`(p = P1[, 1], p2 = P2[, 1])]; E0[, `:=`(p = fill(E0, "dec", 1)[, 1], p2 = fill(E0, "dec", 2)[, 1])]
OLDJS <- fromJSON(sub("^window\\.SCORE = (.*);\\s*$", "\\1", paste(readLines("site/score.js", warn = FALSE), collapse = "")), simplifyVector = FALSE); through <- as.Date(OLDJS$meta$through)
LEFT <- max(0, min(1, as.numeric(as.Date("2027-04-05") - through) / as.numeric(as.Date("2027-04-05") - as.Date("2026-12-23"))))   # December model now, full-season model by April
N1 <- LEFT * grab("nowE", 0, 1) + (1 - LEFT) * grab("nowF", 0, 1); N2 <- LEFT * grab("nowE", 0, 2) + (1 - LEFT) * grab("nowF", 0, 2); B[, `:=`(p = N1[, 1], p2 = N2[, 1])]

# ---- how it does on classes it never saw
i <- match(key(D0), key(PAST)); D0[, `:=`(p = PAST$p[i], p2 = PAST$p2[i])]
TESTS <- rbind(judge("Score", D0$p), judge("bScore", D0$p2), judge("Draft order", -log(D0$pick)), judge("Big board alone", D0$lb), judge("Age-adjusted BPM alone", D0$bpm_aa)); DEC <- rbind(judge("Score, December", E0$p, E0), judge("With June board, December", E0$p2, E0)); print(rbind(TESTS, DEC)[, 1:6])

# ---- range and chances: what happened to the past picks with projections like his (held out, classes to 2022). Nobody is read off beyond the 99th percentile of past projections
hist <- function(D, k) { h <- D[draft <= 2022, .(p = get(k), y = t3)]; h }
odds <- function(H, p) { s <- glm(y >= STAR ~ p, binomial, H); b <- glm(y < BUST ~ p, binomial, H); r <- H$y - H$p; q <- pmin(quantile(H$p, .99), pmax(quantile(H$p, .01), p)); N <- data.table(p = q); z <- t(sapply(q, function(v) quantile(r[order(abs(H$p - v))[1:80]], c(.1, .9))))
  data.table(star = round(100 * predict(s, N, type = "response")), bust = round(100 * predict(b, N, type = "response")), lo = round(p + z[, 1], 1), hi = round(p + z[, 2], 1)) }
two <- function(D, H1, H2) { D[, c("star", "bust", "lo", "hi") := odds(H1, p)]; D[, c("star2", "bust2", "lo2", "hi2") := odds(H2, p2)]; D[, `:=`(score = sc(p), score2 = sc(p2))]; D }
two(PAST, hist(D0, "p"), hist(D0, "p2")); two(B, hist(E0, "p"), hist(E0, "p2"))
i <- match(key(PAST), key(T3)); PAST[, `:=`(y = T3$y[i], open = T3$open[i], nba_min = T3$minutes[i], pick = T3$pick[i])]
m <- match(key(E0), key(D0)); MISS <- mean(abs(scx(E0$p) - scx(D0$p[m])), na.rm = TRUE); MISS2 <- mean(abs(scx(E0$p2) - scx(D0$p2[m])), na.rm = TRUE)

# ---- into the site's file
pool <- PAST[!is.na(score) & min >= 100, score]; r2 <- function(x) round(x, 2)
why <- function(M, p) { lapply(seq_along(p), function(i) { v <- M[i, -1]; tot <- scx(p[i]); d <- tot - scx(p[i] - v); o <- order(-abs(d)); o <- head(o[abs(d[o]) >= .5], 7); o <- o[order(-d[o])]; lapply(o, function(k) list(label = GR[k], v = round(d[k], 1))) }) }
pack <- function(D, i) list(score = D$score[i], all_pct = round(100 * mean(pool < D$score[i])), r3 = r2(D$p[i]), star = D$star[i], bust = D$bust[i], lo = D$lo[i], hi = D$hi[i], score2 = D$score2[i], p2 = r2(D$p2[i]), star2 = D$star2[i], bust2 = D$bust2[i], lo2 = D$lo2[i], hi2 = D$hi2[i])
WP <- why(P1, PAST$p); WB <- why(N1, B$p); S <- OLDJS; DROP <- c("score", "all_pct", "r3", "r3o", "r3d", "why", "ar3", "ar3f", "star", "bust", "lo", "hi", "score2", "p2", "star2", "bust2", "lo2", "hi2", "board")   # everything this script writes, so a second run replaces it
S$p27 <- setNames(lapply(seq_len(nrow(B)), function(i) c(pack(B, i), list(why = WB[[i]]))), B$id)
kp <- paste(PAST$draft, PAST$pick); kt <- paste(T3$draft, T3$pick)
S$past <- lapply(S$past, function(x) { x[names(x) %in% DROP | grepl("[.]1$", names(x))] <- NULL; k <- paste(x$draft, x$pick); i <- match(k, kp); j <- match(k, kt); if (!is.na(i)) x <- c(x, pack(PAST, i), list(why = WP[[i]], board = if (is.na(PAST$brank[i])) NA else PAST$brank[i])); x$ar3 <- if (!is.na(j) && T3$minutes[j] > 0) r2(T3$y[j]) else NA; x$ar3f <- !is.na(j) && T3$open[j]; x })
sdv <- apply(P1[PAST$min >= 100, -1], 2, sd); S$weights <- lapply(order(-sdv)[sdv[order(-sdv)] > 1e-6], function(k) list(k = GR[k], label = GR[k], b = r2(sdv[k])))
S$classes <- lapply(sort(unique(c(PAST$draft, THIS))), function(y) { D <- if (y == THIS) B else PAST[draft == y]; D <- D[order(-score)]; list(draft = y, n = nrow(D), top10 = round(mean(D$score[1:10]), 1), top30 = round(mean(D$score[1:30]), 1), n60 = sum(D$score >= 60), best = list(name = D$name[1], score = D$score[1])) })
S$meta[c("top", "r3_top", "r3_low", "per", "year_older", "bands", "tests", "early")] <- NULL; old <- PAST[draft <= 2021 & min >= 100]
S$meta <- c(S$meta[!names(S$meta) %in% c("r3_repl", "r3_good", "r3_good_pct", "r3_rho", "n_train", "target", "built")], list(built = format(Sys.time(), "%d %b %Y, %H:%M"), target = "dpm", r3_repl = -2, r3_good = STAR, bust = BUST, r3_good_pct = round(100 * mean(old$y >= STAR)), r3_rho = TESTS$rank[1], rho2 = TESTS$rank[2], dec = DEC$rank[1], dec2 = DEC$rank[2], n_train = nrow(D0), anchors = lapply(1:5, function(i) c(AN$p[i], AN$s[i])),
  bands = lapply(list(c(0, 35), c(35, 50), c(50, 60), c(60, 70), c(70, 100)), function(b) list(lo = b[1], hi = b[2])), early = list(miss = round(MISS, 1), miss2 = round(MISS2, 1)), tests = lapply(seq_len(nrow(TESTS)), function(i) list(name = TESTS$model[i], rank = round(TESTS$rank[i], 2), top10 = TESTS$top10[i]))))
if (nrow(B) < 100 || anyNA(B$score) || anyNA(PAST[min >= 100, score])) stop("Some players came out without a Score. site/score.js was left as it was.")
writeLines(paste0("window.SCORE = ", toJSON(S, auto_unbox = TRUE, na = "null", null = "null", digits = NA), ";"), "site/score.js", useBytes = TRUE)
keep <- c("draft", "pick", "name", "p", "p2", "y", "min", "score", "star", "bust", "lo", "hi", "score2", "star2", "bust2", "lo2", "hi2"); B[, `:=`(pick = brank, y = NA_real_)]; out <- rbind(PAST[, ..keep], B[, ..keep]); out[, `:=`(p = r2(p), p2 = r2(p2))]; fwrite(out[order(draft, -score)], "data/models/darko_score_prelim.csv", na = "NA")
cat("Wrote DARKO Scores into site/score.js:", nrow(PAST), "past picks,", nrow(B), "prospects | December v full season: typical change", round(MISS, 1), "points, with board", round(MISS2, 1), "\n"); print(B[order(-score2)][1:8, .(name, score, star, bust, lo, hi, score2, star2, bust2, lo2, hi2)]); print(S$weights |> sapply(function(w) paste(w$label, w$b)))
