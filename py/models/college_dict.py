"""Plain-English dictionary of the college feature table: name | label | what it is | unit | denominator | higher is better (1/0/NA)."""
import csv
TXT = """
# ID
id|ESPN college id|ESPN's college athlete id; none-<year> if ESPN has none.|id||NA
draft|Draft year|Draft class; 2027 is this year's board.|year||NA
season|College season used|Season the numbers come from; two players sat out their draft year, so it is the year before.|year||NA
name|Name|Player name.|text||NA
tm|Team id|ESPN id of his college team that season.|id||NA
team|Team|College team that season.|text||NA
# Sample size
g|Games|Games played against Division I teams.|games||NA
min|Minutes|Minutes against Division I teams.|minutes||NA
poss_on|Offensive possessions on court|Team possessions while he played, estimated from his share of team minutes.|possessions||NA
poss_def|Defensive possessions on court|Opponent possessions while he played, estimated from his share of team minutes.|possessions||NA
fga|Field goal attempts|Season field goal attempts.|attempts||NA
fga2|Two-point attempts|Season two-point attempts.|attempts||NA
tpa|Three-point attempts|Season three-point attempts.|attempts||NA
fta|Free throw attempts|Season free throw attempts.|attempts||NA
tsa|True shooting attempts|Field goal attempts plus 0.44 times free throw attempts.|attempts||NA
ast|Assists|Season assists.|count||NA
tov|Turnovers|Season turnovers.|count||NA
pf|Fouls|Season personal fouls.|count||NA
stocks|Steals plus blocks|Season steals plus blocks.|count||NA
reb|Rebounds|Season rebounds.|count||NA
touches|Plays used|Shots, 0.44 x free throws, turnovers and assists added up.|count||NA
pbp_fga|Shots in the play-by-play|Shots found in the play-by-play; base for zone shares.|attempts||NA
pbp_fgm|Makes in the play-by-play|Made shots found in the play-by-play.|makes||NA
rim_a|Rim attempts|Layups, dunks and tip-ins.|attempts||NA
rim_m|Rim makes|Made layups, dunks and tip-ins.|makes||NA
lay_a|Layup attempts|Layup attempts only.|attempts||NA
mid_a|Other two-point attempts|Two-point jumpers, hooks and floaters.|attempts||NA
mid_m|Other two-point makes|Made two-point jumpers, hooks and floaters.|makes||NA
three_m|Three-point makes|Made threes found in the play-by-play.|makes||NA
trips|Trips to the line|Separate trips to the free throw line.|trips||NA
timed|Shots with a known clock|Shots with a known time since the possession began.|attempts||NA
tr_a|Transition attempts|Shots within 10 seconds of an opponent's miss or 7 of a live turnover.|attempts||NA
late_a|Late-clock attempts|Shots 24 or more seconds into a possession.|attempts||NA
hc_a|Half-court attempts|Shots that are neither transition nor putbacks.|attempts||NA
pbp_ast|Assists in the play-by-play|Assists found in the play-by-play.|count||NA
pbp_tov|Turnovers in the play-by-play|Turnovers found in the play-by-play.|count||NA
pbp_blk|Blocks in the play-by-play|Blocks matched to a shot.|count||NA
pbp_stl|Steals in the play-by-play|Steals found in the play-by-play.|count||NA
pbp_min_share|Minutes with play-by-play|Share of his minutes in games that have play-by-play.|0-1||NA
pbp_shot_cov|Shots found in play-by-play|Play-by-play shots divided by box-score shots in those games.|0-1||NA
min_top50|Minutes v top-50 teams|Minutes against teams rated 1-50.|minutes||NA
min_top100|Minutes v top-100 teams|Minutes against teams rated 1-100.|minutes||NA
min_weak|Minutes v weak teams|Minutes against teams rated below 150.|minutes||NA
min_close|Minutes in close games|Minutes in games decided by 8 or fewer.|minutes||NA
min_away|Minutes away from home|Minutes in road and neutral games.|minutes||NA
min_late|Minutes in second half of season|Minutes in the later half of his season, split by minutes.|minutes||NA
tsa_top100|Shooting attempts v top 100|True shooting attempts against teams rated 1-100.|attempts||NA
cl_tsa|Clutch shooting attempts|True shooting attempts in the last 5 minutes or overtime, within 6 points.|attempts||NA
g10|Games of 10+ minutes|Games with at least 10 minutes.|games||NA
career_min|Career college minutes|Minutes over all college seasons so far.|minutes||NA
career_tpa|Career threes attempted|Three-point attempts over all college seasons so far.|attempts||NA
career_fta|Career free throws attempted|Free throw attempts over all college seasons so far.|attempts||NA
prev_min|Minutes last season|Minutes in his previous college season, all opponents.|minutes||NA
xy_share|Shots with a location|Share of his shots with court coordinates.|0-100||NA
xy_two|Twos with a location|Two-point attempts with court coordinates.|attempts||NA
xy_three|Threes with a location|Three-point attempts with court coordinates.|attempts||NA
xy_mid|Jumpers with a location|Two-point jumpers with court coordinates.|attempts||NA
# Overall
bpm|BPM|Box Plus/Minus: points per 100 possessions better than an average Division I player.|pts/100|min|1
obpm|Offensive BPM|Offensive half of BPM.|pts/100|min|1
dbpm|Defensive BPM|Defensive half of BPM.|pts/100|min|1
bpm_aa|Age-adjusted BPM|BPM moved to age 22 with the ageing curve the current model uses.|pts/100|min|1
est_bpm|BPM estimated from totals|BPM predicted from season totals and team rating; can be computed for earlier seasons too.|pts/100|min|1
career_est_bpm|Career estimated BPM|Minutes-weighted estimated BPM over all college seasons so far.|pts/100|career_min|1
est_bpm_career_aa|Career BPM, age adjusted|Career estimated BPM moved to age 22 with the same ageing curve.|pts/100|career_min|1
gs_avg|Average game score|Average Hollinger game score in games of 10+ minutes.|points|g10|1
usg|Usage|Share of team plays he used while on court.|%|poss_on|NA
versatility|Skills above the average draftee|How many of 10 skills beat the average college draftee.|0-10|min|1
n_elite|Standout skills|How many of 8 skills are a standard deviation above the average draftee.|0-8|min|1
weakest_z|Weakest skill|Lowest of 7 skill scores against the average draftee, pulled to average on few minutes.|z|min|1
feel|Feel index|Assists, steals, few turnovers and few fouls, against the average draftee.|z|min|1
shoot_idx|Shooting index|Projected 3P%, three-point volume and FT%, against the average draftee.|z|min|1
athletic|Activity index|Steals, blocks, offensive rebounds, dunks and rim finishing, against the average draftee.|z|min|1
three_d|Three-and-D index|The lower of his shooting score and his steals-and-blocks score.|z|min|1
pass_shoot_dribble|Pass, shoot, dribble index|The lowest of passing, projected 3P% and self-created scoring.|z|min|1
usg_x_ts|Usage x efficiency|Usage above average times true shooting above average.|index|min|1
bpm_x_sos|BPM x schedule|BPM scaled up for a harder schedule.|index|min|1
# Scoring
pts40|Points per 40|Points per 40 minutes.|per 40|min|1
pts100|Points per 100|Points per 100 team possessions on court.|per 100|poss_on|1
fga100|Shots per 100|Field goal attempts per 100 possessions.|per 100|poss_on|NA
ts|True shooting|Points per two true shooting attempts.|%|tsa|1
efg|Effective FG%|Field goal percentage with threes counted 1.5 times.|%|fga|1
fg2_pct|2P%|Two-point percentage.|%|fga2|1
pps|Points per shot|Points from field goals per attempt.|points|fga|1
half_eff|Half-court points per shot|Points per shot outside transition and putbacks.|points|hc_a|1
exp_pps|Shot quality|Points per shot an average player on a good team gets from his mix of zones.|points|pbp_fga|NA
smoe|Shot-making over expected|Points per shot above what his zones and situations usually give.|points|pbp_fga|1
smoe_sh|Shot-making over expected, shrunk|Shot-making over expected, each zone pulled to average on few attempts.|points|pbp_fga|1
smoe100|Shot-making over expected per 100|Points above expected from shot-making per 100 possessions.|per 100|poss_on|1
ts_over_usg|True shooting above usage norm|True shooting minus the norm at his usage on good teams.|% pts|tsa|1
pts_over_exp100|Points above average shooting|Points per 100 above average true shooting on the same attempts.|per 100|poss_on|1
self_pts100|Self-created points per 100|Unassisted baskets (no putbacks) plus free throws, per 100.|per 100|poss_on|1
self_fg_pts100|Self-created basket points per 100|Points from unassisted baskets that were not putbacks, per 100.|per 100|poss_on|1
self_share|Self-created share of baskets|Share of his field goal points that were unassisted and not putbacks.|%|pbp_fgm|1
unast_pct|Unassisted share|Share of his made shots that were unassisted.|%|pbp_fgm|1
rim_astd|Assisted share at the rim|Share of rim makes that were assisted.|%|rim_m|NA
mid_astd|Assisted share, mid-range|Share of other two-point makes that were assisted.|%|mid_m|NA
three_astd|Assisted share, threes|Share of made threes that were assisted.|%|three_m|NA
un3_100|Unassisted threes per 100|Made threes without an assist per 100 possessions.|per 100|poss_on|1
unrim_100|Self-created rim makes per 100|Unassisted rim makes that were not putbacks per 100.|per 100|poss_on|1
rim_rate|Share of shots at the rim|Layups, dunks and tips as a share of his shots.|%|pbp_fga|NA
mid_rate|Share of shots, mid-range|Other two-pointers as a share of his shots.|%|pbp_fga|NA
tpar|Share of shots from three|Threes as a share of field goal attempts.|%|fga|NA
rim_pct|Rim FG%|Percentage on layups, dunks and tips.|%|rim_a|1
lay_pct|Layup FG%|Percentage on layups only.|%|lay_a|1
nonrim2_pct|Two-point % away from the rim|Percentage on two-pointers that are not layups, dunks or tips (same as mid_pct).|%|mid_a|1
mid_pct|Mid-range FG%|Percentage on two-pointers that are not layups, dunks or tips.|%|mid_a|1
rim_sh|Rim FG%, shrunk|Rim percentage pulled to average on few attempts.|%|rim_a|1
mid_sh|Mid-range FG%, shrunk|Mid-range percentage pulled to average on few attempts.|%|mid_a|1
rim100|Rim attempts per 100|Rim attempts per 100 possessions.|per 100|poss_on|1
mid100|Mid-range attempts per 100|Other two-point attempts per 100 possessions.|per 100|poss_on|NA
rim_pressure|Rim pressure|Rim attempts plus trips to the line per 100 possessions.|per 100|poss_on|1
dunk40|Dunks per 40|Made dunks per 40 minutes.|per 40|min|1
dunk_a100|Dunk attempts per 100|Dunk attempts per 100 possessions.|per 100|poss_on|1
dunk_share|Dunk share of rim attempts|Share of rim attempts that were dunks.|%|rim_a|1
dunk_rate|Dunk share of shots|Share of all shots that were dunks.|%|pbp_fga|1
putback_rate|Putback share|Share of shots that were tips or his own quick putbacks.|%|pbp_fga|NA
blkd_pct|Twos that get blocked|Share of his two-point attempts that were blocked.|%|fga2|0
blkd_rim_pct|Rim attempts that get blocked|Share of his rim attempts that were blocked.|%|rim_a|0
ftr|Free throw rate|Free throw attempts per 100 field goal attempts.|per 100 FGA|fga|1
fta100|Free throws per 100|Free throw attempts per 100 possessions.|per 100|poss_on|1
trips100|Trips to the line per 100|Trips to the free throw line per 100 possessions.|per 100|poss_on|1
and1_pct|And-one share of trips|Share of trips that were one shot after a made basket.|%|trips|1
tr_rate|Transition share of shots|Share of shots taken in transition (clock-based estimate).|%|pbp_fga|NA
tr_pps|Transition points per shot|Points per transition shot.|points|tr_a|1
late_rate|Late-clock share of shots|Share of shots 24+ seconds into the possession.|%|pbp_fga|NA
late_pps|Late-clock points per shot|Points per late-clock shot.|points|late_a|1
shot_sec|Seconds before shooting|Average seconds into the possession when he shoots.|seconds|timed|NA
# Shooting
tpa100|Threes attempted per 100|Three-point attempts per 100 possessions.|per 100|poss_on|1
tpm100|Threes made per 100|Made threes per 100 possessions.|per 100|poss_on|1
tp_pct|3P%|Three-point percentage.|%|tpa|1
tp_sh|3P%, shrunk|Three-point percentage pulled to average on few attempts.|%|tpa|1
tp_true|Projected 3P%|Next-season college 3P% predicted from 3P%, FT% and volume.|%|tpa|1
tpm_true100|Projected threes made per 100|Three-point volume times projected 3P%.|per 100|poss_on|1
tpa_x_ft|Three-point volume x FT%|Threes attempted per 100 times shrunk FT%.|index|poss_on|1
ft_pct|FT%|Free throw percentage.|%|fta|1
ft_sh|FT%, shrunk|Free throw percentage pulled to average on few attempts.|%|fta|1
career_tp_pct|Career 3P%|Three-point percentage over all college seasons so far.|%|career_tpa|1
career_tp_sh|Career 3P%, shrunk|Career three-point percentage pulled to average on few attempts.|%|career_tpa|1
career_ft_pct|Career FT%|Free throw percentage over all college seasons so far.|%|career_fta|1
career_ft_sh|Career FT%, shrunk|Career free throw percentage pulled to average on few attempts.|%|career_fta|1
career_ts|Career true shooting|True shooting over all college seasons so far.|%|career_min|1
# Playmaking
ast40|Assists per 40|Assists per 40 minutes.|per 40|min|1
ast100|Assists per 100|Assists per 100 possessions.|per 100|poss_on|1
ast_pct|Assist rate|Share of team-mates' baskets he assisted while on court.|%|poss_on|1
ast_tov|Assists per turnover|Assists divided by turnovers.|ratio|tov|1
ast_tov_sh|Assists per turnover, shrunk|Assists per turnover, steadied for small counts.|ratio|tov|1
ast_usg|Assists for his usage|Assist rate divided by usage.|ratio|poss_on|1
ast_rim_share|Assists to rim shots|Share of assists that led to rim baskets.|%|pbp_ast|NA
ast_three_share|Assists to threes|Share of assists that led to threes.|%|pbp_ast|NA
ast_rim100|Rim assists per 100|Assists to rim baskets per 100 possessions.|per 100|poss_on|1
ast_three100|Assisted threes per 100|Assists to threes per 100 possessions.|per 100|poss_on|1
ast_dunk_share|Assists to dunks|Share of assists that led to dunks.|%|pbp_ast|NA
ast_tr_share|Assists in transition|Share of assists that came in transition.|%|pbp_ast|NA
tov40|Turnovers per 40|Turnovers per 40 minutes.|per 40|min|0
tov100|Turnovers per 100|Turnovers per 100 possessions.|per 100|poss_on|0
tov_pct|Turnover rate|Turnovers per 100 plays used, assists not counted.|%|tsa|0
tov_touch|Turnovers per touch|Turnovers per 100 plays used, assists counted.|%|touches|0
live_tov_share|Live-ball turnover share|Share of his turnovers that were steals.|%|pbp_tov|0
live_tov100|Live-ball turnovers per 100|Turnovers that were steals per 100 possessions.|per 100|poss_on|0
touches100|Plays used per 100|Shots, trips, turnovers and assists per 100 possessions.|per 100|poss_on|NA
box_creation|Box Creation|Ben Taylor's estimate of open shots created for team-mates per 100.|per 100|poss_on|1
off_load|Offensive load|Ben Taylor's estimate of plays he had a direct hand in per 100.|per 100|poss_on|NA
ctov|Turnovers per load|Turnovers as a share of offensive load.|%|poss_on|0
# Defence and activity
stl_pct|Steal rate|Share of opponent possessions ending in his steal.|%|poss_def|1
blk_pct|Block rate|Share of opponent two-pointers he blocked.|%|poss_def|1
stl40|Steals per 40|Steals per 40 minutes.|per 40|min|1
blk40|Blocks per 40|Blocks per 40 minutes.|per 40|min|1
stl100|Steals per 100|Steals per 100 opponent possessions.|per 100|poss_def|1
blk100|Blocks per 100|Blocks per 100 opponent possessions.|per 100|poss_def|1
stocks100|Steals plus blocks per 100|Steals plus blocks per 100 opponent possessions.|per 100|poss_def|1
stocks_pf|Steals and blocks per foul|Steals plus blocks per foul, steadied for small counts.|ratio|pf|1
stl_pf|Steals per foul|Steals per foul, steadied for small counts.|ratio|pf|1
stl_blk|Steal and block combination|Square root of steal rate times block rate; high only if both are.|index|poss_def|1
pf40|Fouls per 40|Personal fouls per 40 minutes.|per 40|min|0
pf100|Fouls per 100|Personal fouls per 100 opponent possessions.|per 100|poss_def|0
oreb_pct|Offensive rebound rate|Share of available offensive rebounds he took.|%|poss_on|1
dreb_pct|Defensive rebound rate|Share of available defensive rebounds he took.|%|poss_def|1
treb_pct|Rebound rate|Share of all available rebounds he took.|%|poss_on|1
oreb_share|Offensive share of rebounds|Share of his rebounds that were offensive.|%|reb|NA
reb40|Rebounds per 40|Rebounds per 40 minutes.|per 40|min|1
blk_jump_share|Blocks on jump shots|Share of his blocks that came on jump shots.|%|pbp_blk|1
stl_score_pct|Steals he turned into a basket|Share of steals he scored from himself within 7 seconds.|%|pbp_stl|1
career_stocks40|Career steals and blocks per 40|Steals plus blocks per 40 over all college seasons so far.|per 40|career_min|1
career_ast_tov|Career assists per turnover|Assists per turnover over all college seasons so far.|ratio|career_min|1
pos_est|Estimated position|1 (point guard) to 5 (centre), from rebounds, blocks and assists only.|1-5|min|NA
# Context
sos|Schedule strength|Average opponent rating, weighted by his minutes.|points|g|NA
team_rtg|Team rating|Team's schedule-adjusted margin per game.|points||1
team_rank|Team rank|Team's rank by that rating.|rank||0
team_win|Team win percentage|Team's win percentage in the games on file.|%||1
team_ppp|Team offence|Team points per 100 possessions.|per 100||1
pace|Team pace|Team possessions per game.|poss/game||NA
bpm_top50|BPM v top-50 teams|BPM against teams rated 1-50, adjusted for opponent.|pts/100|min_top50|1
bpm_top100|BPM v top-100 teams|BPM against teams rated 1-100, adjusted for opponent.|pts/100|min_top100|1
top50_drop_sh|Change v top-50 teams|BPM against top-50 teams minus his overall BPM, pulled to zero on few minutes.|pts/100|min_top50|1
top100_drop_sh|Change v top-100 teams|BPM against top-100 teams minus his overall BPM, pulled to zero on few minutes.|pts/100|min_top100|1
ts_top100|True shooting v top-100 teams|True shooting against teams rated 1-100.|%|tsa_top100|1
bpm_weak|BPM v weak teams|BPM against teams rated below 150, adjusted for opponent.|pts/100|min_weak|1
bpm_close|BPM in close games|BPM in games decided by 8 or fewer, adjusted for opponent.|pts/100|min_close|1
close_drop_sh|Change in close games|BPM in close games minus his overall BPM, pulled to zero on few minutes.|pts/100|min_close|1
bpm_away|BPM away from home|BPM in road and neutral games, adjusted for opponent.|pts/100|min_away|1
best_q|Best-games BPM|Average game BPM in his best quarter of games.|pts/100|g10|1
worst_q|Worst-games BPM|Average game BPM in his worst quarter of games.|pts/100|g10|1
game_sd|Game-to-game spread|Standard deviation of his game BPM.|pts/100|g10|0
good_game_pct|Share of good games|Share of games with a BPM of +5 or better.|%|g10|1
gs_best_q|Best-games game score|Average game score in his best quarter of games.|points|g10|1
gs_worst_q|Worst-games game score|Average game score in his worst quarter of games.|points|g10|1
gs_cv|Game score variation|Spread of his game scores relative to the average.|ratio|g10|0
cl_ts|Clutch true shooting|True shooting in the last 5 minutes or overtime, within 6 points.|%|cl_tsa|1
cl_ts_drop_sh|Clutch shooting change|Clutch true shooting minus overall, pulled to zero on few attempts.|% pts|cl_tsa|1
cl_shot_share|Share of shots in the clutch|Share of his shots that came in the clutch.|%|pbp_fga|NA
garb_share|Share of shots in blowouts|Share of his shots after half-time with a 20+ point margin.|%|pbp_fga|NA
pts_share|Share of team points|His points over team points in games he played.|%|g|1
reb_share|Share of team rebounds|His rebounds over team rebounds in games he played.|%|g|1
ast_share|Share of team assists|His assists over team assists in games he played.|%|g|1
stock_share|Share of team steals and blocks|His steals and blocks over the team's in games he played.|%|g|1
best_mate_bpm|Best team-mate's BPM|Highest BPM among team-mates with at least a quarter of the minutes.|pts/100||NA
mates_bpm|Team-mates' BPM|Minutes-weighted BPM of regular team-mates.|pts/100||NA
bpm_over_mates|BPM above team-mates|His BPM minus his regular team-mates' average.|pts/100|min|1
# Minutes load
mpg|Minutes per game|Minutes per game.|minutes|g|1
min_share|Share of minutes when he played|Share of available minutes in games he played.|0-1|g|1
min_team_pct|Share of all team minutes|Share of available minutes over all team games, missed games included.|%||1
g_share|Share of team games played|Games played over team games on file.|0-1||1
start_pct|Share of games started|Games started over games played.|%|g|1
# Trajectory
late_bpm|BPM, second half of season|BPM in the later half of his season, adjusted for opponent.|pts/100|min_late|1
imp_bpm|BPM change within the season|Later-half BPM minus earlier-half BPM, adjusted for opponent.|pts/100|min_late|1
imp_bpm_sh|BPM change within season, shrunk|The same change pulled to zero on few minutes.|pts/100|min_late|1
imp_ts|True shooting change in season|Later-half true shooting minus earlier-half.|% pts|min_late|1
imp_usg|Usage change within the season|Later-half usage minus earlier-half.|% pts|min_late|1
imp_ast|Assist rate change in season|Later-half assist rate minus earlier-half.|% pts|min_late|1
imp_mpg|Minutes change within the season|Later-half minutes per game minus earlier-half.|minutes|min_late|1
n_seasons|College seasons played|Division I seasons with minutes, this one included.|seasons||NA
has_prior|Has an earlier college season|1 if he played an earlier Division I season.|0/1||NA
n_schools|Schools played for|Number of Division I schools so far.|schools||NA
transfer|Changed school this season|1 if he was at another school last season.|0/1||NA
prev_gap|Years since last season|Seasons between this one and his previous one.|years||NA
extra_years|Class year minus seasons played|Redshirt or missed seasons: class year minus seasons played.|years||NA
first_est_bpm|First-season estimated BPM|Estimated BPM in his first college season, if there was an earlier one.|pts/100||1
prev_est_bpm|Last season's estimated BPM|Estimated BPM in his previous college season.|pts/100|prev_min|1
yoy_est_bpm|BPM change from last season|Estimated BPM minus last season's.|pts/100|prev_min|1
yoy_ts|True shooting change, last season|True shooting minus last season's.|% pts|prev_min|1
yoy_pts40|Points per 40 change|Points per 40 minus last season's.|per 40|prev_min|1
yoy_use40|Plays used per 40 change|Shots, trips and turnovers per 40 minus last season's.|per 40|prev_min|1
yoy_ast40|Assists per 40 change|Assists per 40 minus last season's.|per 40|prev_min|1
yoy_reb40|Rebounds per 40 change|Rebounds per 40 minus last season's.|per 40|prev_min|1
yoy_stocks40|Steals and blocks per 40 change|Steals plus blocks per 40 minus last season's.|per 40|prev_min|1
yoy_tpa40|Threes attempted per 40 change|Threes attempted per 40 minus last season's.|per 40|prev_min|1
yoy_tp_sh|3P% change, shrunk|Shrunk 3P% minus last season's shrunk 3P%.|% pts|prev_min|1
yoy_ft_sh|FT% change, shrunk|Shrunk FT% minus last season's shrunk FT%.|% pts|prev_min|1
yoy_mpg|Minutes per game change|Minutes per game minus last season's.|minutes|prev_min|1
# Age and size
age|Age on draft night|Exact age on draft night (2027: to 0.1 of a year).|years||0
age_exact|Birth date known|1 if the age comes from a birth date, 0 if from a rounded age.|0/1||NA
cls|Class year|1 freshman to 4 senior (5 for a fifth year).|1-5||0
is_fr|Freshman|1 if a freshman.|0/1||NA
age_vs_class|Age against his class|Age minus the average draftee in the same class year.|years||0
ht|Height, current model|Height the current model uses: ESPN's NBA listing for past picks, college listing for 2027.|inches||1
ht_col|Height, college listing|Height as listed by his college; the same source every year.|inches||1
wt|Weight, college listing|Weight as listed by his college (last listing).|pounds||NA
bmi|BMI|Weight for height, from college listings.|kg/m2||NA
wt_ht|Weight for his height|Weight minus the average draftee of the same height.|pounds||NA
bpm_x_young|BPM x youth|BPM times years younger than 22, pulled in on few minutes.|index|min|1
usg_x_young|Usage x youth|Usage above average times years younger than 22.|index|min|1
stocks_x_young|Steals and blocks x youth|Steals plus blocks per 100 times years younger than 22.|index|min|1
min_x_young|Minutes x youth|Minutes per game times years younger than 22.|index|g|1
# Shot location
dist2|Average distance of twos|Average feet from the rim on located two-pointers.|feet|xy_two|NA
dist3|Average distance of threes|Average feet from the rim on located threes.|feet|xy_three|NA
deep3_share|Deep threes|Share of located threes from 25 feet or more.|%|xy_three|1
corner3_share|Corner threes|Share of located threes from the corners.|%|xy_three|NA
long2_share|Long twos|Share of located two-point jumpers from 14 feet or more.|%|xy_mid|NA
floater_share|Short jumpers and floaters|Share of located two-point jumpers inside 10 feet.|%|xy_mid|NA
"""
D = []
for ln in TXT.strip().splitlines():
    if ln.startswith("#"): grp = ln[2:]; continue
    a = ln.split("|"); assert len(a) == 6, ln
    D.append(dict(column=a[0], label=a[1], description=a[2], unit=a[3], group=grp, denominator=a[4], higher_is_better=a[5]))
AGE_ADJ = ["bpm", "obpm", "dbpm", "est_bpm", "usg", "ts", "ts_over_usg", "pts100", "self_pts100", "smoe_sh", "ftr", "fta100", "tpar", "tpa100", "tp_true", "ft_sh", "rim_rate", "rim_sh", "mid_sh", "mid_rate", "unast_pct", "rim_pressure", "dunk40", "dunk_share",
           "ast_pct", "ast_tov_sh", "tov_pct", "box_creation", "off_load", "stl_pct", "blk_pct", "stocks100", "pf100", "oreb_pct", "dreb_pct", "treb_pct", "mpg", "best_q", "bpm_top100", "gs_avg", "pts_share", "wt"]
HT_ADJ = ["bpm", "blk_pct", "stl_pct", "stocks100", "oreb_pct", "dreb_pct", "treb_pct", "ast_pct", "ast_tov_sh", "tov_pct", "tpa100", "tp_true", "ft_sh", "ts", "rim_sh", "rim_rate", "dunk40", "self_pts100", "unast_pct", "box_creation", "usg", "pf100"]


def finish_dictionary(path):
    B = {d["column"]: d for d in D}; rows = list(D)
    for keys, suf, tail, what, grp in ((AGE_ADJ, "_age", " for his age", "a straight-line norm for draftees of the same age", "Age adjusted"), (HT_ADJ, "_ht", " for his height", "a straight-line norm for draftees of the same height", "Height adjusted")):
        for k in keys:
            b = B[k]; lab = b["label"] + tail
            if len(lab) >= 40: lab = b["label"].replace(", shrunk", "").replace("Defensive", "Def.").replace("Offensive", "Off.").replace("Self-created", "Own").replace("Share of shots at the rim", "Rim share of shots").replace("Steals plus blocks", "Stocks").replace("True shooting above usage norm", "TS above usage norm") + tail
            rows.append(dict(column=k + suf, label=lab, description=f"{b['label']} minus {what} (college listings, full seasons).", unit=b["unit"], group=grp, denominator=b["denominator"], higher_is_better=b["higher_is_better"]))
    long = [r["column"] for r in rows if len(r["label"]) >= 40]; dup = len(rows) - len({r["column"] for r in rows})
    names = {r["column"] for r in rows}; bad = [r["column"] for r in rows if r["denominator"] and r["denominator"] not in names]
    if long or dup or bad: print("dictionary problems: long", long, "dup", dup, "denominator", bad)
    with open(path, "w", newline="") as f: w = csv.DictWriter(f, fieldnames=list(D[0])); w.writeheader(); w.writerows(rows)
    return [r["column"] for r in rows]
