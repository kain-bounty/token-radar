# Muse 独立核验 — Token Radar v4（commit 6e43607）

核验时间：2026-11-30 16:54–17:00 UTC（实现输出文件 16:52 落地后）。
用户指令：Astra 按清单实现，Muse 验是否按约定实现（2026-11-30 16:38 UTC 主聊）。
结论：**5 项清单全部落实，冻结项未动，可以推、可以交——但推和交都等用户点头。**

## 我独立重跑的检查（不是只看 Astra 的报告）

| 检查 | 结果 |
|---|---|
| `node verify-ledger.mjs` | 211 emitted plans checked; 0 mismatches；exit 0。脚本内含 v3 摘要断言 `eed6b172…`，通过即 211 行排名/代号/美元数/期限与 v3 完全一致 |
| 篡改负测试（/tmp 副本，第一行美元数 +$0.01） | verify-ledger exit 1，v3 摘要断言触发。注：逐项计数先印了 "0 mismatches"，是摘要断言拦住了改动——改动能被发现，但靠的是摘要，不是逐项计数 |
| `node verify-live.mjs` | 5 × 211 live plans and CSV/JSON rows passed；$1 篡改与换官方代号两个夹具按设计失败；exit 0 |
| `makefun check --transcripts transcripts.tar.gz --origin https://make.fun` | **14 passed, 0 failed, 6 skipped, 5 checked at submission**，与 Astra 报的一致 |
| dossier | text 58,385 / 65,536 字节（v3 是 64,487，现余 7,151 字节）；total 741,015 / 1,572,864；SHA-256 `435d374ae26999fd01771252604f4fd5f35f434f3ec9bf28a58cc1c44cd3e254`，与 Astra 报的一致 |
| 截图 | 均为 1440×960，154,150 / 173,291 / 183,139 字节，均 < 512 KiB；顺序为 filtered → board → detail |
| 本地提交状态 | `main` 领先 `origin/main` 1 个提交（即 6e43607），**未推送**；工作区 tracked 文件干净，只有 ASTRA 简报/评审/输出等 untracked 文件 |

## 逐项核对（对照 ASTRA-V4-IMPLEMENT-BRIEF.md 的 5 项）

1. **过滤视图放第一位**：截图 1 为 FARM 30 选中态，Lofty 置顶，`+$48.79 net · +$26.61/h · FARM`，`$5,000 ticket · 10% drop share · 14 days`，半仓 `+$7.26/h · MARGINAL`、固定 84 天 `+$1.55/h · MARGINAL`，`30 of 211 rows`，多行可见。✓
2. **板子 + 严格完整性证明**：截图 2 有 `USDD · $59.315M × 64.1096% ≈ $38.026M`、LOO ×2.76 / WF ×2.80 vs flat ×4.92，完整性行 `✓ 40/40 official · 0 missing · ✓ 211 ranked · 0 duplicate slugs · ✓ 211/211 exact dollars · ✓ sum $961,067,797 · ✓ build checksum f7eea8f8 · ✓ 758/758 across buckets`。第一行约在画面 56% 高处（v3 是 68%）。✓
3. **USDD 路线写具体**：截图 3 标题 `#1 by implied value · SKIP at $5,000 / 30 days`，`$18.01 / $11.10 / $16.44 / −$9.53 / −$4.40/h`，净零需 `15.29%`，11 笔交易·130 分钟，第 1 步列抵押品/最高铸造/还款/赎回前提，第 8 步为最终赎回，利息另报价、批量假设有标注。✓
4. **验证标签改对 + 被弃用项例子**：Brier 标签已是 "mean squared probability error, lower is better"；生成数据里 `base_loo_brier = 0.2495827…`（即 0.249583）、`full_fit_accuracy = 0.7427`（74.27%）；截图 3 用 Concrete 的 actual/LOO ×0.35 作被弃用/偏差例子，未抄 beni 的阈值。✓
5. **瘦身 + 发版检查**：3.5% 档位现显示 `3.5%`（`percent()` 统一保留一位小数）；残留的 `4%` 字样是 T-bill 默认档位，不是该 bug；84 天对照在期限已是 84 天时折叠（不再自己跟自己比）；`listing date unavailable` 已出现在无上市日期的行；verify-ledger 失败时 exit 1（已用篡改副本实测）；截图按 Round 3 方法无损重编码，Astra 称省 192,984 字节（像素一致性为 Astra 的自动化检查结论，我只看了三张图本身，未逐像素比对）。✓

## 冻结项

- 211 行顺序与美元数：verify-ledger 的 v3 摘要断言通过，证明未动。
- `lib/model.ts` 的 diff 主要是标签重命名（`loo_called_right` → `full_fit_accuracy`）、会计分组加 slug 列表、以及 constant-rate Brier 改为留一法口径（简报第 4 项明确要求的修法）；模型系数与样本定义未见改动，美元数未动是最终证据。

## 目视小瑕疵（不构成清单失败）

- 截图 1 最底行（Steer Protocol，#75）和截图 3 最底的 stress 表第二行在帧底被切掉半行；清单要求的内容都已完整可见，只是帧底裁切。修不修由用户定，不值得为此单独再花一次提交。

## 待用户定的事

- **推 + 交 v4**：用掉 7 次剩余机会中的 1 次，截止 12 月 14 日 18:00（北京时间）。makefun check 的 5 项 "at submission"（含仓库公开、提交须已推送）要到推送后才过，这是预期的。
- v3 目前 judge 954,756、第 111 名，已进决赛；v4 目标是追前 10（门槛 962,052，差约 7,300），Astra 已明说单靠展示改动换算不成这个分差。

文件依据：`~/workspace/makefun/token-radar/ASTRA-V4-IMPLEMENT-BRIEF.md`、
`~/workspace/makefun/token-radar/ASTRA-IMPLEMENT-OUTPUT-4.md`（16:52 落地）、
commit `6e43607b3b154208cde68de609765a652cefb3e5`、`out/dossier.json`。
