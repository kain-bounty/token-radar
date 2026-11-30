# Token Radar — 第二轮评审 A：现场核对 + v2 回落诊断

> 分拆任务之一（因为整份评审一次跑不完）。只做两件事：(1) 现场核对规则和对手资料；(2) 诊断 v1→v2 的回落原因。v3 改动审查在另一份简报（ASTRA-REVIEW-BRIEF-2B.md）里，不归你管。
>
> 背景文件：`ASTRA-REVIEW-BRIEF.md`（第一轮简报）、`ASTRA-REVIEW-OUTPUT.md`（第一轮评审）、`ASTRA-REVIEW-BRIEF-2.md`（第二轮完整简报，本任务是它的第 4、5.6 两节）、`leaderboard-snapshot-2026-11-30.json`（11:47 拉取的榜单快照：前 50 名 + 第 40 名 + 我方 v2 entry）。
>
> **重要：分段写文件。** 每完成一节就把当前进度写进 `ASTRA-VERIFY-2A.md`（同一目录），不要等全部做完才写——写完第 1 节就写一次，写完第 2 节再覆盖一次，以此类推。文件被中断时也要留有已完成的部分。

## 1. 现场核对（逐项给结论：证实 / 证伪 / 无法核实 + 证据）

先读快照文件做批量核对，再现场抽查 top 3、第 40 名、我方 v2 entry 三处（与快照一致即算证实）。API：`https://make.fun/api/competitions/token-radar-01/leaderboard`（key 在 `~/.makefun/credentials`，请求头 `X-API-Key`），比赛元数据 `https://make.fun/api/competitions/token-radar-01`。规则原文：`~/workspace/makefun/token-radar-kit/token-radar-01-kit/` 下的 `RULES.txt`、`competition.yaml`、`kit.json`，比赛页 https://make.fun/bounty/token-radar-01。**凡是访问 100.123.183.7（Tailscale 内网）都必须走隧道代理：`tunnel_proxy="${HTTPS_PROXY%:*}:3130"`，再 `curl --proxy "$tunnel_proxy" ...`（代理地址在环境变量里，不要打印出来）。只读核对，绝不提交、绝不领奖、绝不改任何站内状态。**

1. 评分规则：Bradley–Terry pairwise，每 entry 20 场，每场得分 = 0.5 + 0.1 × margin（margin 1–5）；rating = 拟合值 × 1,000,000；头部全胜时差距来自 margin。是否准确？有没有别的计分细节（如对阵构成、对手强弱）会让“20–0 全胜但分差大”有别的解释？
2. 短名单规则：interval-high ≥ 第 40 名的 interval-low 才进决赛；决赛 = Swiss + 边界 racing + playoff（前 12 名）；拿钱须进决赛后前 10。是否准确？v2 的区间上限 939790 低于第 40 名区间下限 945810，是否等于“当前进不了决赛”？
3. Tie-break 顺序：playoff head-to-head → dossier.json 更小 → 更早的 receipt。是否准确？榜单的 tie_break 字段怎么说？
4. 奖金与截止：总额 $1,325（第 1 名 $1,000，第 2–5 名 $50，第 6–10 名 $25）；截止 2026-12-14 18:00 北京时间；结果 2026-12-28 出；30 天内领奖；每天最多 5 次、总共最多 10 次提交，我方已用 2 次。逐项核对。
5. 对手资料：核对榜单前 10 的 judge 分与区间（kiencx / beni-1997 / kevin 并列 966767？brisk-kestrel-93 第 7 名 963636？sudhan 第 10 名 962052？）；kevin 的 WF ×2.26、FARM 36、票面 $25,000、期限 49 天、24 个月 odds——哪些能在公开资料里核实，哪些只能采信简报、无法独立证实？（kevin 的 v2 源码不公开，source_withheld；公开的 Firstlight 仓库是 11 月 18 日旧版。）
6. 裁判标准顺序：(1) 能用的 radar (2) 价值模型 (3) farm plans (4) dashboard 本身是一个页面 (5) 看起来是认真做的。简报 §2 的这个顺序和表述是否与规则原文一致？裁判看的是 dossier.json（3 张截图 + dashboard 源码文本 ≤65,536 字节），不直接读 main.ts / lib 源码——是否准确？

## 2. v1→v2 回落的根因判断

事实：v1 judge 948037、第 359 名、区间 [933107, 962967]；v2 judge 911184、第 4651 名、区间 [882577, 939790]；回落 −36,853 分（胜率 −3.7 个百分点）；v1 已不在榜上（被 v2 取代）。v2 同时改了三样：(a) farm horizon 改成按协议定（84×(1−odds)，14–84 天），FARM 10→40；(b) headline 改成 walk-forward ×2.80 打头；(c) 第三张截图换成 FARM 过滤后的 board + 展开的 top farm（Lofty，14 天，87% odds，net +$54.29，+$38.32/h）。价值模型和 odds 模型没动，总 implied $961.1M 没动。v1 时期的旧输出在 `out2/`（仅供对照，其 dossier 字节数与提交记录不完全一致，以榜单为准）。

判断最可能是什么拖了分，给出置信度：是 FARM 10→40 本身被裁判不喜欢？是 horizon 公式（用无时间界的 EVER odds 定 14 天期限，空投却按期内到账算）？是 headline 把最弱的 WF ×2.80 顶到最前面？是第三张截图把账本对不上的 Lofty 详情送到了裁判眼前？还是纯粹对阵构成/噪声？不要只说“无法确定”。

## 输出

把评审写进 `ASTRA-VERIFY-2A.md`（分段写，每节完成就写一次），最后给一段简短总结。每一项判断注明依据：现场数据、源码行、还是推理。
