# intl_score.R: the Score for overseas players -> site/intlscore.js. Checked on past overseas picks, from their home-league and European games in the draft season (py/intl_past.py)
# The model learns from drafted college players, using only stats that mean the same thing in both places; overseas picks then check it and set its level.
suppressPackageStartupMessages({ library(data.table); library(glmnet); library(jsonlite) }); options(digits = 4); set.seed(1)
# What it predicts, like the Score: peak three-year NBA RAPM (R/models/peak_rapm.R)
PK <- fread("data/models/peak_rapm.csv", colClasses = list(character = c("id", "nba_id")), encoding = "UTF-8"); T3 <- PK[group == "drafted"][, name := NULL]; REPL <- -2.7
C <- rbindlist(lapply(2013:2025, function(y) fread(sprintf("data/features_%d.csv", y), colClasses = list(character = c("id", "tm")))[, draft := y]), fill = TRUE); B <- rbindlist(lapply(2013:2025, function(y) as.data.table(fromJSON(sprintf("data/draft_%d.json", y))$picks)[college == TRUE, .(draft = y, id = as.character(id), dob, ht)])); T3 <- merge(T3, B, by = c("id", "draft"))
C <- merge(C, T3[, .(id, draft, pick, t, tw, dob, ht)], by = c("id", "draft"))[min >= 200 & !is.na(t)]
born <- function(d) { d <- as.Date(as.character(d)); as.numeric(format(d, "%Y")) + (as.numeric(format(d, "%j")) - 1) / 365.25 }
C[, age := draft + .48 - born(dob)]; C <- C[!is.na(age) & !is.na(ht)]
pad <- function(m, n, p, k) (m + k * p) / (n + k)
C[, `:=`(ftp = pad(ft_pct / 100 * fta, fta, .72, 40), tpp = pad(tp_pct / 100 * tpa, tpa, .34, 100), tsa = pad(ts * min, min, 56, 200), tr = tpar)]; C[is.na(ftp), ftp := .72][is.na(tpp), tpp := .34]
O <- fread("data/intl/past_picks.csv", colClasses = list(character = "nba_id"), encoding = "UTF-8")[min >= 100]; i <- match(paste(O$draft, O$pick), PK[, ifelse(group == "overseas", paste(draft, pick), "")]); stopifnot(!anyNA(i)); O[, now := PK$y[i]][, `:=`(real = PK$t[i], nba_min = PK$minutes[i])][is.na(real), real := PK$y[i][is.na(O$real)]][, y := pmin(real, 6)]   # one player far above everybody (Wembanyama, +9.9) would set the level for all: counted as +6
prep <- function(O) { O[, `:=`(fga = p2a + p3a, mpg = min / g)]; O[, `:=`(pts40 = pts / min * 40, reb40 = (oreb + dreb) / min * 40, ast40 = ast / min * 40, stl40 = stl / min * 40, blk40 = blk / min * 40, tov40 = tov / min * 40, pf40 = pf / min * 40, tr = 100 * p3a / fga, ftr = 100 * fta / fga,
  ftp = pad(ftm, fta, .72, 40), tpp = pad(p3m, p3a, .34, 100), tsa = pad(100 * pts / (2 * (fga + .44 * fta)) * min, min, 56, 500))]; O }   # shooting efficiency from a short season is pulled as hard as the rates below: it was what most overrated past overseas picks
O <- prep(O); V <- c("pts40", "reb40", "ast40", "stl40", "blk40", "tov40", "pf40", "tr", "tpp", "ftp", "tsa", "age", "ht", "mpg")
# minutes mean something else in a men's league, so they are also tested left out. Rates from few minutes are pulled to the group's average
shr <- function(D, k = 200) { D <- copy(D); for (v in V[1:7]) { m <- mean(D[[v]]); D[[v]] <- (D[[v]] * D$min + m * k) / (D$min + k) }; D }
KO <- 500; C1 <- shr(C); O1 <- shr(O, KO);   # overseas seasons are shorter and mixed, so theirs are pulled harder: past picks rank .60 with 500, .58 with 200 (root mean square 1.24 v 1.21)
 cat("college:", nrow(C1), "overseas:", nrow(O1), "of whom played in the NBA:", O1[, sum(nba_min > 0)], "\n"); print(rbind(C1[, lapply(.SD, mean), .SDcols = V], O1[, lapply(.SD, mean), .SDcols = V])[, lapply(.SD, round, 2)])
fit <- function(v) { f <- cv.glmnet(as.matrix(C1[, ..v]), C1$t, weights = C1$tw, alpha = 0, foldid = match(C1$draft, unique(C1$draft))); function(D) as.numeric(predict(f, as.matrix(D[, ..v]), s = "lambda.min")) }
SETS <- list(all = V, no_minutes = setdiff(V, "mpg"), age_height = c("age", "ht"), production = setdiff(V, c("mpg", "age", "ht")))
Y <- O1$draft <= 2023; D <- O1[Y]; rho <- function(a, b) round(cor(a, b, method = "spearman"), 2)
boot <- function(a, b) { r <- replicate(2000, { i <- sample(length(a), replace = TRUE); suppressWarnings(cor(a[i], b[i], method = "spearman")) }); paste(round(quantile(r, c(.05, .95), na.rm = TRUE), 2), collapse = " to ") }
cat("\nfinished or well advanced (drafts to 2023):", nrow(D), "\n"); P <- lapply(SETS, function(v) fit(v)(O1)); for (n in names(P)) { p <- P[[n]][Y]; cat(sprintf("%-12s rank %.2f (90%% %s)  mean error %.2f\n", n, rho(p, D$y), boot(p, D$y), mean(p - D$y))) }
p <- -log(D$pick); cat("draft order  rank", rho(p, D$y), "(", boot(p, D$y), ")\n"); one <- P$all[Y]; ag <- -D$age; cat("age alone    rank", rho(ag, D$y), "\n")
loo <- sapply(seq_len(nrow(D)), function(i) { m <- lm(D$y[-i] ~ one[-i]); sum(coef(m) * c(1, one[i])) }); cat("average error, level set without the player:", round(mean(abs(loo - D$y)), 2), " just guessing the average:", round(mean(abs(sapply(seq_len(nrow(D)), function(i) mean(D$y[-i])) - D$y)), 2), "\n")
print(coef(summary(lm(D$y ~ one)))); O1 <- copy(O1); O1[, p := P$all]; if (nzchar(Sys.getenv('SHOW'))) print(O1[order(-p), .(draft, pick, name, age = round(age, 1), min, p = round(p, 2), y)], nrows = 70)

# ---- level of competition. The same men's college line and their EuroLeague or EuroCup line within three years (50 and 79 players): what a line there would look like in college
RE <- c(pts40 = 18.3 / 15.9, reb40 = 8 / 6.8, ast40 = 2.8 / 2.6, stl40 = 1.2 / 1.3, blk40 = 1 / .7, tov40 = 2.4 / 2.5, pf40 = 3 / 4.8); RU <- c(pts40 = 17.6 / 17.5, reb40 = 7.8 / 7.2, ast40 = 2.9 / 3.1, stl40 = 1.2 / 1.4, blk40 = .9 / .6, tov40 = 2.4 / 2.7, pf40 = 3.2 / 4.1)
harder <- function(D, lev) { D <- copy(D); for (v in names(RE)) { r <- lev * RE[v] + (1 - lev) * RU[v]; if (v == "blk40") r <- pmin(r, RU[v]); D[[v]] <- D[[v]] * r };   # an easier league never adds blocks
  D$mpg <- pmin(36, D$mpg + lev * 13.6 + (1 - lev) * 7); D$tsa <- D$tsa + lev * 1.9 + (1 - lev) * .4 - pmax(0, 1 - lev); D }   # lev: 0 = EuroCup, 1 = EuroLeague, below 0 = easier than the EuroCup. True shooting also loses a point per level below the EuroLeague
# other leagues sit on that line by how much better or worse the same clubs do at home than in Europe (py/intl_leagues.py)
LV <- fread("data/intl/league_levels.csv"); gap <- function(l, c) LV[league == l & against == c]; both <- LV[, .N, by = league][N == 2, league]
SPAN <- weighted.mean(sapply(both, function(l) gap(l, "U")$gap - gap(l, "E")$gap), sapply(both, function(l) 1 / (.5 + gap(l, "U")$se^2 + gap(l, "E")$se^2))); home <- sapply(both, function(l) gap(l, "U")$gap / SPAN)
LEV <- c("EuroLeague" = 1, "EuroCup" = 0, "Liga Endesa" = home[["ACB"]], "Betclic \u00c9lite" = home[["France"]], "LBA Serie A" = home[["Italy"]], "Lega Basket Serie A" = home[["Italy"]], "ABA League" = home[["ABA"]], "Basketball Champions League" = home[["France"]], "BBL" = home[["Germany"]], "Super Lig" = home[["Turkey"]], "Israel" = home[["Israel"]], "LKL" = home[["Lithuania"]], "Greek League" = home[["Greece"]]); LEV <- pmax(LEV, -1.5)
LEV <- c(LEV, "CBA" = -3, "Chinese" = -3, "NBB" = -1.5, "Liga Argentina" = -1.5, "Latvia" = -1.5, "Serbian League" = -1.5, "Second division" = -1.5, "Nationale 1" = -2)   # no clubs in Europe to measure these by, so set by judgement below the easiest measured league. China lowest: at -1.5 Zhou Qi and Yang Hansen, who did little in the NBA, scored in the 80s
# stretching the gaps between the measured leagues by 1.5 or 2 made the past picks' errors larger (root mean square 1.18 and 1.23 v 1.14), so they stay as measured
level <- function(l) { i <- which(startsWith(l, names(LEV))); if (length(i)) LEV[[i[1]]] else mean(home) }   # a league with nothing to measure it by (Australia, the VTB): an average home league
cat("\nEuroLeague is", round(SPAN, 1), "points a game harder than the EuroCup. Levels:\n"); print(round(LEV, 2))
# what set Wembanyama and Doncic apart, as traits any player can have: a lot of scoring very young, passing and shot blocking at unusual height, very young, very tall. Learned from college players only.
# College classes the model never saw: rank .416 v .406 without them (31 Dec 2026)
O1[, el := (el_min + home_min * sapply(home, level)) / pmax(1, el_min + ec_min + home_min)]; D[, el := O1$el[Y]]   # level of each past pick's games, by minutes
traits <- function(D) { D <- copy(D); D[, `:=`(ptsage = pts40 * pmax(0, 22 - age), astht = ast40 * (ht - 78), yb = blk40 * (ht - 78) / 4, young = pmax(0, 20 - age), tall = pmax(0, ht - 82))]; D }
XV <- c(V, "ptsage", "astht", "yb", "young", "tall"); C1 <- traits(C1); set.seed(1); f1 <- fit(XV)
QC <- sapply(XV, function(v) range(C1[[v]]))   # nothing counts beyond the most extreme college pick: at 7-5 Wembanyama was credited for height four ways, past anything the model had seen
f0 <- function(D) { D <- traits(D); for (v in XV) D[[v]] <- pmin(pmax(D[[v]], QC[1, v]), QC[2, v]); f1(D) }
 pt <- f0(harder(D, D$el)); cat("with competition: rank", rho(pt, D$y), "(", boot(pt, D$y), ")  slope", round(coef(lm(D$y ~ pt))[2], 2), "\n")
# the gap between the best and the rest has been 1.31 times what a college model expects (102 players). Before the two limits above, 1, 1.25 and 1.5 did about equally well (root mean square 1.24, 1.21, 1.20); the middle one is used
SL <- 1.25; D[, pt := pt]; adj <- function(p, m = mean(pt), y = mean(D$y)) pmax(REPL, y + SL * (p - m))   # never below replacement level, where the target stops
l1 <- sapply(seq_along(pt), function(i) adj(pt[i], mean(pt[-i]), mean(D$y[-i]))); cat("average error, each player left out:", round(mean(abs(l1 - D$y)), 2), " root mean square:", round(sqrt(mean((l1 - D$y)^2)), 2), "\n")

# bScore: how much the big board adds to a stats projection, learned from the college picks' held-out Scores (rapm_score.R), then used as it is on overseas players
# 21 past overseas picks, 2016 to 2023: rank .69 with the board, .57 without; average error 1.01 v 1.07
nm2 <- function(x) { x <- tolower(iconv(enc2utf8(x), "UTF-8", "ASCII//TRANSLIT")); x <- gsub("[^a-z ]", "", gsub("-", " ", x)); x <- gsub("\\b(jr|sr|ii|iii|iv)\\b", "", x); gsub("\\s+", " ", trimws(x)) }
lb <- function(k) { k[is.na(k) | k <= 0 | k > 110] <- 110; -log(k) }; dk <- function(d, n) paste(d, nm2(n))
BD <- rbindlist(lapply(2016:2026, function(y) as.data.table(fromJSON(sprintf("data/scouting/board_%d.json", y)))[, .(draft = y, name, rank = as.numeric(rank))]))
CP <- fread("data/models/score_past.csv")[draft < 2027 & !is.na(p) & min >= 100]; TT <- T3; i <- match(paste(CP$draft, CP$pick), paste(TT$draft, TT$pick)); CP[, `:=`(t = TT$t[i], tw = TT$tw[i], b = lb(BD$rank[match(dk(draft, name), dk(BD$draft, BD$name))]))]
bm <- coef(lm(t ~ p + b, CP[!is.na(t)], weights = tw)); withb <- function(p, rank) pmax(REPL, bm[[1]] + bm[[2]] * p + bm[[3]] * lb(rank)); cat("bScore =", round(bm, 2), "\n")

# past overseas picks for the site: level set without the player himself; recent ones against the whole group
A <- copy(O1)[draft >= 2016 & min >= 100]; A[, pp := f0(harder(A, A$el))]; A[, p := sapply(seq_len(.N), function(i) { j <- D$name != name[i] | D$draft != draft[i]; adj(pp[i], mean(D$pt[j]), mean(D$y[j])) })][, brank := BD$rank[match(dk(draft, name), dk(BD$draft, BD$name))]][, p2 := withb(p, brank)]
RO <- rbindlist(lapply(fromJSON("data/nba/rosters.json", simplifyVector = FALSE), function(L) rbindlist(lapply(L, function(x) list(id = x$id, name = x$name)))), idcol = "team"); i <- match(nm2(A$name), nm2(RO$name)); A[, `:=`(team = RO$team[i], eid = RO$id[i])]

# ---- this year's overseas prospects: senior club games this season, and last season's too when there are under 200 minutes. No youth, national-team or cup games
A0 <- fromJSON(sub("^window\\.SCORE = (.*);\\s*$", "\\1", paste(readLines("site/score.js", warn = FALSE), collapse = "")), simplifyVector = FALSE)$meta$anchors; AN <- data.table(p = sapply(A0, `[[`, 1), s = sapply(A0, `[[`, 2)); scx <- function(p) approx(AN$p, AN$s, p, rule = 2)$y   # the Score's own anchors (rapm_score.R)
one <- function(f) { d <- fromJSON(f, simplifyVector = FALSE); S <- Filter(function(s) s$comp %in% c("domestic", "europe") && !is.null(s$min) && !is.null(s$fga) && !is.null(s$ast) && !is.null(s$tov) && !is.null(s$pf) && !is.null(s$oreb) && s$min > 0, d$seasons)
  add <- function(L, k) sum(vapply(L, function(s) as.numeric(s[[k]]), 0)); L <- Filter(function(s) s$season == "2026-27", S); if (!length(L) || add(L, "min") < 200) L <- c(L, Filter(function(s) s$season == "2025-26", S)); if (!length(L)) return(NULL)
  ht <- if (is.null(d$bio$ht_cm)) NA else as.numeric(d$bio$ht_cm) / 2.54; if (is.null(d$bio$dob) || is.na(ht)) { cat("no birth date or height:", d$name, "\n"); return(NULL) }
  data.table(name = d$name, age = 2027.48 - born(d$bio$dob), ht, min = add(L, "min"), g = add(L, "g"), pts = add(L, "pts"), p3m = add(L, "tpm"), p3a = add(L, "tpa"), p2a = add(L, "fga") - add(L, "tpa"), ftm = add(L, "ftm"), fta = add(L, "fta"), oreb = add(L, "oreb"), dreb = add(L, "dreb"), ast = add(L, "ast"), stl = add(L, "stl"), blk = add(L, "blk"), tov = add(L, "tov"), pf = add(L, "pf"),
    lev = sum(vapply(L, function(s) level(s$league) * s$min, 0)) / add(L, "min"), eu = add(Filter(function(s) s$league %in% c("EuroLeague", "EuroCup"), L), "min"), lg = paste(unique(vapply(L, function(s) sub(" \\(.*", "", s$league), "")), collapse = ", ")) }
N <- rbindlist(lapply(list.files("data/intl", "json$", full.names = TRUE), one)); few <- N[min < 100, name]; N <- prep(N[min >= 100]); G <- sapply(V[1:7], function(v) mean(O[[v]])); for (v in V[1:7]) N[[v]] <- (N[[v]] * N$min + G[[v]] * KO) / (N$min + KO)
N[, p := adj(f0(harder(N, N$lev)))]; r <- quantile(D$y - adj(pt), c(.1, .9)); N[, `:=`(score = round(scx(p), 1), lo = round(p + r[1], 1), hi = round(p + r[2], 1))]
PO <- fread("data/prospects_out.csv"); N[, brank := PO$rank[match(nm2(name), nm2(PO$name))]][, p2 := withb(p, brank)]; stopifnot(!anyNA(N$brank)); stopifnot(!anyNA(N$score))
cat("\nunder 100 senior minutes, no Score:", few, "\n"); print(N[order(-score), .(name, age = round(age, 1), ht = round(ht), min, eu, lev = round(lev, 2), p = round(p, 2), score, bScore = round(scx(p2), 1), brank, lo, hi, lg)])
J <- setNames(lapply(seq_len(nrow(N)), function(i) with(N[i], list(score = score, r3 = round(p, 2), lo = lo, hi = hi, score2 = round(scx(p2), 1), p2 = round(p2, 2), min = round(min), lg = lg, lev = round(lev, 2)))), N$name)
out <- Sys.getenv("PI_SITE", "site"); writeLines(paste0("window.INTLSCORE = ", toJSON(list(n = nrow(D), rank = rho(pt, D$y), p = J, past = lapply(seq_len(nrow(A)), function(i) with(A[i], list(draft = draft, pick = pick, name = name, score = round(scx(p), 1), r3 = round(p, 2), score2 = round(scx(p2), 1), p2 = round(p2, 2), board = if (is.na(brank)) NULL else brank, lo = round(p + r[1], 1), hi = round(p + r[2], 1), age = round(age, 1), ht = ht, min = round(min), g = g, lg = paste(c(if (home_min > 0) sub("^Second division, (.*)$", "\\1 second division", home), if (el_min > 0) "EuroLeague", if (ec_min > 0) "EuroCup"), collapse = ", "), el = round(el, 2), y = round(now, 2), nba_min = nba_min, pts = pts, reb = oreb + dreb, ast = ast, stl = stl, blk = blk, team = if (is.na(team)) NULL else team, eid = if (is.na(eid)) NULL else eid)))), auto_unbox = TRUE, null = "null"), ";"), file.path(out, "intlscore.js"), useBytes = TRUE)
