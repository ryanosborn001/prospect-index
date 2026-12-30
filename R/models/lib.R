# lib.R: shared testing code for the prospect models. Every number it reports comes from draft classes the model never saw
# (leave one class out; tuning is done inside the remaining classes only).
suppressPackageStartupMessages({ library(data.table); library(glmnet) })
THIS <- 2027
W <- function(d) pmin(1, (2026.7 - d) / 5)            # young careers count less
seasons_in <- function(d) pmin(5, THIS - d)
sp <- function(a, b) if (sd(a) < 1e-9) 0 else cor(a, b, method = "spearman")

# inputs for one fold: shrink each rate towards the training mean by its sample, fill gaps, standardize. den: named vector, stat -> denominator column; k: half-weight sample
make_prep <- function(tr, vars, den = character(), k = numeric()) {
  shrink <- function(D, v) { x <- as.numeric(D[[v]]); dn <- den[v]; if (is.na(dn) || !dn %in% names(D)) return(list(x = x, r = rep(1, length(x)))); n <- as.numeric(D[[dn]]); n[is.na(n)] <- 0; kk <- k[[dn]]; list(x = x, r = n / (n + kk)) }
  P <- lapply(vars, function(v) { s <- shrink(tr, v); w <- s$r * W(tr$draft); ok <- !is.na(s$x); mu <- if (any(ok) && sum(w[ok]) > 0) weighted.mean(s$x[ok], w[ok]) else 0
    x <- ifelse(ok, mu + (s$x - mu) * s$r, mu); list(mu = mu, m = mean(x), s = max(sd(x), 1e-9)) }); names(P) <- vars
  list(X = function(D) { M <- sapply(vars, function(v) { s <- shrink(D, v); p <- P[[v]]; x <- ifelse(is.na(s$x), p$mu, p$mu + (s$x - p$mu) * s$r); pmax(-4, pmin(4, (x - p$m) / p$s)) }); if (is.null(dim(M))) M <- matrix(M, nrow(D), dimnames = list(NULL, vars)); M }, P = P)
}
fold_id <- function(d) as.integer(factor(d))
# ---- learners: fit(X, y, w, draft) -> function(X). Every learner gets seasons-so-far as an unpenalized extra column, set to 5 when predicting
enet <- function(alpha = 0, free = character(), rule = "lambda.min") function(X, y, w, d) {
  Z <- cbind(X, exp = seasons_in(d)); pf <- ifelse(colnames(Z) %in% c("exp", free), 0, 1); if (all(pf == 0)) { f <- lm.wfit(cbind(1, Z), y, w); b <- f$coefficients; b[is.na(b)] <- 0; g <- function(N) as.numeric(cbind(1, N, 5) %*% b); attr(g, "coef") <- setNames(b[-1], colnames(Z)); return(g) }
  f <- cv.glmnet(Z, y, weights = w, alpha = alpha, foldid = fold_id(d), standardize = FALSE, penalty.factor = pf); b <- as.numeric(coef(f, s = rule)); g <- function(N) as.numeric(cbind(1, N, 5) %*% b); attr(g, "coef") <- setNames(b[-1], colnames(Z)); g }
forest <- function(mtry_frac = .33, node = 15, trees = 400) function(X, y, w, d) { Z <- data.frame(X, exp = seasons_in(d), y = y)
  f <- ranger::ranger(y ~ ., Z, num.trees = trees, mtry = max(1, floor(mtry_frac * ncol(X))), min.node.size = node, case.weights = w, seed = 1, num.threads = 3); function(N) predict(f, data.frame(N, exp = 5), num.threads = 3)$predictions }
boost <- function(eta = .03, depth = 2, rounds = 200, mcw = 15) function(X, y, w, d) { m <- xgboost::xgb.DMatrix(cbind(X, exp = seasons_in(d)), label = y, weight = w)
  f <- xgboost::xgb.train(list(eta = eta, max_depth = depth, subsample = .7, colsample_bytree = .4, min_child_weight = mcw, lambda = 5, nthread = 3, objective = "reg:squarederror", seed = 1), m, rounds); function(N) predict(f, cbind(N, exp = 5)) }
nearest <- function(k = 25) function(X, y, w, d) { h <- abs(apply(X, 2, function(x) cov.wt(cbind(x, y), w, cor = TRUE)$cor[1, 2])); h[is.na(h)] <- 0; mu <- weighted.mean(y, w)
  function(N) apply(N, 1, function(z) { q <- colSums((t(X) - z)^2 * h); i <- order(q)[1:k]; u <- w[i] / (q[i] + median(q) * .1); sum(u * y[i]) / sum(u) }) }
# made it or not, then how good if he did
hurdle <- function(alpha = 0) function(X, y, w, d) { low <- min(y); made <- as.integer(y > low + 1e-9); Z <- cbind(X, exp = seasons_in(d)); if (min(table(made)) < 20) return(enet(alpha)(X, y, w, d))
  a <- cv.glmnet(Z, made, weights = w, family = "binomial", alpha = alpha, foldid = fold_id(d), standardize = FALSE); i <- made == 1; b <- enet(alpha)(X[i, , drop = FALSE], y[i], w[i], d[i])
  function(N) { p <- as.numeric(predict(a, cbind(N, exp = 5), s = "lambda.min", type = "response")); p * b(N) + (1 - p) * low } }
blend <- function(...) { L <- list(...); function(X, y, w, d) { F <- lapply(L, function(l) l(X, y, w, d)); function(N) rowMeans(sapply(F, function(f) f(N))) } }

# ---- held-out predictions for one target
loco <- function(D, y, vars, learner, den = character(), k = numeric(), ht_keep = 1) {
  p <- rep(NA_real_, nrow(D)); for (cy in sort(unique(D$draft))) { i <- D$draft == cy; tr <- D[!i]; pr <- make_prep(tr, vars, den, k); set.seed(1); f <- learner(pr$X(tr), y[!i], W(tr$draft), tr$draft)
    N <- pr$X(D[i]); if (ht_keep < 1 && "ht" %in% vars) N[, "ht"] <- N[, "ht"] * ht_keep; p[i] <- f(N) }; p }
score <- function(D, y, p, B = 0) { w <- W(D$draft); cl <- split(seq_along(p), D$draft); rk <- sapply(cl, function(i) sp(p[i], y[i])); nw <- sapply(cl, function(i) mean(w[i]))
  o <- list(rank = weighted.mean(rk, nw), r = cov.wt(cbind(p, y), w, cor = TRUE)$cor[1, 2], rmse = sqrt(weighted.mean((y - p)^2, w)), r2 = 1 - sum(w * (y - p)^2) / sum(w * (y - weighted.mean(y, w))^2), top10 = mean(sapply(cl, function(i) mean(y[i][order(-p[i])[1:10]]))))
  o }
# chance that a beats b, resampling players within class
better <- function(D, y, a, b, B = 400) { set.seed(7); cl <- split(seq_along(a), D$draft); nw <- sapply(cl, function(i) mean(W(D$draft[i]))); z <- replicate(B, { g <- sapply(cl, function(i) { j <- sample(i, replace = TRUE); sp(a[j], y[j]) - sp(b[j], y[j]) }); weighted.mean(g, nw) }); c(gain = mean(z), se = sd(z), p = mean(z > 0)) }
