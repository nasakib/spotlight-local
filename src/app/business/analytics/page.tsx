
'use client';

import { Suspense, useState, useEffect } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { getAdAnalytics } from '@/services/analytics';
import type { AdAnalyticsData } from '@/services/analytics';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Eye, Handshake, MousePointerClick, DollarSign, Sparkles, Bot } from 'lucide-react';
import dynamic from 'next/dynamic';
import { getBusinessProfilesForOwner } from '@/features/business/server/db';
import { Icons } from '@/components/icons';

const AnalyticsBarChart = dynamic(
  () => import('@/components/analytics-bar-chart').then((mod) => mod.AnalyticsBarChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-[280px] w-full bg-muted/30 animate-pulse rounded-2xl border border-border/40 flex flex-col items-center justify-center gap-2">
        <Icons.spinner className="h-6 w-6 animate-spin text-muted-foreground" />
        <span className="text-xs text-muted-foreground font-medium">Loading analytics chart...</span>
      </div>
    ),
  }
);
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';
import type { BusinessIncentive, BusinessProfile } from '@/lib/types';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  askBusinessAdvisorAction,
  createBusinessIncentiveAction,
  getBusinessTaxSummaryAction,
  toggleBusinessIncentiveAction,
} from './actions';

async function fetchAnalytics(input: {
  userId: string;
  requestedBusinessId?: string | null;
  activeBusinessId?: string | null;
}): Promise<{
  analyticsData: AdAnalyticsData | null;
  businessName: string;
  selectedBusinessId: string;
  ownedBusinesses: Pick<BusinessProfile, 'id' | 'name' | 'incentives'>[];
  incentives: BusinessIncentive[];
  error?: string;
}> {
  const ownedBusinesses = await getBusinessProfilesForOwner(input.userId);
  if (!ownedBusinesses.length) {
    return {
      analyticsData: null,
      businessName: '',
      selectedBusinessId: '',
      ownedBusinesses: [],
      incentives: [],
      error: 'No Business Profile Found',
    };
  }

  const preferredBusinessId = input.requestedBusinessId || input.activeBusinessId;
  const selectedBusiness =
    ownedBusinesses.find((entry) => entry.id === preferredBusinessId) ||
    ownedBusinesses[0];

  const analyticsData = await getAdAnalytics(input.userId, selectedBusiness.id);
  return {
    analyticsData,
    businessName: selectedBusiness.name,
    selectedBusinessId: selectedBusiness.id,
    ownedBusinesses: ownedBusinesses.map((entry) => ({
      id: entry.id,
      name: entry.name,
      incentives: entry.incentives,
    })),
    incentives: selectedBusiness.incentives || [],
  };
}

/**
 * Renders the business analytics page.
 * This component fetches and displays ad analytics data for the user's business.
 * It handles user authentication, data fetching, loading, and error states.
 */
function BusinessAnalyticsPageContent() {
  const { user, loading: isUserLoading } = useUser();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  // State for the analytics data, and business name.
  const [analytics, setAnalytics] = useState<AdAnalyticsData | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [ownedBusinesses, setOwnedBusinesses] = useState<Array<Pick<BusinessProfile, 'id' | 'name' | 'incentives'>>>([]);
  const [incentives, setIncentives] = useState<BusinessIncentive[]>([]);

  const [incentiveTitle, setIncentiveTitle] = useState('');
  const [incentiveDescription, setIncentiveDescription] = useState('');
  const [incentiveType, setIncentiveType] = useState<BusinessIncentive['type']>('discount_percent');
  const [incentiveValue, setIncentiveValue] = useState('10');
  const [incentiveThreshold, setIncentiveThreshold] = useState('0');
  const [isSavingIncentive, setIsSavingIncentive] = useState(false);

  const [advisorQuestion, setAdvisorQuestion] = useState('');
  const [advisorAnswer, setAdvisorAnswer] = useState('');
  const [advisorTaxPreview, setAdvisorTaxPreview] = useState<{
    state: string;
    totalTax: number;
    stateTax: number;
    localTax: number;
    serviceTax: number;
    greenTax: number;
  } | null>(null);
  const [isAdvisorLoading, setIsAdvisorLoading] = useState(false);

  const [taxSummary, setTaxSummary] = useState<{
    totalTaxCollected: number;
    stateTaxCollected: number;
    localTaxCollected: number;
    serviceTaxCollected: number;
    greenTaxCollected: number;
    states: Array<{
      state: string;
      totalTax: number;
      stateTax: number;
      localTax: number;
      serviceTax: number;
      greenTax: number;
    }>;
  } | null>(null);
  const [isTaxSummaryLoading, setIsTaxSummaryLoading] = useState(false);

  // Redirects to the sign-in page if the user is not authenticated.
  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/signin?redirect=/business/analytics');
    }
  }, [user, isUserLoading, router]);

  const { run: runFetchAnalytics, isLoading } = useAsyncFlow(fetchAnalytics, {
    onSuccess: ({ analyticsData, businessName, selectedBusinessId, ownedBusinesses, incentives, error }) => {
      if (error) {
        toast({
            title: 'No Business Profile Found',
            description: 'You need to create a business profile before you can view analytics.',
            variant: 'destructive',
        });
        router.push('/business/dashboard');
        return;
      }
      setBusinessName(businessName);
      setAnalytics(analyticsData);
      setSelectedBusinessId(selectedBusinessId);
      setOwnedBusinesses(ownedBusinesses);
      setIncentives(incentives);
    },
    onError: (error) => {
      toast({
        title: 'Error Loading Analytics',
        description: (error as Error).message,
        variant: 'destructive',
      });
    },
  });

  // Fetches the analytics data when the component mounts or the user changes.
  useEffect(() => {
    if (user) {
      runFetchAnalytics({
        userId: user.uid,
        requestedBusinessId: searchParams.get('businessId'),
        activeBusinessId: activeActor?.type === 'BUSINESS' ? activeActor.id : null,
      });
    }
  }, [activeActor, runFetchAnalytics, searchParams, user]);

  useEffect(() => {
    const loadTaxSummary = async () => {
      if (!user || !selectedBusinessId) {
        setTaxSummary(null);
        return;
      }

      setIsTaxSummaryLoading(true);
      const result = await getBusinessTaxSummaryAction(user.uid, selectedBusinessId);
      if (result.error || !result.summary) {
        setTaxSummary(null);
      } else {
        setTaxSummary(result.summary);
      }
      setIsTaxSummaryLoading(false);
    };

    loadTaxSummary();
  }, [selectedBusinessId, user]);

  const handleBusinessChange = async (businessId: string) => {
    if (!user) return;
    await runFetchAnalytics({
      userId: user.uid,
      requestedBusinessId: businessId,
      activeBusinessId: activeActor?.type === 'BUSINESS' ? activeActor.id : null,
    });
  };

  const handleCreateIncentive = async () => {
    if (!user || !selectedBusinessId) return;

    const numericValue = Number(incentiveValue);
    const numericThreshold = Number(incentiveThreshold);
    if (!incentiveTitle.trim() || !Number.isFinite(numericValue)) {
      toast({
        title: 'Invalid incentive',
        description: 'A title and numeric value are required.',
        variant: 'destructive',
      });
      return;
    }

    setIsSavingIncentive(true);
    try {
      const result = await createBusinessIncentiveAction(user.uid, selectedBusinessId, {
        title: incentiveTitle,
        description: incentiveDescription,
        type: incentiveType,
        value: numericValue,
        threshold: Number.isFinite(numericThreshold) ? numericThreshold : 0,
      });

      if (result.error || !result.incentive) {
        throw new Error(result.error || 'Failed to create incentive.');
      }

      setIncentives((prev) => [...prev, result.incentive!]);
      setIncentiveTitle('');
      setIncentiveDescription('');
      setIncentiveValue('10');
      setIncentiveThreshold('0');
      toast({ title: 'Incentive created', description: 'Your incentive is now available in analytics.' });
    } catch (error) {
      toast({
        title: 'Could not create incentive',
        description: error instanceof Error ? error.message : 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsSavingIncentive(false);
    }
  };

  const handleToggleIncentive = async (incentiveId: string, nextIsActive: boolean) => {
    if (!user || !selectedBusinessId) return;
    const previous = incentives;
    setIncentives((prev) =>
      prev.map((entry) =>
        entry.id === incentiveId
          ? {
              ...entry,
              isActive: nextIsActive,
            }
          : entry
      )
    );

    const result = await toggleBusinessIncentiveAction(user.uid, selectedBusinessId, incentiveId, nextIsActive);
    if (result.error || !result.incentives) {
      setIncentives(previous);
      toast({
        title: 'Unable to update incentive',
        description: result.error || 'Try again in a moment.',
        variant: 'destructive',
      });
      return;
    }

    setIncentives(result.incentives);
  };

  const handleAdvisorSubmit = async () => {
    if (!user || !selectedBusinessId) return;
    if (!advisorQuestion.trim()) {
      toast({ title: 'Ask a question', description: 'Describe the challenge your business needs help with.' });
      return;
    }

    setIsAdvisorLoading(true);
    setAdvisorAnswer('');
    try {
      const result = await askBusinessAdvisorAction(user.uid, selectedBusinessId, advisorQuestion);
      if (result.error || !result.answer) {
        throw new Error(result.error || 'No response from advisor.');
      }
      setAdvisorAnswer(result.answer);
      setAdvisorTaxPreview(result.taxPreview || null);
    } catch (error) {
      toast({
        title: 'Advisor request failed',
        description: error instanceof Error ? error.message : 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsAdvisorLoading(false);
    }
  };

  // Render nothing while redirecting or loading the initial user state.
  if (!user) {
    return null;
  }

  // Shows a spinner while the data is loading.
  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Icons.spinner className="h-10 w-10" />
      </div>
    );
  }
  
  const summary = analytics?.summary;
  const timeSeries = analytics?.timeSeries ?? [];
  const recentDays = timeSeries.slice(-7).reverse();

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 py-6 sm:py-10">
      <header className="mb-6 sm:mb-10 text-center flex flex-col items-center">
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-primary break-words break-all">
          Promotions Analytics
        </h1>
        <p className="mt-2 sm:mt-3 text-sm sm:text-base md:text-lg text-muted-foreground max-w-2xl break-words">
          Performance dashboard for <span className="font-semibold text-foreground break-all">{businessName}</span>. Reach and engagement are modeled from live credits, incentives, inventory, and completed business transactions.
        </p>
        {ownedBusinesses.length > 1 && (
          <div className="mt-4 w-full max-w-sm">
            <Label htmlFor="analytics-business-select" className="sr-only">Select business</Label>
            <Select value={selectedBusinessId} onValueChange={handleBusinessChange}>
              <SelectTrigger id="analytics-business-select">
                <SelectValue placeholder="Select business" />
              </SelectTrigger>
              <SelectContent>
                {ownedBusinesses.map((business) => (
                  <SelectItem key={business.id} value={business.id}>
                    {business.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </header>

      {!analytics || !summary ? (
         <Card className="border-border/60 bg-background rounded-3xl mx-auto max-w-2xl text-center">
            <CardHeader>
                <CardTitle className="break-words">Analytics Coming Soon</CardTitle>
                <CardDescription className="break-words">
                    Once your promotions are active, you&apos;ll see performance data here. This includes views, engagement, and more.
                </CardDescription>
            </CardHeader>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 mb-6 sm:mb-8">
            <Card className="border-border/60 bg-background rounded-3xl flex flex-col justify-center text-center">
                <CardHeader className="flex flex-col items-center justify-center space-y-1 pb-2 gap-1">
                    <Eye className="h-5 w-5 text-muted-foreground" />
                    <CardTitle className="text-xs sm:text-sm font-semibold break-words">Estimated Reach</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center">
                    <div className="text-3xl sm:text-4xl font-black tracking-tight text-primary break-all">{summary.totalImpressions.toLocaleString()}</div>
                    <p className="text-[10px] sm:text-xs text-muted-foreground mt-1 break-words">Modeled from current business activity</p>
                </CardContent>
            </Card>
            <Card className="border-border/60 bg-background rounded-3xl flex flex-col justify-center text-center">
                <CardHeader className="flex flex-col items-center justify-center space-y-1 pb-2 gap-1">
                    <Handshake className="h-5 w-5 text-muted-foreground" />
                    <CardTitle className="text-xs sm:text-sm font-semibold break-words">Engagement Signals</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center">
                    <div className="text-3xl sm:text-4xl font-black tracking-tight text-primary break-all">{summary.totalClicks.toLocaleString()}</div>
                    <p className="text-[10px] sm:text-xs text-muted-foreground mt-1 break-words">Estimated actions from that reach</p>
                </CardContent>
            </Card>
            <Card className="border-border/60 bg-background rounded-3xl flex flex-col justify-center text-center">
                <CardHeader className="flex flex-col items-center justify-center space-y-1 pb-2 gap-1">
                    <MousePointerClick className="h-5 w-5 text-muted-foreground" />
                    <CardTitle className="text-xs sm:text-sm font-semibold break-words">Engagement Rate</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center">
                    <div className="text-3xl sm:text-4xl font-black tracking-tight text-primary break-all">{summary.ctr.toFixed(2)}%</div>
                    <p className="text-[10px] sm:text-xs text-muted-foreground mt-1 break-words">Estimated reach to action ratio</p>
                </CardContent>
            </Card>
            <Card className="border-border/60 bg-background rounded-3xl flex flex-col justify-center text-center">
                <CardHeader className="flex flex-col items-center justify-center space-y-1 pb-2 gap-1">
                    <DollarSign className="h-5 w-5 text-muted-foreground" />
                    <CardTitle className="text-xs sm:text-sm font-semibold break-words">Avg Cost Per Signal</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center">
                    <div className="text-3xl sm:text-4xl font-black tracking-tight text-primary break-all">${(summary.avgCpc / 100).toFixed(2)}</div>
                    <p className="text-[10px] sm:text-xs text-muted-foreground mt-1 break-words">Spend divided by modeled actions</p>
                </CardContent>
            </Card>
          </div>

          <Card className="border-border/60 bg-background overflow-hidden rounded-3xl mb-8">
            <CardContent className="pt-6">
              <AnalyticsBarChart data={recentDays} />
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-background overflow-hidden rounded-3xl">
            <CardHeader className="text-center sm:text-left">
              <CardTitle className="text-base sm:text-lg break-words">Daily Breakdown</CardTitle>
              <CardDescription className="break-words">Tabular view of daily estimated reach and engagement.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px]">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Date</th>
                      <th className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Views</th>
                      <th className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Clicks</th>
                      <th className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">CTR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentDays.map((day) => {
                      const dailyCtr = day.impressions > 0 ? (day.clicks / day.impressions) * 100 : 0;
                      return (
                        <tr key={day.date} className="border-b last:border-b-0">
                          <td className="px-4 py-3 text-sm font-medium">{day.date}</td>
                          <td className="px-4 py-3 text-sm">{day.impressions.toLocaleString()}</td>
                          <td className="px-4 py-3 text-sm">{day.clicks.toLocaleString()}</td>
                          <td className="px-4 py-3 text-sm font-semibold">{dailyCtr.toFixed(2)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 grid-cols-1 xl:grid-cols-2 mt-6 sm:mt-8">
            <Card className="border-border/60 bg-background rounded-3xl xl:col-span-2">
              <CardHeader>
                <CardTitle className="text-base sm:text-lg">Tax Collection Summary</CardTitle>
                <CardDescription>
                  Tracks state, local, and service taxes collected from business-linked transactions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isTaxSummaryLoading ? (
                  <div className="py-3 flex items-center gap-2 text-sm text-muted-foreground">
                    <Icons.spinner className="h-4 w-4 animate-spin" />
                    Loading tax summary...
                  </div>
                ) : !taxSummary ? (
                  <p className="text-sm text-muted-foreground">No taxable transactions recorded yet.</p>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                      <div className="rounded-xl border border-border/50 p-3">
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Total</p>
                        <p className="text-xl font-black">${taxSummary.totalTaxCollected.toFixed(2)}</p>
                      </div>
                      <div className="rounded-xl border border-border/50 p-3">
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">State</p>
                        <p className="text-xl font-black">${taxSummary.stateTaxCollected.toFixed(2)}</p>
                      </div>
                      <div className="rounded-xl border border-border/50 p-3">
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Local</p>
                        <p className="text-xl font-black">${taxSummary.localTaxCollected.toFixed(2)}</p>
                      </div>
                      <div className="rounded-xl border border-border/50 p-3">
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Services</p>
                        <p className="text-xl font-black">${taxSummary.serviceTaxCollected.toFixed(2)}</p>
                      </div>
                      <div className="rounded-xl border border-border/50 p-3">
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Green</p>
                        <p className="text-xl font-black">${taxSummary.greenTaxCollected.toFixed(2)}</p>
                      </div>
                    </div>

                    {taxSummary.states.length > 0 && (
                      <div className="overflow-x-auto rounded-xl border border-border/50">
                        <table className="w-full min-w-[620px] text-sm">
                          <thead>
                            <tr className="border-b bg-muted text-left">
                              <th className="px-3 py-2 font-semibold">State</th>
                              <th className="px-3 py-2 font-semibold">Total Tax</th>
                              <th className="px-3 py-2 font-semibold">State</th>
                              <th className="px-3 py-2 font-semibold">Local</th>
                              <th className="px-3 py-2 font-semibold">Service</th>
                              <th className="px-3 py-2 font-semibold">Green</th>
                            </tr>
                          </thead>
                          <tbody>
                            {taxSummary.states.map((entry) => (
                              <tr key={entry.state} className="border-b last:border-b-0">
                                <td className="px-3 py-2 font-semibold">{entry.state}</td>
                                <td className="px-3 py-2">${entry.totalTax.toFixed(2)}</td>
                                <td className="px-3 py-2">${entry.stateTax.toFixed(2)}</td>
                                <td className="px-3 py-2">${entry.localTax.toFixed(2)}</td>
                                <td className="px-3 py-2">${entry.serviceTax.toFixed(2)}</td>
                                <td className="px-3 py-2">${entry.greenTax.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border/60 bg-background rounded-3xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Sparkles className="h-4 w-4" />
                  Incentives Builder
                </CardTitle>
                <CardDescription>Create and toggle promotions directly from analytics.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="incentive-title">Title</Label>
                    <Input
                      id="incentive-title"
                      value={incentiveTitle}
                      onChange={(event) => setIncentiveTitle(event.target.value)}
                      placeholder="Lunch loyalty boost"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="incentive-description">Description</Label>
                    <Textarea
                      id="incentive-description"
                      value={incentiveDescription}
                      onChange={(event) => setIncentiveDescription(event.target.value)}
                      placeholder="Example: Give 10% off after 3 weekday visits."
                      rows={2}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="incentive-type">Type</Label>
                    <Select value={incentiveType} onValueChange={(value) => setIncentiveType(value as BusinessIncentive['type'])}>
                      <SelectTrigger id="incentive-type">
                        <SelectValue placeholder="Choose type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="discount_percent">Discount %</SelectItem>
                        <SelectItem value="bonus_points">Bonus Points</SelectItem>
                        <SelectItem value="bundle">Bundle Offer</SelectItem>
                        <SelectItem value="service_credit">Service Credit</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="incentive-value">Value</Label>
                    <Input
                      id="incentive-value"
                      type="number"
                      value={incentiveValue}
                      onChange={(event) => setIncentiveValue(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="incentive-threshold">Threshold</Label>
                    <Input
                      id="incentive-threshold"
                      type="number"
                      value={incentiveThreshold}
                      onChange={(event) => setIncentiveThreshold(event.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>

                <Button onClick={handleCreateIncentive} disabled={isSavingIncentive || !selectedBusinessId} className="w-full">
                  {isSavingIncentive ? <Icons.spinner className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Create Incentive
                </Button>

                <div className="space-y-2">
                  {incentives.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No incentives configured yet.</p>
                  ) : (
                    incentives.map((entry) => (
                      <div key={entry.id} className="rounded-xl border border-border/50 p-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-sm">{entry.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {entry.type} • value {entry.value} • threshold {entry.threshold}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant={entry.isActive ? 'default' : 'outline'}
                          onClick={() => handleToggleIncentive(entry.id, !entry.isActive)}
                        >
                          {entry.isActive ? 'Active' : 'Inactive'}
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60 bg-background rounded-3xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Bot className="h-4 w-4" />
                  Local-First AI Business Advisor
                </CardTitle>
                <CardDescription>
                  Ask for tactical recommendations that prioritize neighborhood growth, repeat visits, and local partnerships.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="advisor-question">Question</Label>
                  <Textarea
                    id="advisor-question"
                    rows={4}
                    value={advisorQuestion}
                    onChange={(event) => setAdvisorQuestion(event.target.value)}
                    placeholder="How should we increase weekday lunch traffic without over-discounting?"
                  />
                </div>
                <Button onClick={handleAdvisorSubmit} disabled={isAdvisorLoading || !selectedBusinessId} className="w-full">
                  {isAdvisorLoading ? <Icons.spinner className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Ask Advisor
                </Button>

                {advisorAnswer && (
                  <div className="rounded-xl border border-border/50 p-4 space-y-3">
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{advisorAnswer}</p>
                    {advisorTaxPreview && (
                      <div className="text-xs text-muted-foreground border-t border-border/40 pt-2">
                        Tax preview ({advisorTaxPreview.state}): total ${advisorTaxPreview.totalTax.toFixed(2)} on $100 mixed revenue
                        (state ${advisorTaxPreview.stateTax.toFixed(2)}, local ${advisorTaxPreview.localTax.toFixed(2)}, services ${advisorTaxPreview.serviceTax.toFixed(2)}, green ${advisorTaxPreview.greenTax.toFixed(2)}).
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

    </div>
  );
}

export default function BusinessAnalyticsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center">
          <Icons.spinner className="h-10 w-10 animate-spin" />
        </div>
      }
    >
      <BusinessAnalyticsPageContent />
    </Suspense>
  );
}

