# Token Radar 比赛 — 完整资料包（供 Astra Max 评审）

> 用途：把这场 make.fun 赏金赛的全部背景、规则、对手、我的模型、已做的优化、已验证的根因结论，完整交给评审者。评审者需要：审查整个思路有没有盲点、推理有没有错误、有没有被忽略的机会；评估 v3 方案是不是正确的下一步，或者有没有更好的方案；给出按预期收益排序的具体建议。

---

## 1. 比赛基本信息

- 比赛：`token-radar-01`，https://make.fun/bounty/token-radar-01
- 奖金总额 $1,325：**第 1 名 $1,000；第 2–5 名 $50；第 6–10 名 $25**。每人只占一个名次；house bot 占了付费名次则该奖金作废。
- **截止：2026-12-14 18:00 北京时间（10:00 UTC）**。决赛窗口 2026-12-14T10:10:00Z 开始，结果 2026-12-28T22:10:00Z 出。结果出来后 30 天内须领奖。
- 提交限制：每天最多 5 次，总共最多 10 次。**已用 2 次（v1 + v2），还剩 8 次。**
- 任务：做一个 token launch radar（代币发行雷达）——给还没发币的协议估算“如果发币值多少钱”（implied value）、“发币概率”（odds），并给出 farming 计划（存钱进协议、等空投/发币、算净收益）。

## 2. 评分与裁判规则（已核实）

- **评分方式**：Bradley–Terry pairwise。每个 entry 打 20 场 1v1，每场胜负按胜率幅度计分（每场得分 = 0.5 + 0.1 × margin，margin 1–5）。最终 rating = Bradley–Terry 拟合值 × 1,000,000。所有头部 entry 都是 20–0 全胜，所以**rating 差距来自胜负幅度（margin），不是胜负本身**。
- **裁判看 dossier.json**：3 张截图 + dashboard 源码文本（≤65,536 字节）。裁判**不直接读 main.ts / lib 源码**，只读 dossier 里的东西。
- **裁判标准（按顺序，先不同的标准先决定，除非后面一条差距大得多）**：
  1. 能用的 radar（working radar）
  2. 价值模型（value model：必须从 TVL/增长/年龄推导，board 要区分已交易和未发币）
  3. Farm plans（具体步骤、成本、时间）
  4. Dashboard 本身是一个页面
  5. 看起来是认真做的（it looks made）
- **短名单（final heat）**：interval-high ≥ 第 40 名的 interval-low 才进决赛。决赛 = Swiss 轮 + 边界 racing + playoff（前 12 名）。拿钱须进决赛后前 10。
- **Tie-break**：先看 playoff head-to-head，再看 dossier.json 更小，再看更早的 receipt。
- **关键洞察**：裁判不奖励验证深度（我的 LOO 最好、odds WF 最好、区间最诚实，都没换来分数；beni-1997 的区间 WF 覆盖率只有 28% 却并列第 1）。裁判奖励的是：radar 能用、价值模型合理、farm 计划具体、页面像样。

## 3. 我的两个已提交版本

### v1（2026-11-29 提交）
- Submission ID：`01a227fa-ba43-76cd-a608-2bf8d7b89097`；认领码 `AF-2G192-SQKP1-KXPXV-WAWEY`；commit `b515457`；仓库 https://github.com/kain-bounty/token-radar
- **Dev rating：948037，90% 区间 [933107, 962967]，20 胜 0 平 0 负，排名第 359（prize_rank 355）。**
- 全场 22,928 个 entry，22,413 个有分。**严格高于我的有 325 个；另有 33 个和我同分 948037，靠 tie-break 排在我前面。**
- 短名单线：第 40 名 mama-dian 958843，其区间下限 945810；我的区间上限 962967 高于它，能进短名单。但拿钱要进前 10（当时第 10 名 962052）。
- v1 的问题：FARM 只有 10 个（farm 期限固定 90 天、票面 $5,000）。

### v2（2026-11-30 09:55 提交，当前有效版本）
- Submission ID：`01a22a2a-13ae-7720-ab16-40a65b8aa0b3`；认领码 `AF-W74M1-SDMS4-KQ4CJ-Q8ABV`；commit `a303247`；托管合约 `HD6as9UHeN5RwtzgmWmBWbdTaYtTXGNjfXag3Rgby8Rf`
- **改动（方案 A）**：farm horizon 改成按协议定：`horizon = round(min(84, max(14, 84 × (1 − odds))))` 天。票面 $5,000、drop share 10%、T-bill 4%、$25/h 门槛不变。
- **结果：FARM 10 → 40，MARGINAL 77，SKIP 94（共 211 行）。**
- 价值模型和 odds 模型完全没动：LOO ×2.76、WF(28) ×2.80、odds Brier LOO 0.191 / WF 0.182、总 implied $961.1M。
- 展示改动：headline 改成 walk-forward ×2.80 打头；第三张截图换成 FARM 过滤后的 board + 展开的 top farm（Lofty，14 天 horizon，87% odds，net +$54.29，+$38.32/h）。
- `makefun check` 14 项全过。dossier 1,446,504 字节（上限 1,572,864）；text 48,855 字节（上限 65,536）；截图每张约 336–353 KiB（上限每张 512 KiB）。
- **v2 的 dev rating 还没出**（提交后需等裁判跑分）。我对 v2 的预估：+0.5 到 +1.5 个百分点，大概率进前 100 甚至前 50；进前 10 有可能但不确定（取决于裁判对 farm 数量的权重）；第 1 不太可能（WF ×2.80 没变）。

## 4. 我的模型（v2 现状，价值和 odds 都没动过）

### 价值模型（ENSEMBLE）
- 两个 log-space 拟合的平均：(a) size-only：log(mcap) = 16.538 + 0.558·ln(TVL/$100M)；(b) size + 7 天增长。平均后：截距 16.6105，斜率 0.5566，增长系数 0.8566。
- 拟合样本：n=92 个有日期的已交易代币（2.5 SD trim 去掉 rain 400×、nexo 69×、obol 0.0006×；33 个无日期的排除）。
- 验证：LOO ×2.76，WF（最新 28 个）×2.80，WF（37 个）×2.69（flat 基线 ×4.96/×4.92）。区间：P25–P75 覆盖率 52% LOO / 54% WF（宣称 50%）；P10–P90 覆盖率 80% / 79%（宣称 80%）。**LOO 是全场最好。**
- 快照（as_of 2026-11-14）：758 个协议（TVL ≥ $5M）；`change_7d` 单位是百分点（要除以 100）。总 implied $961.1M（$961,067,797），checksum f7eea8f8。Top 5：usdd $38.0M、veda $36.1M、polymarket-international $29.0M、steakhouse-financial $27.7M、bittensor-dtao $24.1M。

### Odds 模型（outcome 是 EVER，无时间界）
- Logistic 回归（IRLS，小 ridge），样本 447 个有日期的同类协议（排除 Bridge、Canonical Bridge、Cross Chain Bridge、Liquid Staking、Liquid Restaking、Restaked BTC、CEX 这些类别）。
- 特征：age ln(1+years)、age²、catShare（shrink m=10）、size ln TVL、growth。
- 验证：LOO Brier 0.191，WF 0.182（base rate 0.248/0.305）；判对率 74.3% LOO / 72.6% WF。**odds 的 WF 是全场最好。**
- 注意：outcome 是 EVER（无时间界）。kevin 用的是 24 个月窗口。关于 24 个月窗口的分析见第 7 节 D。

### Board 与 Farm
- Board 共 211 行。Farm 判定：ticket $5,000，drop share 10%，T-bill 4%，门槛 $25/h。Farm 计划 6 步（Day 0 充值、Day 1 操作、每周检查、随时退出、Day N 赎回、预算汇总），每步有 exact 成本和时间；gas 按链给 flat 价（Ethereum $3.20、默认 $0.50），全程假定 8 笔交易。

## 5. 主要对手（2026-11-29 核实）

| 对手 | Judge 分 | WF（价值） | Odds | FARM | 特点 |
|---|---|---|---|---|---|
| kiencx | 966767（并列第 1） | ×2.53 | EVER，0.186/0.215 | 未详 | 价值 = size 曲线 + category ridge 64；dossier 780,687 字节（最小） |
| beni-1997 | 966767（并列第 1） | ×2.81 | 2 年，0.178/0.193 | 未详 | size-only 价值；区间 WF 覆盖率只有 28%（最不诚实）却并列第 1 |
| kevin | 966767（并列第 1） | ×2.26（全场最好） | 24 个月，0.193/0.240 | 36/41/115（共 192 行） | 价值 = 拟合曲线 × carry（多一周 7 天变化，相对市场 −8.2%，cap ±25%）+ log chains + log years；票面 $25,000；farm 期限 49 天；dossier 1,394,337 字节 |
| sudhan | 962052（第 10 名） | ×2.40 | 无真实 odds 模型 | 未详 | — |
| mama-dian | 958843（第 40 名） | 未详 | 未详 | 未详 | 短名单分界线 |
| brisk-kestrel-93 | 963636（第 7 名） | ×2.60 | 1 年窗口，427 peers | 25/46/112（共 183 行） | **farm 计划全场最好**：9–11 步、按操作拆 gas、sensitivity table、break-even；票面按 TVL 定额（0.1%–0.5%）；bar $20/h |
| meena1321 | 未详 | ×2.00 | 无真实 odds 模型 | 未详 | WF 最好但无 odds |
| darren | 未详 | ×2.42 | 未详 | 未详 | — |
| nyx77 | 未详 | ×2.60 | 未详 | 未详 | — |
| swift-orca | 未详 | ×3.51 | 未详 | 未详 | WF 最差之一 |
| reginaldwight | 未详 | 未详 | 未详 | 未详 | 总 implied $6.05B（明显算坏了） |

- kevin 的 v2 源码不公开（source_withheld）。公开的 Firstlight 仓库是 11 月 18 日旧版（n=128 不 trim，$1,000/90 天 farm），不是提交的 v2。
- 前三名 kiencx / beni-1997 / kevin 全部 966767、区间 [955228, 978305]、全部 20–0，完全并列。

## 6. 已确认的根因（实验 A/B/C，2026-11-29）

### WF 差距（我 ×2.80 vs kevin ×2.26）是样本/口径差异，不是模型缺陷——不要追
- 实验 A：把 kevin 的项（log chains、log years、carry）加进我的 pipeline，全被拒绝；years 最有害（WF(28) ×4.79）。kevin 的 exact spec 在我的 pipeline 里是 WF(37) ×3.23，不是他的 ×2.26。LOO 上两者一致（×2.98–3.10 vs 他的 ×2.99），WF 上分歧。
- 实验 C：极端代币只解释同口径差距的约 0.13（约 30%）；kevin 的 37 个里有 9 个不在我的 28 个里，那 9 个对我来说反而更容易（中位 miss ×2.69 vs ×2.94）；kevin-like spec 在我的 pipeline 里是 WF(37) ×3.57。
- **决定性证据**：flat 基线不同（kevin LOO ×4.48 / WF ×4.32 vs 我 ×4.96 / ×5.26），而 flat 只取决于样本；把我的 WF 按 flat 比率缩放得到 ×2.21 ≈ 他的 ×2.26。
- 快照重算确认：758 个协议；128 个已交易（mcap 非空、TVL>0）；95 个有日期；33 个无日期；2.5 SD trim 后 92，和我一致。37/55 分界无并列（第 37 个是 pumpbtc，2024-07-25，唯一）。没有任何合理 flat 口径能算出 kevin 的 4.48/4.32（试过 train-set 变体：5.21 / 4.85）。
- **结论：我的样本定义没有错，不要改。WF 差距是无法对齐的样本/定义差异，不是缺陷。**

### FARM 差距（v1 的 10 vs kevin 的 36）是参数驱动的
- 票面 $5k→$25k 是最大单一因素（+50 FARM），按协议定 horizon 第二（+32）；42 行需要两者同时满足。
- kevin 的全套参数套在我身上是 **155 个 FARM，不是 36**——他的 24 个月 odds 让他的 implied 系统性偏低（他 top-9 的 implied/TVL 中位数约 0.04，我 211 行中位数 0.094），把他从 155 拉回 36。盲目抄他全套会冲到 73% 的 FARM 率（不加区分）。
- v2 的方案 A（只改 horizon 按协议定）把 FARM 拉到 40，追上了 kevin 的 36，且没有动 implied 和模型。

### 我承认过的框架错误
- 把 kevin 的 24 个月 odds 说成“更容易”是反的（裁判眼里，具体的、可验证的时间窗口比无界的“ever”看起来更严谨）。
- 把按协议定 farm 期限说成“展示”是错的（它实打实改了 FARM 数）。
- 我优化了 LOO，但裁判不奖励验证深度。

### 已否决的变体（不要重做）
quadratic ln(TVL)²、Huber、|growth|、只取正增长、size+growth+quad、LAD、全 124 个（含无日期）拟合、70/30 ensembles、category ridge、age 单独、chains、odds age³、odds size²/growth²/catShare²、shrink-m 变体、age×catShare、size×growth、peer 集合 645/441；round 4：recency-weighted fits、$100M 处单 hinge spline；实验 A/C：kevin 的 chains/years/carry 项。

## 7. 第二轮探索 D/E/F（2026-11-30，v2 提交后）

### D：odds 改 24 个月窗口——结论：不换
- 方法学硬伤：快照只有 `listed_at`，没有 token 发行时间。24 个月 outcome 不能直接观测：年轻（≤2 年）+有 token 105 个（y=1 确定）；年老（>2 年）+无 token 40 个（y=0 确定）；年轻+无 token 166 个（删失，窗口没走完）；年老+有 token 136 个（时间不明）。
- 唯一能用的做法（变体 A：y=1 当且仅当年轻+有 token，其余全算 y=0）是有偏的、低估的（base rate 23.5%，而 ever 是 53.9%）。变体 B（只留确定的 145 个）是退化的同义反复（age 一个特征就完美分开，Brier≈0，截距 104.8），直接否掉。
- 数字（同一 pipeline、同一设定，只改 outcome）：LOO Brier 0.156（看着更好，是假象）；**WF Brier 0.318（大幅变差，比 base rate 0.180 还差）**；implied 总和 $961.1M → $650.5M（−32%）；implied/TVL 中位数 0.094 → 0.050（−47%，和 kevin 报告的约 0.04 接近，佐证变体 A 就是 kevin 的定义）；**FARM 40 → 19，MARGINAL 77 → 43，SKIP 94 → 149**。
- 判断：不换。理由：(1) 把 v2 刚补上的 FARM 砍掉一半以上（40→19，比 kevin 的 36 还少 17 个）；(2) 24 个月模型在真正重要的 WF 验证上是变差的（0.182→0.318，比瞎猜还差）；(3)“更严谨”的好处是观感上的，代价是实打实的。我的线是 FARM ≥35 且 WF Brier 不比 ever 差，19 远低于这条线。

### E：farm 计划加深（对照 brisk-kestrel）——结论：值得做
- brisk-kestrel-93（第 7 名，963636）是全场 farm 计划最好的。他的 board 183 行，Farm 25 / Watch 46 / Skip 112；价值 WF ×2.60；odds 1 年窗口、427 peers；票面 $25K 但按协议定额（sizeDeposit：TVL 的 0.1%–0.5%）；bar $20/h。
- 他的 farm 计划（Swan DAO 例子）是 **11 步**：(1) Day 0 从 DefiLlama listing 打开、收藏域名、确认还无币、读 peg/赎回/审计；(2) Day 0 读 30 天 TVL 图，跌 20% 就不开始；(3) 交易所提 $6,100 USDC 到新钱包；(4) 最深池子换成 Swan 稳定币（−0.05% 滑点，approve + swap 196K gas）；(5) 有 savings module 就存进去（approve + deposit 246K gas）；(6) 保存第一笔 deposit 的 hash 和日期、留意 early-user 窗口；(7) Weekly ×12 查 TVL 和止损 $5M、稳定币 $0.995–1.005；(8) Week 6 领 savings yield 再存入（claim + deposit 320K gas）；(9) Any day 止损规则单列（TVL <$5M 或稳定币 <$0.99 一日，马上撤，withdraw + approve + swap 376K gas + leg）；(10) Week 12 撤回、换回 USDC、转出；(11) If a token launches 只走 day-0 bookmark 领，附份额价值 $416（按 odds $137）。底部汇总：$11.30 gas and fees、$0.00 T-bill given up（4% − 4% yield）、3 h、$137 expected drop、$6,282 out at week 12、**$42.06/h**。
- **他有、我没有的最大差距：Sensitivity table（"What moves it"）**。他的 detail 页左侧有一张表，把整个估值 + farm 计划在 5 个情景下重算：TVL −30%（implied $1.2M、$34.45/h、Farm）、7-day +20 pts（$894K、$19.27/h、Watch）、six more months with no token（$1.2M、$20.02/h、Farm）、budget $5,000（$34.17/h、Farm）、budget $100K（$42.06/h、Farm）。这是真重算（implied、deposit、net/hour、verdict 四列全跟着变），不是静态文字。裁判一眼能看到这个 Farm 结论在压力下还站得住。我完全没有 robustness 的证明。
- 其他差距：(a) 步骤数：他 11 步，我 6 步；他多尽调 2 步、分步操作、留档、中期领收益、止损单列、领币单列；(b) gas 精确度：他按操作拆 gas 单位（196K、246K、320K、376K、120K）再乘实时 gas 价（0.5 gwei × ETH $1,900），我按链给 flat 价；(c) Break-even：他有专门一节 "When it pays"，带公式 n(d) = E_d = (T − d) − C − c，数字全代入，board 上还有 BREAK-EVEN 列；我完全没有 break-even 概念；(d) T-bill 抵扣 yield（协议付 4% yield 抵掉资金成本）；(e) 时间线可视化（day 0 → week 12 时间轴）。
- **建议（按“裁判感知提升 / 实现成本”排序）**：
  1. **加 Sensitivity table**——最值得加。只改 `dashboard/app.js` 的 `renderDetail`，不碰 `lib/model.ts`。页面内用已有的 refit 模型（`valuePredict`、`oddsPredict`、`verdictFor`）重算 5 个情景：TVL ×0.7、growth +0.2、age +0.5 年、ticket $1K、ticket $25K，各算一遍 implied、net/hour、verdict，拼成一张小表。模型不用改，board 数据不用改。成本中等、风险低。
  2. **Farm 步骤 6 → 9 步**——加尽调 2 步 + 领币 1 步。只改 `lib/model.ts` 的 `farmSteps` 函数，在数组里加 3 步：开头加 2 步尽调（从 DefiLlama listing 打开、读 peg/赎回/审计；读 30 天 TVL，跌 20% 不开始），结尾预算前加 1 步领币（只走 day-0 bookmark，附份额价值 = fitted × drop share）。可顺带把现有退出步写具体（止损线改成精确触发、给出退出成本）。成本低（纯加文字），FARM 数不受影响（verdict 逻辑不动）。
  3. **加 Break-even**——锦上添花。`lib/model.ts` 里算一个 break-even（解 net/hour = $20 时的 deposit 或 TVL），`dashboard/app.js` 的 `renderDetail` 里显示一行。成本中等，边际收益不如前两项直观。
- **不建议动的**：Deposit 按 TVL 定额（sizeDeposit）——原理上更好，但会改 verdict 经济学，FARM 数可能从刚修好的 40 又漂走；Gas 按操作拆单位——更透明，但我方 flat gas 并不错，边际收益小，改动却要重构成本模型。
- **一句话**：我的 farm 计划数量上已经追上（FARM 40 vs 他 25），差的是计划的质量和可信度：他多一个 sensitivity table 证明结论扛得住压力，多 5 步让计划像真人操作。最值得加的就是这两样——sensitivity table（只改 dashboard）+ 3 个步骤（只改 `farmSteps`），都不动模型、不动 FARM 数。

### F：dossier 瘦身——结论：不瘦
- Dossier 1,446,648 字节（上限 1,572,864，用了 92%）。构成：text（dashboard 源码）48,855 字节（3.4%：index.html 3,537、app.js 36,946、app.css 8,251）；3 张截图（base64）1,395,980 字符（96.5%：每张约 336–353 KiB）；JSON 开销约 1,813 字节。截图是绝对大头。
- 压缩空间（实测）：无损重压（PIL level 9 + optimize）基本 0%（Playwright/Chromium 的 PNG 编码已经是最优）；有损量化到 256 色每张省约 62%（dossier → 约 563 KiB，比 kiencx 的 763 KiB 还小），但小字边缘和散点图的点会变粗糙、颜色轻微漂移。
- 判断：不瘦。好处太小：tie-break 只在胜率精确打平、且正好卡在奖金/短名单边界时才起作用；瘦到 563 KiB 也只能在 35 个同分（948037）组里从第 4 挪到第 1（359 名 → 356 名），3 个名次，离拿钱（前 10）还差得远。坏处真实：裁判读截图打分，量化让截图变糙，万一胜率掉 0.05 个百分点（500 分），就远超 tie-break 能补回来的那 3 个名次。**胜率是主战场，tie-break 是边角料**，不能为了边角料去动主战场的清晰度。Text 也不用动（48,855 字节离 65,536 上限还远，压缩 app.js 只会让裁判更难读懂模型）。

## 8. 拟定的 v3 方案（待定，等用户拍板）
- 只做 E 的前两项：**sensitivity table（只改 dashboard）+ farm 步骤 6→9 步（只改 farmSteps）**。两个都不碰模型、不碰 FARM 数、不碰 WF，纯粹是让 farm 计划更可信、更像真人操作。
- 可选第 3 项：break-even（优先级低）。
- 不做：odds 改 24 个月（D 已否）、dossier 瘦身（F 已否）、任何价值模型改动（WF 差距是样本口径，追是死路）。

## 9. 目标与约束
- **目标**：这场要进前 10（拿 $25），覆盖“make.fun 赚 $20 升级付费版”的目标（家庭预算站那场已 $0 收场）。第 1 名 $1,000 是 stretch goal（用户承诺拿第 1 就全家开 Muse 包年）。
- **方法论要求（用户定的）**：1. 首先找到差距；2. 分析各项差距之间的根本原因；3. 找到根本原因之前不要盲目动手；4. 确认已经列清楚根本原因后，拟定一个或几个综合提升最大的方案做尝试。
- **约束**：还剩 8 次提交机会，截止 2026-12-14 18:00 北京时间。每次提交都要 `makefun check` 14 项全过。输出目录里不能留点号文件（家庭预算站就是被 `screenshots/.gitkeep` 害死的）。
- **当前状态**：v2 已提交，等 dev rating。v3 尚未动手，等用户拍板。

---

## 给评审者的任务

请你作为独立评审，通读上面全部资料，然后：

1. **审查推理**：我的根因分析（第 6 节）和 D/E/F 的结论（第 7 节）有没有错误、漏洞或想当然的地方？有没有我误判的关键点？
2. **找盲点**：有没有我完全没看到的改进方向或风险？（比如：裁判标准的理解有没有偏差？有没有哪个对手的打法我低估了？有没有模型/展示上我没想到的短板？）
3. **评估 v3**：第 8 节的 v3 方案（sensitivity table + 9 步）是不是正确的下一步？有没有比它更好的方案？如果有，请具体说明是什么、为什么更好、实现成本如何。
4. **给建议**：按预期收益排序，列出你认为最值得做的 3–5 项具体改进，每项说明：做什么、为什么、改哪里、风险是什么。

请把完整评审写进 `ASTRA-REVIEW-OUTPUT.md`（和本文件同一目录），并在最后给一段简短总结。
