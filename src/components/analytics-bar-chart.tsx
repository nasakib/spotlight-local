'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';

interface DailyMetric {
  date: string;
  impressions: number;
  clicks: number;
}

/**
 * 7-day trailing bar chart comparing profile views (impressions) to ad clicks.
 * Data is passed in from the analytics page — this component is purely presentational.
 */
export function AnalyticsBarChart({ data }: { data: DailyMetric[] }) {
  if (!data || data.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        No daily data available yet.
      </div>
    );
  }

  // Format date labels to short format (e.g., "Jan 5")
  const formatted = data.map((d) => ({
    ...d,
    label: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  }));

  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={formatted} margin={{ top: 8, right: 16, left: -8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.3)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
          tickLine={false}
          axisLine={false}
          width={40}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: 'hsl(var(--card))',
            border: '1px solid hsl(var(--border) / 0.4)',
            borderRadius: '12px',
            fontSize: '12px',
            fontWeight: 500,
          }}
          cursor={{ fill: 'hsl(var(--muted) / 0.4)' }}
        />
        <Legend
          wrapperStyle={{ fontSize: '11px', fontWeight: 600 }}
          iconType="circle"
          iconSize={8}
        />
        <Bar
          dataKey="impressions"
          name="Views"
          fill="hsl(var(--primary) / 0.7)"
          radius={[4, 4, 0, 0]}
          maxBarSize={32}
        />
        <Bar
          dataKey="clicks"
          name="Clicks"
          fill="hsl(var(--primary))"
          radius={[4, 4, 0, 0]}
          maxBarSize={32}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

