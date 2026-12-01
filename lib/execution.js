// Serialized with the board for the offline file:// dashboard. Keep this factory self-contained.
export function executionEngine() {
  const cash = n => (n < 0 ? '−$' : '$') + Math.abs(n).toFixed(2);
  const dollars = n => '$' + Math.round(n).toLocaleString('en-US');
  const pct = n => Number((100*n).toFixed(1)) + '%';
  const signed = n => (n >= 0 ? '+' : '') + cash(n);
  const lowGas = new Set(['Base','Arbitrum','Optimism','zkSync Era','Linea','Polygon','Binance','Avalanche','Mantle','Ink','Unichain','Corn','Katana','Monad','Arc','Tempo','Stellar','Ripple','Tron','Hyperliquid L1','Flare','Proton','Canton','RISE','Ronin','Bittensor']);
  function ledger(implied, tvl, chains, ticket, horizon, share, bill, mode, quote) {
    const [tx,fee,capitalDays,minutes] = quote || [0,0,0,0];
    const chain = chains[0] || 'Ethereum';
    const gasEach = {Ethereum:3.2,Bitcoin:1.5,Solana:.02}[chain] ?? (lowGas.has(chain) ? .1 : .5);
    const weeks = Math.max(1, Math.round(horizon/7));
    const txCount = 7 + weeks + tx;
    const gas = txCount * gasEach, fees = .002*ticket + fee;
    const gasAndFees = gas + fees, capital = (ticket*horizon + capitalDays)*bill/365;
    const hours = (90 + 10*weeks + minutes)/60;
    const qualification = mode === 'linear' ? Math.min(1,horizon/84) : 1;
    const drop = qualification * share * implied * (ticket/Math.max(1,tvl));
    const net = drop - gasAndFees - capital, perHour = net/hours;
    const verdict = perHour >= 25 ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    return {gasEach,weeks,txCount,gas,fees,gasAndFees,capital,hours,drop,net,perHour,verdict,horizon,qualification};
  }
  function action(row) {
    switch (row.category) {
      case 'Dexs': return 'STOP until the pool, asset pair, qualifying LP receipt and size-matched withdrawal and sale quote are verified';
      case 'Risk Curators': case 'Onchain Capital Allocator': case 'Yield Aggregator': case 'Yield': return 'Deposit into the verified vault and retain qualifying shares';
      case 'Lending': case 'Collateral Markets': return 'Supply the verified asset to the qualifying lending market and retain the deposit receipt';
      case 'CDP': case 'CDP Manager': return 'Verify collateral ratio, mint limit, repayment and redemption terms before locking collateral';
      case 'RWA': return 'Verify holding terms and a size-matched resale bid before buying the named asset';
      case 'Prediction Market': case 'Derivatives': return 'Open only the verified qualifying position within its settlement and close-out terms';
      case 'Liquid Staking': return 'Stake the eligible asset and retain the qualifying staking receipt';
      default: return 'STOP until the market, accepted asset, qualifying receipt and executable exit quote for this size are verified';
    }
  }
  function steps(row, ticket, share, bill, l, quote) {
    const {gasEach:gas,weeks,horizon} = l;
    const chain = row.chains[0] || 'Ethereum';
    const cdp = ['CDP','CDP Manager'].includes(row.category);
    const step = (text,cost,time) => `${text} Cost: ${cost}. Time: ${time}.`;
    const leg = cash(gas + .001*ticket) + ' of gas and fees';
    const result = [
      step(`Day −1: Snapshot lists ${row.name} (${row.category || 'unclassified'})${row.chains.length ? ' on '+chain : ' with no network'}. STOP before funding until the network, market, eligible asset, qualifying receipt and size-matched exit liquidity are verified. Check access and audit.`, 'no fee','15 minutes'),
      step('Day 0: Check the 30-day TVL chart. User risk scenario: pause after a 20% drawdown.', 'no fee','10 minutes'),
      step(`Day 0: Funding assumption on ${chain}: five transactions at ${cash(gas)} each for ${dollars(ticket)}. Confirm network and withdrawal fees.`,cash(5*gas)+' of gas','15 minutes'),
      step(`Day 0: Verify official claim terms. Budget assumes ${pct(l.qualification)} qualification at exit. A successful claim costs another ${cash(gas)} in gas.`, 'no fee','10 minutes'),
      step(`Day 1: ${row.name} (${chain}, ${dollars(ticket)}). ${action(row)}. Budget one entry transaction and quote any extra approvals or swaps.`,leg,'20 minutes'),
      step(`Weekly x${weeks}: Check balance, eligibility and TVL on ${row.name} and record the qualifying action. ${cdp ? 'Check collateral ratio and accrued debt.' : 'Retain the receipt.'}`,cash(gas)+' of gas a week','10 minutes a week'),
      step('While held: Review exit after a 30% TVL fall, exploit or recorded token. Early exit uses the redemption budget and ends future checks.','no fee to check','no time'),
      step(`Day ${horizon}: ${cdp ? 'Quote interest and repay debt to release collateral. Verify batched repayment and redemption.' : 'Redeem or close the position.'} Budget one exit transaction to the wallet. Each extra transaction adds ${cash(gas)} and a 0.3% sale discount adds ${cash(.003*ticket)}.`,leg,'20 minutes')
    ];
    if (quote?.some(Boolean)) {
      const [tx,fee,capitalDays,minutes] = quote;
      result.push(step(`Trial / exit quote: ${tx} extra transactions, ${cash(fee)} incremental costs and ${capitalDays} additional capital-days.`,cash(tx*gas+fee)+' of gas and fees',minutes+' minutes'));
    }
    result.push(step(`Budget: ${cash(l.gasAndFees)} gas and fees (${l.txCount} transactions) + ${cash(l.capital)} capital charge (${pct(bill)} a year) on ${dollars(ticket)} for ${horizon} days, ${l.hours.toFixed(1)} h of work, against an expected drop of ${cash(l.drop)} (${pct(share)} of ${dollars(row.implied_value_usd)} × ticket/TVL × ${pct(l.qualification)} eligibility). Net ${signed(l.net)}, ${signed(l.perHour)} an hour. Verdict: ${l.verdict}.`,cash(l.gasAndFees+l.capital)+' all-in',l.hours.toFixed(1)+' hours'));
    return result;
  }
  return {ledger,steps};
}
export const execution = executionEngine();
