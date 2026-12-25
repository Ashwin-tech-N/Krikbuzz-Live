import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../contexts/ThemeContext';
import type { OverProgressPoint } from '../../types';

interface RunWormChartProps {
  data: OverProgressPoint[];
  homeLabel: string;
  awayLabel: string;
  hasSecondInnings: boolean;
}

export function RunWormChart({
  data,
  homeLabel,
  awayLabel,
  hasSecondInnings,
}: RunWormChartProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const palette = useMemo(
    () => ({
      grid: isDark ? '#253144' : '#DFE5ED',
      axis: isDark ? '#98A6B8' : '#5A677E',
      accent: isDark ? '#397EFF' : '#2563EB',
      live: isDark ? '#FF4658' : '#E23B4D',
      mutedLine: isDark ? '#98A6B8' : '#8292AB',
      tooltipBg: isDark ? '#0D121C' : '#FFFFFF',
      tooltipBorder: isDark ? '#253144' : '#DFE5ED',
      tooltipText: isDark ? '#F5F7FA' : '#172033',
      cursorBg: isDark ? '#192536' : '#EEF2F7',
    }),
    [isDark],
  );

  const perOverData = useMemo(() => {
    return data.map((point, idx) => {
      const prev = idx > 0 ? data[idx - 1] : undefined;
      const activeTotal = hasSecondInnings ? point.teamB ?? point.teamA : point.teamA;
      const prevTotal = prev
        ? hasSecondInnings
          ? prev.teamB ?? prev.teamA
          : prev.teamA
        : 0;
      return {
        over: point.over,
        runs: Math.max(0, activeTotal - prevTotal),
        wicket: Boolean(point.wicket),
      };
    });
  }, [data, hasSecondInnings]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
      <section aria-label="Cumulative scoring worm" className="lg:col-span-7 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-kb-border pb-3">
          <div>
            <h2 className="text-xl font-bold text-kb-text tracking-tight">Scoring worm</h2>
            <p className="text-xs text-kb-muted mt-0.5">Cumulative innings total by over</p>
          </div>
          <div className="flex items-center gap-5 font-mono text-[11px] text-kb-muted">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-0.5 bg-kb-muted inline-block" aria-hidden="true" />
              {homeLabel}
            </span>
            {hasSecondInnings ? (
              <span className="inline-flex items-center gap-2 text-kb-text">
                <span className="w-3 h-0.5 bg-kb-accent inline-block" aria-hidden="true" />
                {awayLabel}
              </span>
            ) : null}
          </div>
        </div>

        <div className="h-[280px] sm:h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 12, left: -14, bottom: 4 }}>
              <CartesianGrid stroke={palette.grid} strokeDasharray="2 4" vertical={false} />
              <XAxis
                dataKey="over"
                stroke={palette.axis}
                tick={{ fill: palette.axis, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                tickLine={false}
                axisLine={{ stroke: palette.grid }}
              />
              <YAxis
                stroke={palette.axis}
                tick={{ fill: palette.axis, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: palette.tooltipBg,
                  borderColor: palette.tooltipBorder,
                  borderRadius: '2px',
                  fontSize: '12px',
                  color: palette.tooltipText,
                }}
                labelFormatter={(label) => `Over ${label}`}
              />
              <Line
                type="monotone"
                dataKey="teamA"
                name={homeLabel}
                stroke={palette.mutedLine}
                strokeWidth={2}
                strokeDasharray={hasSecondInnings ? '4 4' : undefined}
                dot={false}
                activeDot={{ r: 4, fill: palette.mutedLine }}
              />
              {hasSecondInnings ? (
                <Line
                  type="monotone"
                  dataKey="teamB"
                  name={awayLabel}
                  stroke={palette.accent}
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 5, fill: palette.accent }}
                />
              ) : null}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section aria-label="Runs per over chart" className="lg:col-span-5 lg:border-l lg:border-kb-border lg:pl-8 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-kb-border pb-3">
          <div>
            <h2 className="text-xl font-bold text-kb-text tracking-tight">Runs per over</h2>
            <p className="text-xs text-kb-muted mt-0.5">
              {hasSecondInnings ? awayLabel : homeLabel} · Red indicates wicket over
            </p>
          </div>
        </div>

        <div className="h-[280px] sm:h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={perOverData} margin={{ top: 10, right: 6, left: -18, bottom: 4 }}>
              <CartesianGrid stroke={palette.grid} strokeDasharray="2 4" vertical={false} />
              <XAxis
                dataKey="over"
                stroke={palette.axis}
                tick={{ fill: palette.axis, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                tickLine={false}
                axisLine={{ stroke: palette.grid }}
              />
              <YAxis
                stroke={palette.axis}
                tick={{ fill: palette.axis, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={{ fill: palette.cursorBg, opacity: 0.6 }}
                contentStyle={{
                  backgroundColor: palette.tooltipBg,
                  borderColor: palette.tooltipBorder,
                  borderRadius: '2px',
                  fontSize: '12px',
                  color: palette.tooltipText,
                }}
                labelFormatter={(label) => `Over ${label}`}
                formatter={(value) => [`${value} runs`, 'Scored']}
              />
              <Bar dataKey="runs" radius={[2, 2, 0, 0]} maxBarSize={20}>
                {perOverData.map((entry) => (
                  <Cell
                    key={`over-${entry.over}`}
                    fill={entry.wicket ? palette.live : palette.accent}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
