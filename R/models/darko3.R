# darko3.R: the new Score's target -> data/models/darko3_targets_long.csv (classes 2013 on)
# Best three seasons IN A ROW of DARKO DPM (season-end ratings, minutes-weighted) in a pick's first seven NBA years.
#  - Season ratings: data/darko/players/*.json (to 2025-26), data/darko/csv/darko_2026-06-30.csv (Time Machine export, fills 2025-26), data/darko/current.json (2026-27 so far).
#  - Low minutes: a window is topped up to 1,000 minutes a season with replacement level (REPL), so a short spell can't count as a peak. Never played = REPL.
#  - y: what he has actually done so far. t: y moved to where such careers have ended up after seven years (learned from the finished classes); tw: how much that is worth (1 = finished).
# DARKO starts rookies from draft slot, age and height. No draft slot is used here.
suppressPackageStartupMessages({ library(data.table); library(jsonlite) })
REPL <- -2.0; NEED <- 1000; YRS <- 7; NOW <- 2027; PART <- .35   # REPL: average rating of players with under 1,000 career minutes. PART: share of 2026-27 played
CH <- list(character = c("id", "nba_id", "espn_nba_id"))
A <- fread("data/models/nba_targets.csv", colClasses = CH)[, .(draft, pick, name, id, nba_id)]; A[nba_id == "", nba_id := NA]
# ---- older classes (2013-2015): ids by name from OpenRAPM's season tables, first NBA season after the draft; minutes from its possessions
nm <- function(x) { x <- tolower(iconv(enc2utf8(x), "UTF-8", "ASCII//TRANSLIT")); x <- gsub("[^a-z ]", "", x); x <- gsub("\\b(jr|sr|ii|iii|iv)\\b", "", x); gsub("\\s+", " ", trimws(x)) }
OR <- fread("data/rapm/openrapm_all_seasons.csv", encoding = "UTF-8")[, .(nba_id = as.character(player_id), season, name = player, poss_or = possessions)]
OLD <- 2013:2015; K <- rbindlist(lapply(OLD, function(y) as.data.table(fromJSON(sprintf("data/draft_%d.json", y))$picks)[college == TRUE, .(draft = y, pick = overall, name, id = as.character(id))]))
F1 <- OR[, .(first = min(season)), by = .(nba_id, key = nm(name))]; AL <- c("joseph young" = "joe young", "roy devyn marble" = "devyn marble"); K[, key := nm(name)][key %in% names(AL), key := AL[key]]; m <- merge(K[, .(id, draft, key)], F1, by = "key")[first > draft & first <= draft + 6][order(first)][, .SD[1], by = .(id, draft)]
K[, nba_id := m$nba_id[match(paste(draft, id), paste(m$draft, m$id))]]; cat("older picks with no NBA seasons found:", K[is.na(nba_id), paste(draft, name, collapse = "; ")], "\n"); K[, key := NULL]; A <- rbind(K, A, use.names = TRUE)
L <- fread("data/models/nba_metrics_long.csv", colClasses = list(character = c("nba_id", "espn_nba_id")))[!is.na(nba_id), .(nba_id, season, m = fcoalesce(as.numeric(darko_min), poss * .491), dpm_long = darko)]   # 0.491 minutes per possession, median of 2025-26
L <- L[order(-m)][, .SD[1], by = .(nba_id, season)]
J <- rbindlist(lapply(list.files("data/darko/players", full.names = TRUE), function(f) { s <- fromJSON(f)$seasons; if (!length(s)) return(NULL); data.table(nba_id = sub(".json", "", basename(f)), season = s$season, dpm = s$dpm, min = s$minutes) }), fill = TRUE)
C <- rbindlist(lapply(list.files("data/darko/csv", "^darko_\\d{4}", full.names = TRUE), function(f) fread(f, encoding = "UTF-8")[!is.na(`NBA ID`), .(nba_id = as.character(`NBA ID`), season = as.integer(substr(basename(f), 7, 10)), dpm = as.numeric(sub("\\+", "", DPM)))]))
N <- as.data.table(fromJSON("data/darko/current.json"))[, .(nba_id = as.character(nba_id), season = 2027L, dpm)]
S <- rbind(J[season < NOW], C[!paste(nba_id, season) %in% J[, paste(nba_id, season)]], N, fill = TRUE)
S <- merge(S, L, by = c("nba_id", "season"), all.x = TRUE); S <- merge(S, OR[, .(nba_id, season, poss_or)], by = c("nba_id", "season"), all.x = TRUE)
RT <- S[!is.na(min) & min > 500 & poss_or > 0, median(min / poss_or)]; cat("minutes per OpenRAPM possession:", round(RT, 3), "\n"); S[, m := fcoalesce(as.numeric(min), m, poss_or * RT, 0)]
S <- merge(S, A[!is.na(nba_id), .(nba_id, draft)], by = "nba_id")[season > draft & m > 0]
# best run of three with seasons up to `last` known; frac: how much of the last season has been played
best3 <- function(D, dr, last, frac = 1) { first <- dr + 1; end <- min(last, dr + YRS); if (end < first) return(NA_real_)
  st <- if (end - first >= 2) first:(end - 2) else first
  max(sapply(st, function(a) { q <- a:min(a + 2, end); d <- D[season %in% q]; need <- NEED * sum(ifelse(q == NOW, frac, 1)); w <- sum(d$m); short <- max(0, need - w); (sum(d$m * d$dpm) + short * REPL) / (w + short) })) }
key <- split(S, S$nba_id); none <- S[0]; g <- function(i) { k <- A$nba_id[i]; if (is.na(k) || is.null(key[[k]])) none else key[[k]] }
A[, y := sapply(.I, function(i) best3(g(i), draft[i], NOW, PART))]
A[, minutes := sapply(.I, function(i) sum(g(i)$m))][, played := as.integer(minutes > 0)]
# where careers end up: finished classes cut off after k seasons
F <- fread(if (file.exists("data/models/college_features_long.csv")) "data/models/college_features_long.csv" else "data/models/college_features.csv", colClasses = list(character = c("id", "tm")))[, .(draft, id, age)]; A <- merge(A, F, by = c("draft", "id"), all.x = TRUE)[order(draft, pick)]; key <- key
fin <- which(A$draft + YRS < NOW & A$draft >= 2014); A[is.na(age), age := mean(F$age, na.rm = TRUE)]
M <- lapply(1:(YRS - 1), function(k) { u <- sapply(fin, function(i) best3(g(i), A$draft[i], A$draft[i] + k)); D <- data.table(u, age = A$age[fin], y = A$y[fin]); f <- lm(y ~ u + age, D); list(f = f, r2 = summary(f)$r.squared) })
cat("share of the final result known after k seasons:", sapply(M, function(m) round(m$r2, 2)), "\n")
A[, `:=`(t = y, tw = 1)]
for (i in which(A$draft + YRS >= NOW & A$draft < 2026)) { k <- NOW - A$draft[i]; D <- data.table(u = A$y[i], age = A$age[i]); p <- function(k) if (k >= YRS) c(A$y[i], 1) else c(predict(M[[k]]$f, D), M[[k]]$r2); v <- (1 - PART) * p(k - 1 + (k == 1)) + PART * p(k); A[i, `:=`(t = v[1], tw = v[2])] }
A[draft == 2026, `:=`(t = NA, tw = 0)][, open := draft + YRS >= NOW]
A[, `:=`(y = round(y, 3), t = round(t, 3), tw = round(tw, 3), minutes = round(minutes), age = NULL)]; fwrite(A, "data/models/darko3_targets_long.csv", na = "NA")
print(A[, .(n = .N, played = sum(played), mean_y = round(mean(y), 2), mean_t = round(mean(t), 2), sd_t = round(sd(t), 2), weight = round(mean(tw), 2)), keyby = draft])
print(A[draft < 2026][order(-t)][1:25, .(draft, pick, name, y, t)]); cat("good 2016-2019:", A[draft <= 2019, sapply(c(-1, 0, 1, 2, 3), function(b) round(100 * mean(y >= b), 1))], "\n")
