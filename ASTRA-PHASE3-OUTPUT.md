# Phase 3 execution engine

The sealed snapshot rebuilds to **211 rows, $961,067,797 implied value, 30 FARM, 64 MARGINAL and 117 SKIP**. Comparing row by row against `7460dab`, every original field outside `farm_steps` matches. All nine default cost and time suffixes and all 211 net amounts, hourly returns and verdicts match. No fee or minute correction was necessary.

## What the reader sees

The build generates each default plan once. The offline dashboard receives those steps in `data.js`. Changed controls use the same ledger and step generator from `lib/execution.js`. The browser caches the resulting steps by row, control settings and applied quote. The detail list, JSON array and CSV `farm_steps` field (a JSON array in a quoted CSV cell) include the complete budget and any incremental quote. The build also packs the execution source into the dossier.

Each row identifies snapshot category, listed networks and TVL. The first listed network supplies a **budget assumption** for modeled gas. Filtering by a secondary network shows the modeled network beside the result. The live test selects Ethereum and finds USDD with a Tron budget. Eligibility, receipt and size-matched exit liquidity require verification before funding. Every row carries an execution STOP alongside the modeled return verdict. The drawdown trigger in step 2 is labeled as a user risk scenario on all 211 rows.

Allocation and qualification scale the estimated payout. Entry and exit fees, gas, capital-days at the selected annual rate, and active minutes determine net and hourly return. A quoted exit discount, spread or interest can be entered as an incremental cost. Full qualification over a short stay is an optimistic scenario. With linear qualification at the defaults, zero rows reach $25/hour.

## Lofty propagation

Default assumptions are a $5,000 ticket, 10% allocation, 14 days, 4% annual opportunity cost and 110 active minutes. Full qualification leaves **$2.96** above the $25/hour hurdle. The exit bid and qualifying receipt still need verification in every scenario.

| Case | Estimated payout | Gas and fees | Capital charge | Minutes | Net | Board / detail / CSV / JSON |
|---|---:|---:|---:|---:|---:|---|
| Full qualification | $70.96 | $14.50 | $7.67 | 110 | $48.79 | $26.61/h FARM |
| Full plus $5 quote | $70.96 | $19.50 | $7.67 | 110 | $43.79 | $23.89/h MARGINAL |
| Linear, 14/84, no quote | $11.83 | $14.50 | $7.67 | 110 | −$10.34 | −$5.64/h SKIP |
| Full plus $5 and 10 minutes | $70.96 | $19.50 | $7.67 | 120 | $43.79 | $21.90/h MARGINAL |

The first three board cases are serialized in the default row and `board.json` → `scenarios.lofty`. The fourth uses the same board builder in memory to check a minute change. The live test applies the controls and compares every step and the displayed hourly verdict with the board case and both downloads. Switching to linear isolates the full-mode quote.

## Verification and regression proof

Rebuilt with Node 24.22.1. `node verify-ledger.mjs` exited 0 for 211 plans and the frozen rank/slug/value/horizon digest. `node verify-live.mjs` exited 0. It reads all nine rendered list items on all 211 detail views at each of five settings, comparing every character in order with both downloads. At the default settings it also compares every list with the on-disk board. Lofty's applied quote adds a tenth item. The checks include empty exports, quoted CSV names, filtering after a verdict change and quote isolation.

For the negative test, a scratch copy of the rebuilt board received **only** the original `bittensor-dtao` step 5 from the baseline. `node verify-live.mjs /tmp/radar-p3-regression.json` exited 1 with `bittensor-dtao detail vs board step 5`. Both versions ended in `Cost: $5.10 of gas and fees. Time: 20 minutes.` The old instruction to swap USDC and add to the pool diverged from the verified-market STOP.

Dossier text is **64,173 / 65,536 bytes**, leaving **1,363 bytes**. The complete dossier is 1,145,981 bytes. The build used the existing three screenshots.

## Row-by-row resolution

The affected set was selected using the baseline step-5 text. Each replacement was checked for its protocol, budget network, explicit STOP, qualifying receipt and exit quote. **Market STOP** covers all 47 former “use and hold” rows and requires the accepted asset, specific market, qualifying receipt and an executable exit quote for the ticket. **Pool STOP** covers all 26 former USDC swap rows and requires the pool, asset pair, qualifying LP receipt and a size-matched withdrawal and sale quote. The snapshot supplies no such quotes.

| Rank | Protocol slug | Budget network | Step 5 result |
|---:|---|---|---|
| 5 | bittensor-dtao | Bittensor | Pool STOP |
| 7 | rocketswap-anubis-v2 | Anubis | Pool STOP |
| 11 | bitfi-basis | Binance | Market STOP |
| 12 | lightning-network | Bitcoin | Market STOP |
| 14 | hive-protocol | BSquared | Market STOP |
| 18 | b14g | Bitcoin | Market STOP |
| 28 | doppler-finance | Ripple | Market STOP |
| 29 | figure-markets-exchange | Provenance | Market STOP |
| 39 | nado-spot | Ink | Pool STOP |
| 40 | saturn | Ethereum | Market STOP |
| 41 | zircuit-staking | Ethereum | Market STOP |
| 42 | arrakis-modular | Ethereum | Market STOP |
| 43 | tori-finance | Ethereum | Market STOP |
| 44 | axis | Ethereum | Market STOP |
| 45 | noble | Noble | Market STOP |
| 48 | reti-pooling | Algorand | Market STOP |
| 50 | xrpl-dex | Ripple | Pool STOP |
| 51 | project-x | Hyperliquid L1 | Pool STOP |
| 52 | origami-finance | Ethereum | Market STOP |
| 55 | manta-cedefi | Manta | Market STOP |
| 56 | stellar-defi-hub | Stellar | Market STOP |
| 60 | agni-finance | Mantle | Pool STOP |
| 61 | mezo-earn | Mezo | Market STOP |
| 62 | aegis-yusd | Ethereum | Market STOP |
| 64 | bdex-v3 | BOT Chain | Pool STOP |
| 65 | vishwa | Bitcoin | Market STOP |
| 66 | fstswap | Binance | Pool STOP |
| 69 | firelight | Flare | Market STOP |
| 72 | bitlayer-ybtc-family | Bitcoin | Market STOP |
| 73 | plasma-one | Plasma | Market STOP |
| 74 | chain-fusion | Bitcoin | Market STOP |
| 75 | steer-protocol | Binance | Market STOP |
| 77 | chiliz-governance-staking | Chiliz | Market STOP |
| 80 | 3f | Ethereum | Market STOP |
| 81 | metalx-swap | Proton | Pool STOP |
| 87 | katana-dex | Ronin | Pool STOP |
| 88 | rif-on-chain | RSK | Market STOP |
| 89 | bisonfi | Solana | Pool STOP |
| 90 | drakewell | Arbitrum | Market STOP |
| 92 | usdcx | Ethereum | Market STOP |
| 94 | syncswap | zkSync Era | Pool STOP |
| 96 | hylo-protocol | Solana | Market STOP |
| 97 | wemix.fi-staking | WEMIX | Market STOP |
| 98 | stellar-dex | Stellar | Pool STOP |
| 100 | rysk-v12 | Hyperliquid L1 | Market STOP |
| 102 | tempo-stablecoin-dex | Tempo | Pool STOP |
| 103 | metric-v1 | Ethereum | Pool STOP |
| 104 | communityv3 | Ethereum | Pool STOP |
| 105 | liminal-basis | Hyperliquid L1 | Market STOP |
| 106 | potatoswap-v2 | X Layer | Pool STOP |
| 109 | bulbaswap-v3 | Morph | Pool STOP |
| 113 | adrastea-validator | Solana | Market STOP |
| 114 | tessera-v | Solana | Pool STOP |
| 117 | xion-finance | XION | Market STOP |
| 119 | byreal | Solana | Pool STOP |
| 122 | set-protocol | Ethereum | Market STOP |
| 124 | katana-pre-launch | Ethereum | Market STOP |
| 125 | goose | Binance | Market STOP |
| 127 | bouncebit-prime | Binance | Market STOP |
| 129 | icarus-cl | RISE | Pool STOP |
| 131 | privacy-pools-v1 | Ethereum | Market STOP |
| 132 | stellar-amm | Stellar | Pool STOP |
| 141 | temple | Canton | Pool STOP |
| 142 | fluxion-network | Mantle | Pool STOP |
| 144 | catfee-staking-vault | Tron | Market STOP |
| 145 | qearn | Qubic | Market STOP |
| 146 | abstract | Ethereum | Market STOP |
| 153 | snuggle | Robinhood Chain | Market STOP |
| 159 | goonfi | Solana | Pool STOP |
| 167 | boros | Arbitrum | Market STOP |
| 172 | subfrost | Bitcoin | Market STOP |
| 173 | manifest-trade | Solana | Pool STOP |
| 174 | 3jane-lending | Ethereum | Market STOP |

## Phase 4 first task

Use Lofty in the Protocol Research view to put the market verification gate, $2.96 headroom and the quote/qualification flips together in one readable frame. Recheck the dossier budget before replacing the screenshots.
