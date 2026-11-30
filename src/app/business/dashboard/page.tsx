
'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useFirebase, useUser } from '@/shared/providers/firebase/provider';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Building,
  CalendarRange,
  CreditCard,
  Info,
  Package2,
  PlusCircle,
  ScanLine,
  Upload,
  Users as UsersIcon,
} from 'lucide-react';
import type { BusinessInventoryItem, BusinessProfile } from '@/lib/types';
import {
  createBusinessProfile,
  getBusinessProfilesForOwner,
  upsertBusinessProfile,
  topOffBusinessFromUserBalance,
} from '@/features/business/server/db';
import {
  getInventoryForBusiness,
  importInventoryCsv,
  upsertInventoryItemByUpc,
} from '@/services/server/firestore/business-inventory';
import { uploadFile } from '@/lib/firebase';
import Link from 'next/link';
import { BusinessProfileForm, type BusinessProfileFormValues } from './BusinessProfileForm';
import { DemandWidget } from '@/components/demand-widget';
import { FirebaseStorage } from 'firebase/storage';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/**
 * Deeply serializes Firestore Timestamp objects in a snapshot data object.
 * Converts any value with `.toDate()` or `{seconds}` shape into an ISO string.
 */
function serializeSnapshotData(data: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!value) {
      result[key] = value;
    } else if (typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      result[key] = (value as { toDate: () => Date }).toDate().toISOString();
    } else if (typeof value === 'object' && 'seconds' in value && typeof (value as { seconds: number }).seconds === 'number') {
      result[key] = new Date((value as { seconds: number }).seconds * 1000).toISOString();
    } else if (Array.isArray(value)) {
      result[key] = value;
    } else if (typeof value === 'object') {
      result[key] = serializeSnapshotData(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

type CsvInventoryRow = {
  upc: string;
  name?: string;
  price: number;
  quantity?: number;
  brand?: string;
  description?: string;
};

function parseInventoryCsv(csvText: string): CsvInventoryRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const hasHeader = /upc/i.test(lines[0]);
  const dataLines = hasHeader ? lines.slice(1) : lines;

  return dataLines
    .map((line) => {
      const [upc, name, priceRaw, quantityRaw, brand, description] = line.split(',').map((entry) => entry.trim());
      return {
        upc,
        name: name || undefined,
        price: Number(priceRaw),
        quantity: quantityRaw ? Number(quantityRaw) : undefined,
        brand: brand || undefined,
        description: description || undefined,
      };
    })
    .filter((row) => row.upc && Number.isFinite(row.price));
}

async function saveBusinessProfile(
  ownerId: string,
  businessId: string | null,
  storage: FirebaseStorage,
  existingPhotos: string[],
  data: BusinessProfileFormValues
): Promise<BusinessProfile> {
  const uploadPhotos = async (photos: FileList) => {
    if (!ownerId || !storage) return [];

    const photoUrls: string[] = [];
    const uploadTarget = businessId || `new-${ownerId}`;
    for (const file of Array.from(photos)) {
      const url = await uploadFile(storage, file, `business_profiles/${uploadTarget}/photos`);
      photoUrls.push(url);
    }
    return photoUrls;
  };

  const newPhotoUrls = data.photos ? await uploadPhotos(data.photos) : [];
  const allPhotoUrls = [...existingPhotos, ...newPhotoUrls];

  const { overflowPartnersString, promotionsList, endOfDayDealsList, ...restData } = data;
  const overflowPartners = overflowPartnersString
    ? overflowPartnersString.split(',').map((entry) => entry.trim()).filter(Boolean)
    : [];

  const promotions = promotionsList?.map((entry) => entry.value).filter((value) => value.trim() !== '').join('\n') || '';
  const endOfDayDeals = endOfDayDealsList?.map((entry) => entry.value).filter((value) => value.trim() !== '').join('\n') || '';

  const profileData = {
    ...restData,
    overflowPartners,
    photos: allPhotoUrls,
    promotions,
    endOfDayDeals,
  };

  if (businessId) {
    await upsertBusinessProfile(ownerId, profileData, businessId);
    return {
      id: businessId,
      ownerId,
      ...profileData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as BusinessProfile;
  }

  return createBusinessProfile(ownerId, profileData);
}

/**
 * Renders the business dashboard page.
 * Supports multiple businesses, owner-to-business credit top-offs, and UPC inventory workflows.
 */
function BusinessDashboardPageContent() {
  const { user, loading: isUserLoading } = useUser();
  const { storage, firestore } = useFirebase();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const availableActors = actorContext?.availableActors || [];
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null);
  const [isDraftingNewBusiness, setIsDraftingNewBusiness] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [inventory, setInventory] = useState<BusinessInventoryItem[]>([]);
  const [isInventoryLoading, setIsInventoryLoading] = useState(false);
  const [isInventorySaving, setIsInventorySaving] = useState(false);

  const [topOffAmount, setTopOffAmount] = useState('100');
  const [upc, setUpc] = useState('');
  const [upcPrice, setUpcPrice] = useState('0');
  const [upcQuantity, setUpcQuantity] = useState('1');
  const [inventoryCsv, setInventoryCsv] = useState('upc,name,price,quantity,brand,description');

  const requestedBusinessId = useMemo(() => {
    const businessIdFromUrl = searchParams.get('businessId');
    if (businessIdFromUrl) return businessIdFromUrl;
    if (activeActor?.type === 'BUSINESS') return activeActor.id;
    return null;
  }, [searchParams, activeActor]);

  const selectedProfile = useMemo(
    () => profiles.find((profile) => profile.id === selectedBusinessId) || null,
    [profiles, selectedBusinessId]
  );

  const existingPhotos = useMemo(() => selectedProfile?.photos || [], [selectedProfile]);

  const userActor = availableActors.find((actor) => actor.type === 'USER' && actor.id === user?.uid);
  const userBalance = Number(userActor?.balance || 0);

  const withBusinessId = useCallback(
    (href: string) => (selectedBusinessId ? `${href}?businessId=${encodeURIComponent(selectedBusinessId)}` : href),
    [selectedBusinessId]
  );

  const loadOwnedBusinesses = useCallback(async () => {
    if (!user) return;

    setIsLoading(true);
    try {
      const rawProfiles = await getBusinessProfilesForOwner(user.uid);
      // Serialise to strip Firestore Timestamps that break the RSC boundary
      const ownedProfiles: BusinessProfile[] = JSON.parse(JSON.stringify(rawProfiles));
      setProfiles(ownedProfiles);

      const hasRequestedBusiness =
        requestedBusinessId && ownedProfiles.some((profile) => profile.id === requestedBusinessId);

      const nextBusinessId = hasRequestedBusiness
        ? requestedBusinessId
        : ownedProfiles[0]?.id || null;

      setSelectedBusinessId((current) => {
        if (current && ownedProfiles.some((profile) => profile.id === current)) {
          return current;
        }
        return nextBusinessId;
      });

      setIsDraftingNewBusiness(ownedProfiles.length === 0);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isAuthError = message.includes('not authenticated') || message.includes('permission');
      
      let description = `Something went wrong: ${message}. Try refreshing the page.`;
      if (isAuthError) {
        description = 'Please sign in again to access your businesses.';
      } else if (message.includes('Firebase') || message.includes('credentials') || message.includes('project')) {
        description = 'Server misconfiguration: Firebase Admin SDK credentials are missing or invalid in the .env file. Please check GOOGLE_APPLICATION_CREDENTIALS.';
      }

      toast({
        title: 'Unable to load businesses',
        description,
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [requestedBusinessId, toast, user]);

  const loadInventory = useCallback(async () => {
    if (!user || !selectedBusinessId) {
      setInventory([]);
      return;
    }

    setIsInventoryLoading(true);
    try {
      const inventoryItems = await getInventoryForBusiness(user.uid, selectedBusinessId);
      setInventory(inventoryItems);
    } catch (error) {
      toast({
        title: 'Unable to load inventory',
        description: error instanceof Error ? error.message : 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsInventoryLoading(false);
    }
  }, [selectedBusinessId, toast, user]);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/signin?redirect=/business/dashboard');
    }
  }, [user, isUserLoading, router]);

  useEffect(() => {
    if (!user) return;
    loadOwnedBusinesses();
  }, [loadOwnedBusinesses, user]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  // Real-time listener for any business owned by this user. Prevents the
  // "Create Business" empty state from racing with newly-created or freshly
  // hydrated business documents.
  useEffect(() => {
    if (!user || !firestore) return;

    const ownedQuery = query(collection(firestore, 'businesses'), where('ownerId', '==', user.uid));
    const unsubscribe = onSnapshot(
      ownedQuery,
      (snapshot) => {
        const liveProfiles = snapshot.docs.map(
          (docSnap) => ({ id: docSnap.id, ...serializeSnapshotData(docSnap.data()) }) as BusinessProfile,
        );

        setProfiles((previous) => {
          const merged = new Map<string, BusinessProfile>();
          previous.forEach((entry) => merged.set(entry.id, entry));
          liveProfiles.forEach((entry) => {
            const existing = merged.get(entry.id);
            merged.set(entry.id, existing ? { ...existing, ...entry } : entry);
          });
          return Array.from(merged.values());
        });

        setSelectedBusinessId((current) => {
          if (current && liveProfiles.some((profile) => profile.id === current)) {
            return current;
          }
          if (requestedBusinessId && liveProfiles.some((profile) => profile.id === requestedBusinessId)) {
            return requestedBusinessId;
          }
          return liveProfiles[0]?.id ?? current ?? null;
        });

        // Only flip into draft mode when we are confident the user truly has
        // no businesses — never overwrite while another fetch is in-flight.
        if (liveProfiles.length > 0) {
          setIsDraftingNewBusiness(false);
        }

        setIsLoading(false);
      },
      () => {
        // Non-fatal: rely on the imperative loadOwnedBusinesses() fallback.
      }
    );

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [firestore, user, requestedBusinessId]);

  useEffect(() => {
    if (!user || !firestore || !selectedBusinessId) return;

    const businessRef = doc(firestore, 'businesses', selectedBusinessId);
    const unsubscribe = onSnapshot(
      businessRef,
      (snapshot) => {
        if (!snapshot.exists()) return;

        const liveProfile = { id: snapshot.id, ...serializeSnapshotData(snapshot.data()!) } as BusinessProfile;
        setProfiles((previous) => {
          const exists = previous.some((entry) => entry.id === liveProfile.id);
          if (!exists) {
            return [...previous, liveProfile];
          }
          return previous.map((entry) => (entry.id === liveProfile.id ? { ...entry, ...liveProfile } : entry));
        });
      },
      () => {
        // Non-fatal: manual refresh remains available.
      }
    );

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [firestore, selectedBusinessId, user]);

  const onSubmit = async (data: BusinessProfileFormValues) => {
    if (!user || !storage) return;

    setIsSubmitting(true);
    try {
      const savedProfile = await saveBusinessProfile(
        user.uid,
        isDraftingNewBusiness ? null : selectedBusinessId,
        storage,
        existingPhotos,
        data
      );

      setSelectedBusinessId(savedProfile.id);
      setIsDraftingNewBusiness(false);
      toast({
        title: 'Profile Updated',
        description: 'Your business profile has been saved.',
      });
      await loadOwnedBusinesses();
    } catch (error) {
      toast({
        title: 'Unable to save profile',
        description: error instanceof Error ? error.message : 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTopOff = async () => {
    if (!user || !selectedBusinessId) return;

    const credits = Number(topOffAmount);
    if (!Number.isFinite(credits) || credits <= 0) {
      toast({
        title: 'Invalid amount',
        description: 'Enter a valid number of credits to transfer.',
        variant: 'destructive',
      });
      return;
    }

    try {
      const result = await topOffBusinessFromUserBalance(user.uid, selectedBusinessId, credits);
      toast({
        title: 'Credits transferred',
        description: `${result.transferredCredits} credits moved to this business. Remaining personal balance: ${result.remainingWalletBalance + result.remainingLegacyAdCredits}.`,
      });
      await loadOwnedBusinesses();
    } catch (error) {
      toast({
        title: 'Top-off failed',
        description: error instanceof Error ? error.message : 'An unexpected error occurred.',
        variant: 'destructive',
      });
    }
  };

  const handleAddUpc = async () => {
    if (!user || !selectedBusinessId) return;

    const parsedPrice = Number(upcPrice);
    const parsedQuantity = Number(upcQuantity);

    if (!upc.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast({
        title: 'Invalid UPC item',
        description: 'UPC and a valid non-negative price are required.',
        variant: 'destructive',
      });
      return;
    }

    setIsInventorySaving(true);
    try {
      await upsertInventoryItemByUpc(user.uid, selectedBusinessId, {
        upc,
        price: parsedPrice,
        quantity: Number.isFinite(parsedQuantity) ? parsedQuantity : 0,
      });
      toast({
        title: 'Inventory updated',
        description: 'UPC item has been saved and priced.',
      });
      setUpc('');
      await loadInventory();
    } catch (error) {
      toast({
        title: 'UPC import failed',
        description: error instanceof Error ? error.message : 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsInventorySaving(false);
    }
  };

  const handleCsvImport = async () => {
    if (!user || !selectedBusinessId) return;

    const rows = parseInventoryCsv(inventoryCsv);
    if (rows.length === 0) {
      toast({
        title: 'No valid rows found',
        description: 'CSV must include at least one valid row with UPC and price.',
        variant: 'destructive',
      });
      return;
    }

    setIsInventorySaving(true);
    try {
      const result = await importInventoryCsv(user.uid, selectedBusinessId, rows);
      toast({
        title: 'CSV import complete',
        description: `Imported ${result.imported} rows. Failed: ${result.failed}.`,
      });
      await loadInventory();
    } catch (error) {
      toast({
        title: 'CSV import failed',
        description: error instanceof Error ? error.message : 'An unexpected error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsInventorySaving(false);
    }
  };

  const onBusinessSelect = (value: string) => {
    if (value === '__new__') {
      setIsDraftingNewBusiness(true);
      setSelectedBusinessId(null);
      return;
    }

    setSelectedBusinessId(value);
    setIsDraftingNewBusiness(false);
  };

  if (!user) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Icons.spinner className="h-10 w-10 animate-spin" />
      </div>
    );
  }

  return (
    <div className="content-shell flex flex-col gap-6 pt-4 pb-24 md:pb-8">
      <header className="text-center mb-8">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary flex items-center justify-center gap-3">
          <Building className="h-8 w-8" />
          Business Dashboard
        </h1>
        <p className="mt-3 text-md md:text-lg text-muted-foreground">
          Manage multiple businesses, top up credits, and keep inventory synced with UPC inputs.
        </p>
      </header>

      <Card className="mb-6 md-surface border-border/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Select Business Workspace</CardTitle>
          <CardDescription>Switch between businesses or create a new one from this dashboard.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <Label htmlFor="business-selector">Business</Label>
            <Select
              value={isDraftingNewBusiness ? '__new__' : selectedBusinessId || '__new__'}
              onValueChange={onBusinessSelect}
            >
              <SelectTrigger id="business-selector" className="mt-1">
                <SelectValue placeholder="Choose a business" />
              </SelectTrigger>
              <SelectContent>
                {profiles.map((profile) => (
                  <SelectItem key={profile.id} value={profile.id}>
                    {profile.name}
                  </SelectItem>
                ))}
                <SelectItem value="__new__">Create New Business</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            className="sm:w-auto"
            onClick={() => onBusinessSelect('__new__')}
          >
            <PlusCircle className="h-4 w-4 mr-2" />
            New Business
          </Button>
        </CardContent>
      </Card>

      <Card className="mb-8 md-surface border-primary/20 shadow-xl overflow-hidden relative">
        <div className="absolute top-0 right-0 p-8 opacity-10">
          <CreditCard className="h-24 w-24 -rotate-12" />
        </div>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold uppercase tracking-wider text-primary/70">
            Business Credit Balance
          </CardTitle>
        </CardHeader>
        <CardContent className="relative z-10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 text-center sm:text-left">
            <div>
              <p className="text-5xl font-black tracking-tight text-primary break-all">
                {selectedProfile?.adCredits?.toLocaleString() || 0}
              </p>
              <p className="text-xs font-medium text-muted-foreground mt-1 uppercase tracking-widest break-words">
                Available Credits
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-2">
              <Button asChild size="sm" className="w-full sm:w-auto font-bold shadow-lg shadow-primary/20">
                <Link href={withBusinessId('/for-businesses')}>Buy with Card</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="w-full sm:w-auto font-bold">
                <Link href={withBusinessId('/business/analytics')}>Analytics</Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end border-t border-primary/15 pt-4">
            <div className="space-y-1">
              <Label htmlFor="top-off-amount">Top off from my personal balance</Label>
              <Input
                id="top-off-amount"
                type="number"
                min="1"
                value={topOffAmount}
                onChange={(event) => setTopOffAmount(event.target.value)}
                placeholder="Credits to transfer"
              />
              <p className="text-xs text-muted-foreground">Personal available balance: {userBalance.toLocaleString()} credits.</p>
            </div>
            <Button type="button" onClick={handleTopOff} disabled={!selectedBusinessId}>
              Transfer Credits
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {selectedBusinessId ? (
          <DemandWidget businessId={selectedBusinessId} />
        ) : (
          <Card className="border-dashed border-border/60">
            <CardContent className="p-6 text-sm text-muted-foreground">
              Create or select a business to view demand signals.
            </CardContent>
          </Card>
        )}

        <div className="space-y-4">
          <Link href={withBusinessId('/business/dashboard/pulse-deals')} className="block">
            <Card className="hover:bg-primary/5 md-surface transition-colors border-border/50 group border-primary/40 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                 <Package2 className="h-16 w-16" />
              </div>
              <CardContent className="p-5 flex items-center justify-between relative z-10">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-primary/20 rounded-xl text-primary group-hover:scale-110 transition-transform">
                    <Package2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-primary">Pulse Flash Deals</h3>
                    <p className="text-sm text-muted-foreground">Trigger free deals based on community vibe. Pay only on redemption.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href={withBusinessId('/business/reservations')} className="block">
            <Card className="hover:bg-primary/5 md-surface transition-colors border-border/50 group">
              <CardContent className="p-5 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-primary/10 rounded-xl text-primary group-hover:scale-110 transition-transform">
                    <CalendarRange className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg">Reservations</h3>
                    <p className="text-sm text-muted-foreground">Manage bookings and table status.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href={withBusinessId('/business/regulars')} className="block">
            <Card className="hover:bg-primary/5 md-surface transition-colors border-border/50 group">
              <CardContent className="p-5 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-secondary rounded-xl text-secondary-foreground group-hover:scale-110 transition-transform">
                    <UsersIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg">Regulars and VIPs</h3>
                    <p className="text-sm text-muted-foreground">Track your most loyal customers.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
      </div>

      <Card className="mb-8 md-surface border-border/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package2 className="h-5 w-5" />
            Inventory (UPC + CSV)
          </CardTitle>
          <CardDescription>
            Scan/paste UPC codes for quick product lookups, then upload larger lists in CSV.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2 space-y-1">
              <Label htmlFor="upc">UPC</Label>
              <Input id="upc" value={upc} onChange={(event) => setUpc(event.target.value)} placeholder="Scan or type UPC" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="upc-price">Price</Label>
              <Input id="upc-price" type="number" min="0" step="0.01" value={upcPrice} onChange={(event) => setUpcPrice(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="upc-qty">Qty</Label>
              <Input id="upc-qty" type="number" min="0" value={upcQuantity} onChange={(event) => setUpcQuantity(event.target.value)} />
            </div>
          </div>

          <Button type="button" onClick={handleAddUpc} disabled={!selectedBusinessId || isInventorySaving}>
            <ScanLine className="h-4 w-4 mr-2" />
            Add/Update UPC Item
          </Button>

          <div className="space-y-2">
            <Label htmlFor="inventory-csv">CSV Upload</Label>
            <Textarea
              id="inventory-csv"
              rows={5}
              value={inventoryCsv}
              onChange={(event) => setInventoryCsv(event.target.value)}
              placeholder="upc,name,price,quantity,brand,description"
            />
            <Button type="button" variant="outline" onClick={handleCsvImport} disabled={!selectedBusinessId || isInventorySaving}>
              <Upload className="h-4 w-4 mr-2" />
              Import CSV Rows
            </Button>
          </div>

          {isInventoryLoading ? (
            <div className="py-6 flex justify-center">
              <Icons.spinner className="h-6 w-6 animate-spin" />
            </div>
          ) : inventory.length === 0 ? (
            <p className="text-sm text-muted-foreground">No inventory yet. Add a UPC item or import CSV rows.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/50">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b bg-muted text-left">
                    <th className="px-3 py-2 font-semibold">UPC</th>
                    <th className="px-3 py-2 font-semibold">Name</th>
                    <th className="px-3 py-2 font-semibold">Price</th>
                    <th className="px-3 py-2 font-semibold">Qty</th>
                    <th className="px-3 py-2 font-semibold">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.map((item) => (
                    <tr key={item.id} className="border-b last:border-b-0">
                      <td className="px-3 py-2 font-mono text-xs">{item.upc}</td>
                      <td className="px-3 py-2">{item.name}</td>
                      <td className="px-3 py-2">${Number(item.price || 0).toFixed(2)}</td>
                      <td className="px-3 py-2">{item.quantity || 0}</td>
                      <td className="px-3 py-2 uppercase text-xs tracking-wide text-muted-foreground">{item.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <BusinessProfileForm
        profile={isDraftingNewBusiness ? null : selectedProfile}
        isSubmitting={isSubmitting}
        onSubmit={onSubmit}
        existingPhotos={isDraftingNewBusiness ? [] : existingPhotos}
      />

      <Alert className="mt-8">
        <Info className="h-4 w-4" />
        <AlertTitle>Ready to optimize growth?</AlertTitle>
        <AlertDescription>
          Open{' '}
          <Link href={withBusinessId('/business/analytics')} className="font-semibold text-primary hover:underline">
            Business Analytics
          </Link>{' '}
          to configure incentives and use the local-first AI advisor.
        </AlertDescription>
      </Alert>
    </div>
  );
}

const DashboardContent = dynamic(
  () => Promise.resolve({ default: BusinessDashboardPageContent }),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen items-center justify-center">
        <Icons.spinner className="h-10 w-10 animate-spin" />
      </div>
    ),
  }
);

export default function BusinessDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center">
          <Icons.spinner className="h-10 w-10 animate-spin" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

