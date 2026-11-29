import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ClauseFindingDraft } from '../types/contracts';

interface FinalizedOutcomeChartProps {
  findings: ClauseFindingDraft[];
  entitiesMaskedCount: number;
}

interface ChartBucket {
  severity: string;
  accepted: number;
  pending: number;
  dismissed: number;
  total: number;
}

export function FinalizedOutcomeChart({
  findings,
  entitiesMaskedCount,
}: FinalizedOutcomeChartProps) {
  const { chartData, engineCounts, resolvedCount, criticalRemaining } = useMemo(() => {
    const buckets: Record<'critical' | 'moderate' | 'acceptable', ChartBucket> = {
      critical: { severity: 'Critical Risk', accepted: 0, pending: 0, dismissed: 0, total: 0 },
      moderate: { severity: 'Moderate', accepted: 0, pending: 0, dismissed: 0, total: 0 },
      acceptable: { severity: 'Aligned', accepted: 0, pending: 0, dismissed: 0, total: 0 },
    };

    const engines = {
      on_device_nano: 0,
      local_ruleset: 0,
      cloud_gemini: 0,
    };

    let resolved = 0;
    let unresolvedCritical = 0;

    for (const f of findings) {
      const bucket = buckets[f.severity];
      bucket[f.resolutionState] += 1;
      bucket.total += 1;
      engines[f.sourceEngine] += 1;

      if (f.resolutionState !== 'pending') {
        resolved += 1;
      } else if (f.severity === 'critical') {
        unresolvedCritical += 1;
      }
    }

    return {
      chartData: [buckets.critical, buckets.moderate, buckets.acceptable],
      engineCounts: engines,
      resolvedCount: resolved,
      criticalRemaining: unresolvedCritical,
    };
  }, [findings]);

  return (
    <div className="px-5 py-5 border-b border-slate-200 bg-slate-50/70 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Finalized Audit Outcome — Finding Severity Distribution
          </h3>
          <p className="text-xs text-slate-500">
            Clause risk posture segmented by severity tier and legal counsel resolution status.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
          <span>
            {resolvedCount}/{findings.length} clauses resolved
          </span>
          <span aria-hidden="true">·</span>
          <span>{entitiesMaskedCount} PII tokens protected</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Recharts Stacked Severity Distribution Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-4">
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                barCategoryGap="28%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="severity"
                  tick={{ fill: '#334155', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#0F172A',
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  iconType="square"
                />
                <Bar
                  dataKey="accepted"
                  name="Accepted Redline"
                  stackId="resolution"
                  fill="#15803D"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="pending"
                  name="Pending Review"
                  stackId="resolution"
                  fill="#D97706"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="dismissed"
                  name="Dismissed"
                  stackId="resolution"
                  fill="#64748B"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Tabular Severity & Engine Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col justify-between">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <th className="py-2 px-3.5 font-medium">Severity Tier</th>
                <th className="py-2 px-3.5 font-medium text-right">Accepted</th>
                <th className="py-2 px-3.5 font-medium text-right">Pending</th>
                <th className="py-2 px-3.5 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {chartData.map((row) => (
                <tr key={row.severity}>
                  <td className="py-2.5 px-3.5 font-medium text-slate-900">{row.severity}</td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-emerald-700">
                    {row.accepted}
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-amber-700">
                    {row.pending}
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {row.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="px-3.5 py-3 border-t border-slate-200 bg-slate-50 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>Unresolved critical findings</span>
              <span
                className={`font-mono tabular-nums font-semibold ${
                  criticalRemaining > 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {criticalRemaining}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Engine attribution</span>
              <span className="font-mono tabular-nums text-slate-800">
                Nano {engineCounts.on_device_nano} · Local {engineCounts.local_ruleset} · Cloud{' '}
                {engineCounts.cloud_gemini}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
