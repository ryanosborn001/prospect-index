# darko_lab.R: shared setup for the DARKO Score tests. Every result is on draft classes the model never saw.
suppressPackageStartupMessages(source("R/models/data.R"))
OLDER <- Sys.getenv("PI_OLDER") == "1"   # 1 adds the 2013-2015 classes. Off: they did not improve held-out predictions (30 Dec 2026)
if (OLDER) { CF <- ready("data/models/college_features_long.csv"); CE <- ready("data/models/college_features_long_early.csv") }
T3 <- fread("data/models/darko3_targets_long.csv", colClasses = list(character = c("id", "nba_id")))
key <- function(D) paste(D$draft, D$id)
addrapm <- function(D) { F <- fread("data/models/college_rapm.csv"); m <- match(paste(D$id, D$season), paste(F$id, F$season)); D[, `:=`(crapm = F$total[m], crapm_o = F$o[m], crapm_d = F$d[m])]
  P <- rbindlist(lapply(2016:2027, function(y) fread(sprintf("data/netpts_%d.csv", y), colClasses = list(character = c("id", "tm")))[, .yr := y]), fill = TRUE); m <- match(paste(D$id, D$season), paste(P$id, P$.yr)); D[, `:=`(net = P$net[m], onet = P$onet[m], dnet = P$dnet[m])]
  D[, `:=`(crapm_aa = crapm + .6 * growth(age), net_aa = net + .6 * growth(age))]; D }
CF <- addrapm(CF); i <- match(key(CF), key(T3)); CF[, `:=`(y3 = T3$y[i], t3 = T3$t[i], tw = T3$tw[i], pick = T3$pick[i], pname = T3$name[i])]
SC <- fread("data/scores.csv"); i <- match(paste(CF$draft, CF$pick), paste(SC$draft, SC$pick)); CF[, `:=`(old = SC$r3[i], oldscore = SC$score[i])]
D0 <- CF[draft <= 2025 & min >= 100 & !is.na(age) & !is.na(t3)]
XTRA <- c("crapm", "crapm_o", "crapm_d", "net", "onet", "dnet", "crapm_aa", "net_aa"); for (v in c("crapm", "crapm_o", "crapm_d", "net", "onet", "dnet", "crapm_aa", "net_aa")) den[v] <- "min"; if (is.null(kk[["min"]]) || is.na(kk["min"])) kk["min"] <- 250
ALL <- unique(c(VARS, XTRA)); WIDE2 <- unique(c(WIDE, XTRA))
# learners: X, y, w, fold ids -> function(X)
L_ridge <- function(alpha = 0, free = character()) { force(alpha); force(free); function(X, y, w, d) { pf <- ifelse(colnames(X) %in% free, 0, 1); if (all(pf == 0)) { b <- lm.wfit(cbind(1, X), y, w)$coefficients; b[is.na(b)] <- 0 } else b <- as.numeric(coef(cv.glmnet(X, y, weights = w, alpha = alpha, foldid = fold_id(d), standardize = FALSE, penalty.factor = pf), s = "lambda.min"))
  g <- function(N) as.numeric(cbind(1, N) %*% b); attr(g, "coef") <- setNames(b[-1], colnames(X)); g } }
L_kern <- function(gs = c(.25, .5, 1, 2), ls = c(3, 10, 30, 100)) { force(gs); force(ls); function(X, y, w, d) { p <- ncol(X); K0 <- as.matrix(dist(X))^2 / p; best <- c(Inf, NA, NA); mu <- weighted.mean(y, w)
  slv <- function(K, y, w, l) solve(K + diag(l / pmax(w, .05), length(y)), y - mu)
  for (g in gs) { K <- exp(-g * K0 / 2); for (l in ls / 10) { e <- 0; for (f in unique(d)) { i <- d != f; e <- e + sum(w[!i] * (y[!i] - mu - K[!i, i] %*% slv(K[i, i], y[i], w[i], l))^2) }; if (e < best[1]) best <- c(e, g, l) } }
  a <- slv(exp(-best[2] * K0 / 2), y, w, best[3]); function(N) { D2 <- outer(rowSums(N^2), rowSums(X^2), "+") - 2 * N %*% t(X); mu + as.numeric(exp(-best[2] * pmax(D2, 0) / p / 2) %*% a) } } }
# boosted one-split trees with column sampling: finds thresholds and curves
L_boost <- function(rounds = 250, eta = .05, minw = 25, cols = .3) function(X, y, w, d) { set.seed(1); n <- nrow(X); O <- apply(X, 2, order); mu <- weighted.mean(y, w); r <- y - mu; tr <- matrix(0, rounds, 4); sX <- sapply(seq_len(ncol(X)), function(j) X[O[, j], j])
  WO <- matrix(w[O], n); CW <- apply(WO, 2, cumsum); tot <- sum(w); ok <- CW >= minw & (tot - CW) >= minw & rbind(sX[-1, , drop = FALSE] > sX[-n, , drop = FALSE], FALSE)
  for (b in 1:rounds) { cs <- sample(ncol(X), ceiling(cols * ncol(X))); CR <- apply(matrix((w * r)[O[, cs]], n), 2, cumsum); sr <- sum(w * r); G <- CR^2 / (CW[, cs] + 5) + (sr - CR)^2 / (tot - CW[, cs] + 5); G[!ok[, cs]] <- -Inf; k <- which.max(G); q <- (k - 1) %% n + 1; jj <- (k - 1) %/% n + 1; j <- cs[jj]
    lv <- eta * CR[q, jj] / (CW[q, j] + 5); rv <- eta * (sr - CR[q, jj]) / (tot - CW[q, j] + 5); th <- (sX[q, j] + sX[q + 1, j]) / 2; tr[b, ] <- c(j, th, lv, rv); r <- r - ifelse(X[, j] <= th, lv, rv) }
  function(N) { p <- rep(mu, nrow(N)); for (b in 1:rounds) p <- p + ifelse(N[, tr[b, 1]] <= tr[b, 2], tr[b, 3], tr[b, 4]); p } }
L_two <- function() function(X, y, w, d) { made <- as.integer(y > -1); a <- cv.glmnet(X, made, weights = w, family = "binomial", alpha = 0, foldid = fold_id(d), standardize = FALSE); i <- made == 1; b <- L_ridge()(X[i, ], y[i], w[i], d[i]); lo <- weighted.mean(y[!i], w[!i]); function(N) { p <- as.numeric(predict(a, N, s = "lambda.min", type = "response")); p * b(N) + (1 - p) * lo } }
run <- function(D, vars, learner, train = function(dr, cy) dr != cy, classes = sort(unique(D$draft)), y = "t3") { p <- rep(NA_real_, nrow(D)); for (cy in classes) { i <- which(D$draft == cy); tr <- D[train(draft, cy)]; if (uniqueN(tr$draft) < 3) next; pr <- make_prep(tr, vars, den, kk); set.seed(1); f <- learner(pr$X(tr), tr[[y]], tr$tw, tr$draft); p[i] <- f(pr$X(D[i])) }; p }
TEST <- 2016:2023   # classes with three or more seasons played
judge <- function(name, p, D = D0, yrs = TEST) { i <- which(D$draft %in% yrs & !is.na(p)); D <- D[i]; p <- p[i]; cl <- split(seq_along(p), D$draft); data.table(model = name, rank = round(mean(sapply(cl, function(i) sp(p[i], D$y3[i]))), 3), r = round(cor(p, D$y3), 3), rmse = round(sqrt(mean((p - D$t3)^2)), 3),
  top10 = round(mean(sapply(cl, function(i) mean(D$y3[i][order(-p[i])[1:10]]))), 2), hit5 = round(mean(sapply(cl, function(i) length(intersect(order(-p[i])[1:10], order(-D$y3[i])[1:5])))), 2), r24_25 = NA_real_) }
# run many candidates at once, one task per candidate and held-out class. cand: named list of list(vars, learner, y)
RT <- fread("data/models/rapm3_targets.csv", colClasses = list(character = "id")); i <- match(key(D0), key(RT)); D0[, rp := as.numeric(RT$total_filled_pace)[i]][is.na(rp), rp := as.numeric(RT$total_filled)[i][is.na(D0$rp)]]
o <- D0$draft <= 2022; D0[, rpd := mean(t3[o]) + (rp - mean(rp[o], na.rm = TRUE)) / sd(rp[o], na.rm = TRUE) * sd(t3[o])]; D0[, mix := (t3 + rpd) / 2]   # peak three-year RAPM on DARKO's scale: no draft slot, no box score in it
runs <- function(cand, D = D0, classes = sort(unique(D$draft)), train = "other") { library(parallel); G <- CJ(k = seq_along(cand), cy = classes)[sample(.N)]; cl <- makeCluster(max(2, detectCores() - 2)); on.exit(stopCluster(cl))
  clusterExport(cl, c("cand", "D", "G", "train"), environment()); clusterExport(cl, c("make_prep", "W", "THIS", "den", "kk", "fold_id", grep("^L_", ls(globalenv()), value = TRUE)), globalenv()); clusterEvalQ(cl, suppressPackageStartupMessages({ library(data.table); library(glmnet); setDTthreads(1) }))
  o <- parLapplyLB(cl, seq_len(nrow(G)), function(g) { k <- cand[[G$k[g]]]; cy <- G$cy[g]; tr <- D[if (train == "other") draft != cy else draft < cy]; if (uniqueN(tr$draft) < 3) return(NULL); vs <- k[[1]]; pr <- make_prep(tr, vs, den, kk); set.seed(1); f <- k[[2]](pr$X(tr), tr[[if (is.null(k$y)) "t3" else k$y]], tr$tw, tr$draft); list(k = G$k[g], i = which(D$draft == cy), p = f(pr$X(D[draft == cy]))) })
  P <- lapply(cand, function(x) rep(NA_real_, nrow(D))); for (z in o) if (!is.null(z)) P[[z$k]][z$i] <- z$p; P }
board <- function(P, D = D0) { R <- rbindlist(lapply(names(P), function(n) { a <- judge(n, P[[n]], D); a[, r24_25 := judge(n, P[[n]], D, 2024:2025)$rank]; i <- D$draft %in% TEST & !is.na(P[[n]]); a[, vs_rapm := round(mean(sapply(split(which(i), D$draft[i]), function(j) sp(P[[n]][j], D$rp[j]))), 3)]; a })); R[order(-rank)] }
