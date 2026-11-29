"use client";

import React, { useState, useMemo } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  CartesianGrid,
} from "recharts";

type PairConfig = {
  label: string;
  spot: number;
  vol: number;
  rateDiff: number;
};

const PAIRS: Record<string, PairConfig> = {
  GBPUSD: { label: "GBP / USD", spot: 1.27, vol: 0.088, rateDiff: -0.0025 },
  EURGBP: { label: "EUR / GBP", spot: 0.835, vol: 0.062, rateDiff: 0.015 },
  GBPCNH: { label: "GBP / CNH", spot: 9.18, vol: 0.095, rateDiff: -0.025 },
};

export default function Home() {
  const [pairKey, setPairKey] = useState<string>("GBPUSD");
  const [revenueM, setRevenueM] = useState<number>(25);
  const [baseMarginPct, setBaseMarginPct] = useState<number>(12);
  const [fxCostSharePct, setFxCostSharePct] = useState<number>(55);
  const [hedgeRatioPct, setHedgeRatioPct] = useState<number>(25);
  const [volShock, setVolShock] = useState<number>(1.0);

  const pair = PAIRS[pairKey];

  const simulation = useMemo(() => {
    const months = 12;
    const paths = 500;
    const dt = 1 / 12;
    const sigma = pair.vol * volShock;
    const drift = pair.rateDiff;

    let seed =
      Math.round(revenueM * 10) +
      Math.round(baseMarginPct * 100) +
      Math.round(fxCostSharePct * 10) +
      Math.round(hedgeRatioPct * 10) +
      Math.round(volShock * 100);
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const randNormal = () => {
      const u1 = Math.max(rand(), 1e-7);
      const u2 = rand();
      return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    };

    const marginMatrix: number[][] = Array.from({ length: months + 1 }, () => []);
    const baseCosts = revenueM * (1 - baseMarginPct / 100);
    const fxExposedCost = baseCosts * (fxCostSharePct / 100);
    const domesticCost = baseCosts - fxExposedCost;
    const hedgeFraction = hedgeRatioPct / 100;

    let breachCount = 0;

    for (let p = 0; p < paths; p++) {
      let currentSpot = pair.spot;
      marginMatrix[0].push(baseMarginPct);

      for (let m = 1; m <= months; m++) {
        const z = randNormal();
        currentSpot =
          currentSpot *
          Math.exp((drift - 0.5 * sigma * sigma) * dt + sigma * Math.sqrt(dt) * z);

        const fxMoveRatio = pair.spot / currentSpot;
        const effectiveCostRatio =
          hedgeFraction * 1.0 + (1 - hedgeFraction) * fxMoveRatio;

        const stressedTotalCost = domesticCost + fxExposedCost * effectiveCostRatio;
        const stressedMarginPct = ((revenueM - stressedTotalCost) / revenueM) * 100;
        marginMatrix[m].push(stressedMarginPct);

        if (m === months && stressedMarginPct <= 0) {
          breachCount++;
        }
      }
    }

    const chartData = [];
    for (let m = 0; m <= months; m++) {
      const sorted = [...marginMatrix[m]].sort((a, b) => a - b);
      const p05 = sorted[Math.floor(paths * 0.05)];
      const p50 = sorted[Math.floor(paths * 0.5)];
      const p95 = sorted[Math.floor(paths * 0.95)];
      chartData.push({
        month: m === 0 ? "Spot" : `M${m}`,
        downside95: Number(p05.toFixed(2)),
        median: Number(p50.toFixed(2)),
        upside95: Number(p95.toFixed(2)),
      });
    }

    const terminalSorted = [...marginMatrix[months]].sort((a, b) => a - b);
    const terminalP05Margin = terminalSorted[Math.floor(paths * 0.05)];
    const earningsAtRiskM =
      ((baseMarginPct - terminalP05Margin) / 100) * revenueM;

    return {
      chartData,
      breachProbPct: ((breachCount / paths) * 100).toFixed(1),
      terminalP05Margin: terminalP05Margin.toFixed(2),
      earningsAtRiskM: Math.max(0, earningsAtRiskM).toFixed(2),
    };
  }, [pair, revenueM, baseMarginPct, fxCostSharePct, hedgeRatioPct, volShock]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500/30">
      <header className="border-b border-slate-800 bg-slate-900/60">
        <div className="max-w-6xl mx-auto px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="text-xs font-mono uppercase tracking-widest text-emerald-400">
              Akira Nakajima Mizrahi · Quantitative Economics Lab
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white mt-1">
              Corporate FX &amp; Margin Stress-Tester
            </h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
            <span>BSc Economics · UCL</span>
            <span>|</span>
            <a
              href="https://www.linkedin.com"
              target="_blank"
              rel="noreferrer"
              className="text-slate-200 hover:text-emerald-400 transition"
            >
              LinkedIn ↗
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <section className="bg-slate-900/80 border border-slate-800 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
            A 12-month Geometric Brownian Motion stress-testing engine built for UK
            mid-market importers and corporate treasurers. Quantifies net-margin
            compression and 95% Earnings-at-Risk (EaR) across unhedged vs.
            forward-hedged currency exposures.
          </p>
          <div className="text-xs font-mono text-slate-400 shrink-0 bg-slate-950 px-3 py-2 rounded border border-slate-800">
            500 Paths · {pair.label} Spot {pair.spot}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-5">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800 pb-2">
              1. Treasury Exposure Parameters
            </h2>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Primary Cost Currency Pair
              </label>
              <div className="grid grid-cols-3 gap-2">
                {Object.keys(PAIRS).map((key) => (
                  <button
                    key={key}
                    onClick={() => setPairKey(key)}
                    className={`py-2 text-xs font-mono rounded border transition ${
                      pairKey === key
                        ? "bg-emerald-500/15 border-emerald-500 text-emerald-300"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    {PAIRS[key].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Annual Revenue</span>
                <span className="font-mono text-white">£{revenueM}m</span>
              </div>
              <input
                type="range"
                min={5}
                max={200}
                step={5}
                value={revenueM}
                onChange={(e) => setRevenueM(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Baseline Net Margin</span>
                <span className="font-mono text-white">{baseMarginPct}%</span>
              </div>
              <input
                type="range"
                min={2}
                max={30}
                step={0.5}
                value={baseMarginPct}
                onChange={(e) => setBaseMarginPct(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Foreign FX Cost Share</span>
                <span className="font-mono text-white">{fxCostSharePct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={fxCostSharePct}
                onChange={(e) => setFxCostSharePct(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Forward Hedge Ratio</span>
                <span className="font-mono text-emerald-400">{hedgeRatioPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={hedgeRatioPct}
                onChange={(e) => setHedgeRatioPct(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Implied Volatility Regime</span>
                <span className="font-mono text-amber-400">
                  {volShock.toFixed(1)}x ({(pair.vol * volShock * 100).toFixed(1)}%)
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.1}
                value={volShock}
                onChange={(e) => setVolShock(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">
                  95% Earnings-at-Risk (12M)
                </div>
                <div className="text-2xl font-mono font-semibold text-rose-400 mt-1">
                  -£{simulation.earningsAtRiskM}m
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Worst-case 5th percentile hit
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">
                  Stressed 12M Margin (5th Pct)
                </div>
                <div className="text-2xl font-mono font-semibold text-white mt-1">
                  {simulation.terminalP05Margin}%
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Down from {baseMarginPct}% baseline
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">
                  Negative Margin Probability
                </div>
                <div className="text-2xl font-mono font-semibold text-amber-400 mt-1">
                  {simulation.breachProbPct}%
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Share of paths breaching 0%
                </div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-lg p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  2. Projected Operating Margin Distribution (12-Month Horizon)
                </h2>
                <div className="flex items-center gap-4 text-[11px] font-mono">
                  <span className="text-emerald-400">— 95th Pct</span>
                  <span className="text-slate-200">— Median</span>
                  <span className="text-rose-400">— 5th Pct (Stress)</span>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={simulation.chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="month"
                      stroke="#64748b"
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={{ fontSize: 11 }}
                      unit="%"
                      domain={["auto", "auto"]}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        fontSize: "12px",
                      }}
                    />
                    <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" />
                    <Line
                      type="monotone"
                      dataKey="upside95"
                      name="95th Percentile (%)"
                      stroke="#34d399"
                      strokeWidth={1.5}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="median"
                      name="Median Margin (%)"
                      stroke="#f8fafc"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="downside95"
                      name="5th Percentile Stress (%)"
                      stroke="#fb7185"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}