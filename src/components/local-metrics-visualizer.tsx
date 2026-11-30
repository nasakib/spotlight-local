'use client';

import { useState, useEffect } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend, Cell } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, TrendingUp } from 'lucide-react';
import { useFirebase } from '@/shared/providers/firebase/provider';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';

interface TrendData {
  date: string;
  searches: number;
  clicks: number;
  impressions: number;
  users: number;
}

interface LocalMetricsVisualizerProps {
  geohashPrefix?: string;
  title?: string;
  days?: number;
}

/**
 * Day 35: Local Metrics Visualizer.
 * Fetches local_trends documents and displays an interactive bar chart
 * showing peak activity by date in the business's geohash area.
 */
export function LocalMetricsVisualizer({
  geohashPrefix,
  title = 'Local Activity Trends',
  days = 7,
}: LocalMetricsVisualizerProps) {
  const { firestore } = useFirebase();
  const [data, setData] = useState<TrendData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firestore) return;

    const fetchTrends = async () => {
      setLoading(true);
      try {
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        const startDateStr = startDate.toISOString().split('T')[0];

        let q = query(
          collection(firestore, 'local_trends'),
          where('date', '>=', startDateStr),
          orderBy('date', 'desc'),
          limit(days * 5) // account for multiple geohash regions per day
        );

        if (geohashPrefix) {
          q = query(
            collection(firestore, 'local_trends'),
            where('geohashPrefix', '==', geohashPrefix),
            where('date', '>=', startDateStr),
            orderBy('date', 'desc'),
            limit(days)
          );
        }

        const snap = await getDocs(q);

        // Aggregate by date (sum across geohash regions if no filter)
        const byDate: Record<string, TrendData> = {};
        snap.docs.forEach(doc => {
          const d = doc.data();
          const date = d.date || '';
          if (!byDate[date]) {
            byDate[date] = { date, searches: 0, clicks: 0, impressions: 0, users: 0 };
          }
          byDate[date].searches += d.totalSearches || 0;
          byDate[date].clicks += d.totalClicks || 0;
          byDate[date].impressions += d.totalImpressions || 0;
          byDate[date].users += d.uniqueUserCount || 0;
        });

        const sorted = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
        setData(sorted);
      } catch (error) {
        console.error('[LocalMetrics] Error fetching trends:', error);
      }
      setLoading(false);
    };

    fetchTrends();
  }, [firestore, geohashPrefix, days]);

  // Color palette for the bars
  const COLORS = ['hsl(var(--primary) / 0.6)', 'hsl(var(--primary))', 'hsl(var(--primary) / 0.85)'];

  const formatted = data.map(d => ({
    ...d,
    label: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  }));

  return (
    <Card className="border-border/60 bg-background rounded-3xl overflow-hidden">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          {title}
        </CardTitle>
        <CardDescription>
          {days}-day local activity snapshot
          {geohashPrefix ? ` for region ${geohashPrefix}` : ''}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : formatted.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            No trend data available for this period.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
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
                dataKey="searches"
                name="Searches"
                fill={COLORS[0]}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              >
                {formatted.map((_, i) => (
                  <Cell key={i} fill={COLORS[0]} />
                ))}
              </Bar>
              <Bar
                dataKey="clicks"
                name="Clicks"
                fill={COLORS[1]}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              >
                {formatted.map((_, i) => (
                  <Cell key={i} fill={COLORS[1]} />
                ))}
              </Bar>
              <Bar
                dataKey="users"
                name="Active Users"
                fill={COLORS[2]}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              >
                {formatted.map((_, i) => (
                  <Cell key={i} fill={COLORS[2]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

