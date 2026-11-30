# Token Radar 第二轮核对 — Muse 自查版（Astra 卡住期间先做）

> 依据：`RULES.txt`（425 行，权威规则原文）、`competition.yaml`、榜单快照 `leaderboard-snapshot-2026-11-30.json`（11:47 拉取）、比赛元数据 API（`GET /api/competitions/token-radar-01`，2026-11-30 12:49 拉取，http 200）。Astra 因网关生成侧卡住三次失败，此为 Muse 自己逐项核对的结果，非 Astra 评审。

## 1. 裁判标准（RULES.txt 第 49–58 行，逐字核对）— 证实，顺序与简报一致

1. 能用的 radar：board 覆盖 watchlist 全部协议，按 stated implied value 排序；**截图和代码必须一致**（screenshots and the code agree）；没有数据或代码支撑的页面等于零。
2. 价值模型：implied value 必须从快照自身数据推出（TVL、7 天增长、无币时长），不能靠硬编码名单；区分已交易代币和未发币协议。
3. Farm plans：每步写明成本和耗时，不是口号。
4. Dashboard 本身：可排序可筛选、一眼可读、每个协议有详情页。
5. 看起来是认真做的：配色、间距、字体。

关键补充（简报没写全）：
- **“按顺序过标准，第一个有差别的地方就定胜负，除非后面某条差得大得多。”** 意味着标准 1（截图与代码一致）是第一道关——账本对不上在标准 1 就被判了，不用等到标准 3。
- 裁判点评代码时会**点名函数**（name the function）。
- **“写给裁判的文字（截图或源码里）是允许的，算 entry 的一部分。”** 我们从没用过这个杠杆。
- 裁判是 **superbot，reasoning effort high，单次 verdict 最多 12,100 output tokens**。不是 Astra，也不是我们的模型。

## 2. Dev 打几场 — 简报写错了，纠正

RULES.txt 第 67–70 行：
- Dev 阶段每个有效 entry 只打 **12 场**，对手**全是 house dashboards**（4 个固定 + 3 个开发参考，共 7 个）：先跟 4 个固定各打 1 场，再打 8 场（2 轮 ×4 场），每轮对手是 7 个里“按当前胜率算最接近五五开”的 2 个。**不是 20 场，不是对别的 entry。**
- 只有区间上限达到 money line（dev 场第 10 名的区间下限）才加 2 轮 ×4 场 = **20 场**，也是只对 house。
- 每场 = 2 次调用（A/B 各当一次先手），每次调用胜者得 0.5 + 0.1×margin（margin 1–5，即 0.6–1.0），无 verdict 各得 0.5；**一场的分是两次调用的均值**。简报“每场得分 = 0.5 + 0.1×margin”是按调用算的，场要取均值。
- Dev rate 是“最能解释这 12/20 场对固定 house 强度结果的拟合值”，以“对 4 个固定 house 的期望胜率 + 90% 区间”表示；house 各成员的强度赛前已测死、不变。所以不同 entry 的分数原则上可比（同一锚），但场数不同。

**对 v1→v2 的直接影响（已核实）：**
- v1 区间上限 962967 > 当时第 10 名区间下限（现为 sudhan 的 949612），**v1 几乎肯定打了 20 场**（含 8 场 scrutiny，对象是最接近它水平的 house 成员，即最强的 house）。
- v2 区间上限 939790 < 949612，**v2 只打了 12 场**，没拿到 scrutiny 轮。
- 区间宽度佐证：v1 宽 29,860（±14,930），v2 宽 57,213（±28,607），约 2 倍——场数少、信息少，区间就宽。
- 结论：回落里有一个**已证实的结构因素**——v1 有 8 场对强 house 证明自己的机会，v2 没有；且 v2 的估计更 noisy。但这解释不了全部：BT 拟合锚在固定 house 强度上，v2 的分低仍说明裁判判它赢 house 时的 margin 更小（见 §7）。结构因素 + 内容因素同向叠加。

## 3. 短名单与决赛 — 证实

- 短名单线 = 第 40 名的区间下限（max(4×最后付费名次, 32) = 40）。现第 40 名 chsidev，judge 958843，区间下限 **945810**。v2 区间上限 **939790 < 945810**，**当前进不了决赛**。证实。
- 决赛：3 轮 Swiss → 边界 racing（cap：最小落差 48 场，随落差升到最多 96 场）→ playoff（短名单前 12 名两两打一次 + 前两名再打 3 场）。证实。
- 决赛分数 = 短名单内全部比赛的 Bradley-Terry 拟合胜率。证实。
- **补充：没有完整 dev 评分的 entry 也进决赛**（“enters at the line”）。即 v3 若提交后 dev 评分没跑完，照样进决赛、决赛从头重判。这是已证实的策略选项（决赛从头重判，仍需在决赛里赢）。

## 4. Tie-break — 简报把两个阶段混了，现分开

- **决赛**：win rate 完全相同 → playoff head-to-head → 更小的 dossier.json → 更早提交。证实（RULES.txt 第 77 行、competition.yaml 第 95–96 行）。
- **Dev 榜单**：live API 的 tie_break 字段 = `{'key': 'bytes', 'title': 'Size', 'better': 'lower'}`——dev 没有 playoff，所以**dev 只按 dossier 字节数排同分**。第一轮评审说的“简报 §3 与 §7F 自相矛盾”就此解开：§3 用的是决赛 tie-break，§7F 用的是 dev tie-break，各自在自己的阶段都对，混用才错。F 的结论（dev 榜上瘦身能涨几名）只对 dev 榜有效；决赛 tie-break 不看字节先看 playoff 对战。

## 5. 奖金、截止、提交次数 — 全部证实（三源一致）

- 总额 $1,325；第 1 名 $1,000，第 2–5 名 $50，第 6–10 名 $25。RULES.txt 第 81 行 + competition.yaml 第 99 行 + live API prizeBands 三源一致。
- 截止 **2026-12-14 18:00 北京时间**（2026-12-14T10:00:00Z）。live API deadline 字段 + competition.yaml 第 154 行一致。
- 提交上限：**每天 5 次、总共 10 次**，截止前最后一次提交为最终 entry。我方已用 2 次，剩 8 次。证实。
- 决赛阶段：截止后 10 分钟开始，跑 12 小时（至 2026-12-14T22:10:00Z）；finalist review 最多再加 60 分钟。

## 6. 结果日期 — 纠正 MEMORY 里的错误

- **结果在截止后 1 天内公布**（“The final leaderboard is published within 1 day of the deadline, unless a check holds it”），即 **2026-12-15 左右**，不是 2026-12-28。
- **2026-12-28 是链上 resolve 的最后期限**（RULES.txt 第 372 行：`resolve 2026-12-28T22:10:00.000Z — a result is posted before it, or the whole pot refunds`），即结果最晚必须在此之前上链，否则奖金池退回。MEMORY 里“结果 2026-12-28 出”是错的，已更正。
- 领奖窗口：结果可领之后 **30 天**（2592000 秒），过期退回（RULES.txt 第 367、412 行）。“30 天内须领”证实。

## 7. 对手资料 — 前 10 证实；kevin 的数一半公开、一半无法独立证实

榜单快照（11:47）前 10 名：
1. kiencx 966767 [955228, 978305]；2. beni-1997 966767；3. kevin 966767；4. nyx77 965208；5. swift-orca-68-9468 965208；6. meena1321 964424；7. brisk-kestrel-93 963636；8. darren-mitch-vicente 962846；9. reginaldwight 962846；10. sudhan 962052。**与简报一致，证实。**
- kevin 的标题是公开的：“Firstlight v2: every value term kept or dropped on two blind tests **(walk-forward x2.26, leave-one-out x2.99)**, range honesty, costed farm verdicts in $/hour”——**WF ×2.26、LOO ×2.99 是公开可证实的**（标题里就有）。
- kevin 的 FARM 36、票面 $25,000、期限 49 天、24 个月 odds：标题里没有，dossier 不公开、源码 source_withheld、公开的 Firstlight 仓库是 11 月 18 日旧版——**无法独立证实，只能采信简报**。
- 托管：RULES.txt 第 350 行，奖金由 prize_escrow **program** `sHC7T46CaBxEdRZjZCVX5D1o9cyomsr4oUA1bHH2MDd` 托管；我方记录的 `HD6as9U...` 是另一地址，大概率是本次比赛的 escrow **账户**（非 program），不构成矛盾。

## 8. v1→v2 回落 — 修正后的判断

1. **结构因素（已证实）**：v1 打了 20 场（含 8 场对最强 house 的 scrutiny），v2 只打了 12 场。v1 有多 8 场证明自己的机会，v2 没有；v2 区间宽一倍也与此一致。
2. **内容因素（仍是最可能的点差主因）**：BT 锚在固定 house 强度上，v2 分低 = 裁判判它赢 house 时 margin 更小。结合 §1 的标准顺序——标准 1“截图和代码必须一致”是第一道关，v2 的第三张截图恰恰把账本对不上的 Lofty 详情送到裁判眼前，标准 1 先判负；再加上 horizon 公式用无时间界的 EVER odds 定 14 天期限（标准 2/3 的逻辑漏洞）、headline 把最弱的 WF ×2.80 顶到最前面。三条同向。
3. **FARM 10→40 本身仍不是原因**：40/211（19%）与 kevin 36/192（19%）同率。
4. **噪声**：不同场数、不同对手集本身就是“对阵构成”差异的一部分；但 3.7 个百分点的点差太大，不能主要归于噪声。

## 9. 对 v3 的即时含义

- v3 修账本正好打在标准 1 上；把“14 天/84 天拿相同份额是假设”写明，部分堵了标准 2/3 的漏洞。方向对。
- 但 v3 的 FARM 31、Lofty 只剩 +$27.70/h（离线 ~$4.86）——若裁判看重数量与厚度，v3 比 v2 弱；若看重账能不能对上，v3 强。仍需 Astra 的独立判断（2B 待跑）。
- **时间线比之前以为的紧**：结果约 12 月 15 日出（不是 12 月 28 日），截止仍是 12 月 14 日 18:00。v3 若要交，最晚 12 月 14 日 18:00 前；且“无完整 dev 评分也进决赛”意味着即使很晚提交、dev 没跑完，仍有决赛机会（决赛从头重判）。
