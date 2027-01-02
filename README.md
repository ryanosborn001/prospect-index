# Prospect Index: 2027 NBA draft

Every prospect for the 2027 NBA draft, **scored out of 100 by what past picks with the same college stats went on to become in the NBA**. The site is a gallery: the paintings are the buttons.

**Live site: [ryanosborn001.github.io/prospect-index](https://ryanosborn001.github.io/prospect-index/)**

[![The Prospect Index home page: a green gallery wall where The Starry Night opens the mock draft](docs/home.jpg)](https://ryanosborn001.github.io/prospect-index/)

- **177 prospects** (165 college, 12 overseas), with scores from every Division I game this season up to 31 December 2026
- **Tested on eight past drafts the model never saw** (2016 to 2023): the version with the big board ranks a class better than the NBA's own draft order did (rank correlation 0.52 against 0.46)
- **626 past picks since 2016** scored the same way, next to what they became, with the Score set against the real draft in each class
- **One big board from ten**: public boards and mock drafts from the two weeks around New Year, averaged

## The two numbers

| Number | What goes in | Rank correlation on unseen classes |
|---|---|---|
| **Score** | Stats, age and height only. No scouting, no draft position | 0.41 |
| **bScore** | The Score plus the big board, so what scouts think counts too | **0.46** |
| *Draft order* | *What NBA teams actually did* | *0.40* |
| *Big board alone* | *ESPN's final board before each draft* | *0.34* |
| *BPM+ alone* | *Age-adjusted BPM, a simple all-in-one college stat* | *0.37* |

Both project the same thing: a player's **peak three-year NBA RAPM**: his best three seasons in a row in his first seven years. RAPM (regularised adjusted plus-minus) is how many points per 100 possessions his team gains with him on the court, against an average NBA player, after accounting for everyone else on it. The scale is fixed, so scores compare across classes:

| Score | Projected RAPM | Roughly |
|---|---|---|
| 50 | −0.7 | bench player |
| 75 | +1.3 | solid starter |
| 90 | +2.6 | star |
| 100 | +4.2 | among the best in the league |

## What's on the site

- **Mock draft:** current standings or a random lottery (the new 3-2-1 lottery, with every traded pick going to the team that owns it), one or two rounds, for one team or all of them. The other teams pick by the big board, the Score, the bScore or your own board. Skill buttons (shooters, initiators, finishers, defenders, rim protectors, rebounders) narrow the list to who is good at what a team needs, one skill or several at once. A finished draft saves as an image to share.
- **Prospects:** the whole class in one table, simple or detailed. Each player has a page with his Score, range, star and bust chances, strengths and weaknesses, shot chart, game log and the past picks most like him. Two to four players can be compared side by side.
- **Past drafts:** every college pick since 2016 and 97 overseas picks, with the Score each would have had on draft night and what he became. **The Score against the draft** shows each class three ways: who teams took, who the Score liked, and who has been best so far, with its biggest right and wrong calls.
- **My board:** your own ranking with tiers, by dragging. Saved in your browser, or to your account if you sign in with Google, and it can be used in the mock draft or saved as a framed poster.
- **How it works:** the method, the tests and the board sources.

| | |
|---|---|
| ![Prospects: the 2027 class in one table](docs/prospects.jpg) | ![A player's page: Quentin Coleman, Score 78.6 and bScore 86.9](docs/profile.jpg) |
| **Prospects** | **A player's page** |

> Stats, rosters and headshots: ESPN's public data. NBA possessions: SportsDataverse. Overseas stats: the EuroLeague and league sites. Paintings: Wikimedia Commons. A personal, non-commercial project; not affiliated with the NBA, ESPN, or any team or school.

---

## How it works

**1. College stats** (`py/fetch.py`, `py/parse.py`, `py/features.py`). Box scores and play-by-play for every game between two Division I teams, 2013 to today. Each team gets a schedule-adjusted margin, and each player gets BPM (box plus/minus), shooting by zone, usage, rebounding, playmaking and defensive rates, all with the same formulas in every season.

**2. About 240 stats per player** (`py/models/college_features.py`). The list is described in plain English in [`data/models/college_dictionary.csv`](data/models/college_dictionary.csv). Stats that rest on few attempts are pulled towards the average, and only those measured the same way in every season are used.

**3. The target** (`R/models/rapm3.R`, `R/models/peak_rapm.R`). Peak three-year RAPM, worked out here from every NBA possession since 2015-16. Each window of three seasons is rated in one go, which is steadier than averaging three single seasons.
- Short spells don't count as peaks: under 4,000 possessions (about 2,000 minutes) in the window is topped up at replacement level (−2.7), and never playing counts as −2.7. Busts stay in the data.
- Recent classes haven't peaked yet, so their figures are moved to where similar careers ended up, and count for less.

**4. The Score** (`R/models/rapm_score.R`). An average of three models: a ridge regression, a kernel model that can follow curves, and boosted trees in which a better BPM+ can never lower a projection. They learn from 470 drafted college players and 2,524 who were never drafted. Half of what they learn is a player's rating and half is his place in his class. BPM+ (age-adjusted BPM) and the other all-in-one production stats move it most, then age.

**Why it learns from undrafted players.** Learning from draft picks alone, the Score put too many big men at the top: about four of each class's top ten were 6-9 or taller, when the real top tens had 2.6. It had never seen the productive college big men nobody drafted. With them in, that fell to three, and big men beat or missed their projections by far less. The price is a slightly weaker order among drafted players only (0.41 against 0.43). Big men also get credit for passing and for baskets they make themselves, because those who lived on dunks and assisted baskets fell short.

**Strength of competition** (`R/models/small_school.R`). BPM is adjusted for opponents, but that wasn't enough: promising players with weak schedules fell 0.6 to 0.85 RAPM short of their Scores. The training data had too few small-school stars who never made it. So 1,462 productive players from smaller schools were added (the ones who did make it included, such as Fred VanVleet and Max Strus), and schedule strength now goes into all three models. That removed nearly all of the gap. The bScore never had it, because scouts already allow for competition, so it was left alone.

**5. The bScore.** The same stats plus where a player sits on the big board: ESPN's final board for past classes, the consensus board for this one.

**6. Early season.** In December players have about 14 games. A version trained on past picks' numbers *as they stood in December* is used now, and shifts to the full-season version by April. Scores typically move about 5 points between now and then.

**7. The big board** (`py/consensus.py`). Ten public boards and mock drafts from 17 December to 1 January: ESPN Analytics, ESPN, CBS Sports, Tankathon, NBA Draft Room, Bleacher Report, USA Today, FanSided, Sports Gaming Rosters and Draft Class Insider.
- Ranks are averaged on a log scale, so first against fifth matters more than 41st against 45th.
- A player missing from a list is placed just past its end.
- ESPN Analytics' consensus comes from many people's mock drafts, so it counts three times.
- Left out: other sites that blend boards (they would count twice), boards made from stats alone (the Score already has the stats) and fan votes.

**8. Overseas players** (`R/models/intl_score.R`, `py/intl_leagues.py`, `py/intl_home.py`). There are too few past overseas picks to train a model on, so it learns from college players and is checked on overseas ones: 102 picks from 2013 to 2023, on their home-league and European games in the season before the draft.
- **Competition counts.** The gap between leagues is measured from clubs that play in two at once: the same team's average margin at home and in Europe. A player's stats are then converted to what they would be against college teams. Leagues with no clubs in Europe (China, Brazil, Argentina) and lower divisions can't be measured this way, so they are set by judgement below the easiest measured league.
- Traits that set Luka Dončić and Victor Wembanyama apart are included as things any player can have: scoring a lot very young, and passing or blocking shots at unusual height. How much they matter is learned from college players, and nothing counts for more than it did for the most extreme college pick.
- Their Scores as they would have been on draft night: Wembanyama 98, Dončić 91, Şengün 84.

**9. The mock draft** (`site/mock.js`, `pages/_draftkit.js`). The NBA's 2027 rules: 16 teams, 37 lottery balls, all 16 picks drawn, with the limits on falling and repeat top picks. Without those limits, its odds match the NBA's published table.

**10. The site** (`site/`). Plain HTML, CSS and JavaScript with no framework and no build step. The picture frames are drawn in code. Every painting appears only once.

## How well does it hold up?

Every past pick is scored by models that never saw his draft class: one class is left out, everything is fitted on the others, and this is repeated for each class.

| On unseen classes, 2016 to 2023 | Rank correlation | Average RAPM of its top ten |
|---|---|---|
| **bScore** | **0.46** | **+0.96** |
| **Score** | 0.41 | +0.76 |
| Draft order | 0.40 | +0.67 |
| Big board alone | 0.34 | +0.67 |

- **The Score, from stats alone, is about level with draft order.** Its lead is small enough to be luck. The bScore's lead is larger, but eight drafts is still a small test.
- **RAPM is harder to predict than box-score ratings,** because it carries more luck, especially for players with few minutes. That caps how high any of these numbers can go.
- **A stricter test,** with each class of 2019 to 2023 predicted only from the classes before it: bScore 0.41, Score 0.36, draft order 0.36, BPM+ alone 0.33.
- **On December stats** the Score manages 0.29, and 0.42 with a pre-draft board.
- **Tried and dropped** because they didn't help on unseen classes: putting still more weight on BPM+, a two-part "does he make it, then how good" model, random forests, elastic net, height measured against a player's role, his whole college career instead of his last season, high-school recruiting rank, and adding the 2013 to 2015 classes.

### Where it's weak

- **It's early.** Fourteen college games is a small sample.
- **Highly rated freshmen are underrated by stats alone.** Those picked in the top five have beaten their Score by about 1.1 RAPM on average. That is the main reason for the bScore.
- **Wingspan, medicals and shot creation aren't in it.**
- **Overseas scores are a rough guide.** On the 102 past picks they rank players a little better than draft order did (rank correlation 0.54 against 0.45), a gap small enough to be luck. A few picks have no usable stats from their draft season, Giannis Antetokounmpo among them, so they aren't scored.
- **Pick ownership is entered by hand** (correct on 24 December 2026) and needs an edit after a trade.

## Running it

**Just the site:** download the repository and open `site/index.html`. Nothing to install. On Windows, double-click `Open Prospect Index.bat`. It needs the internet for the paintings, fonts and headshots.

**Rebuild the scores** from the data in this repository. Needs R 4.5+ with `data.table`, `glmnet`, `xgboost` and `jsonlite`; takes about a minute:

```bash
Rscript R/build.R
Rscript R/score_model.R
Rscript R/models/rapm_score.R
Rscript R/models/intl_score.R
```

**Add new games.** Also needs Python 3 (standard library only). On Windows, double-click `Update Prospect Index.bat`:

```bash
python update.py
```

This downloads new games, rebuilds the stats and scores, and opens the site. The first run downloads the whole season so far, which takes a few minutes.

**Renew the big board:** add a file of rankings to `data/boards/` (the format is at the top of `py/consensus.py`), then:

```bash
python py/consensus.py
python py/board150.py --write
python update.py
```

### What isn't in the repository

Raw play-by-play, the OpenRAPM export and the individual boards belong to their owners, so only what was calculated from them is here. `R/models/rapm3.R`, `R/models/peak_rapm.R` and `R/models/college_rapm.R` need those files to run; their results are in `data/models/`.

## Project layout

```
update.py                      the one command: new games to finished site
prospects.csv                  the class, in big board order
R/build.R                      this year's stats, age adjustment, roles
R/pad_bpm.R                    steadies BPM for players with few minutes
R/score_model.R                assembles past picks and this class for the site
R/models/rapm3.R               three-year NBA RAPM for every player
R/models/peak_rapm.R           the target: peak three-year RAPM
R/models/rapm_lab.R            shared setup and the kinds of model
R/models/small_school.R        productive small-school players, for training
R/models/rapm_score.R          the Score and bScore, with the held-out tests
R/models/intl_score.R          the overseas Score
R/models/college_rapm.R        college lineup ratings, one of the inputs
py/fetch.py, parse.py          games from ESPN, turned into plays and box scores
py/features.py, netpts.py      season stats for every Division I player
py/models/                     the 240-stat table, past draft boards
py/consensus.py, board150.py   the big board
py/intl*.py                    overseas players, league strength, past overseas picks
py/pages/, pages/              shot charts and Compare
data/                          calculated stats, targets and results
site/                          the site itself, published by GitHub Pages
```

## Credits

- College and NBA stats, rosters, draft history and headshots: ESPN's public data.
- Possession files behind the NBA ratings and the college lineup ratings: [SportsDataverse](https://www.sportsdataverse.org/) (CC BY 4.0).
- Overseas stats and portraits: EuroLeague and EuroCup, ABA League, Global Sports Archive, published season totals, NBL, FIBA, Nanterre 92 and the league sites named in `data/intl/`.
- Big board: the ten publications above, each linked on the site's How it works page.
- Paintings: Wikimedia Commons, credited on the wall.
- School and team logos are trademarks of their owners, used only to identify them.

Code: MIT licence (see `LICENSE`). The data remains subject to its owners' terms.
