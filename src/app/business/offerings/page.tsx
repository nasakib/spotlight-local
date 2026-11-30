'use client';

import { Suspense, useState, useEffect, useRef, useMemo } from 'react';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Store, Package, Image as ImageIcon, X, Loader2 } from 'lucide-react';
import { ListingCard } from '@/components/listing-card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';

import { submitVote, getOfferingsBySeller, createOfferingForBusiness } from './actions';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { Icons } from '@/components/icons';
import { uploadFile } from '@/lib/firebase';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

type OfferingDisplay = {
  id: string;
  title: string;
  description: string;
  price?: number;
  imageUrl?: string;
  sellerName?: string;
  initialVotes: number;
  hasVotedInitially: boolean;
};

function OfferingsPageContent() {
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor || null;
  const availableActors = actorContext?.availableActors;
  const { user } = useUser();
  const { storage } = useFirebase();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const businessActors = useMemo(
    () => (availableActors ?? []).filter((actor) => actor.type === 'BUSINESS'),
    [availableActors]
  );

  const selectedBusinessActor = useMemo(() => {
    const requestedBusinessId = searchParams.get('businessId');
    if (requestedBusinessId) {
      return businessActors.find((actor) => actor.id === requestedBusinessId) || null;
    }
    if (activeActor?.type === 'BUSINESS') {
      return activeActor;
    }
    return businessActors[0] || null;
  }, [activeActor, businessActors, searchParams]);

  const selectedBusinessId = selectedBusinessActor?.id;
  
  const [offerings, setOfferings] = useState<OfferingDisplay[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');

  // Image upload state
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function loadOfferings() {
      if (!user) return;
      if (!selectedBusinessId) {
        setOfferings([]);
        setIsLoading(false);
        return;
      }
      try {
        const fetchedOfferings = await getOfferingsBySeller(selectedBusinessId);
        setOfferings(fetchedOfferings.map(o => ({
          id: o.id,
          title: o.title,
          description: o.description || '',
          price: o.price,
          imageUrl: o.imageUrl,
          sellerName: selectedBusinessActor?.name,
          initialVotes: 0,
          hasVotedInitially: false,
        })));
      } catch (err: unknown) {
        if (err instanceof Error) {
            toast({ title: 'Error', description: err.message, variant: 'destructive' });
        } else {
             toast({ title: 'Error', description: 'An unexpected error occurred.', variant: 'destructive' });
        }
      } finally {
        setIsLoading(false);
      }
    }
    loadOfferings();
  }, [selectedBusinessActor?.name, selectedBusinessId, toast, user]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid File', description: 'Please select an image file.', variant: 'destructive' });
      return;
    }

    setMediaFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setMediaPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const clearMedia = () => {
    setMediaFile(null);
    setMediaPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCreate = async () => {
    if (!user) return;
    if (!selectedBusinessId) {
      toast({ title: 'No Business Selected', description: 'Select a business before creating offerings.', variant: 'destructive' });
      return;
    }
    if (!title) {
        toast({ title: 'Required', description: 'Title is required', variant: 'destructive' });
        return;
    }
    setIsCreating(true);
    try {
      let imageUrl: string | undefined;
      
      if (mediaFile && storage) {
        setIsUploading(true);
        try {
          imageUrl = await uploadFile(storage, mediaFile, `businesses/${selectedBusinessId}/offerings`);
        } catch (uploadErr) {
          console.error('Upload failed:', uploadErr);
          toast({ title: 'Upload Failed', description: 'Could not upload image. Listing will be created without it.', variant: 'destructive' });
        } finally {
          setIsUploading(false);
        }
      }

      const parsedPrice = parseFloat(price);
      const newOfferingId = await createOfferingForBusiness(user.uid, selectedBusinessId, {
          title,
          description,
          price: isNaN(parsedPrice) ? 0 : parsedPrice,
          imageUrl
      });
      
      setOfferings(prev => [...prev, {
          id: newOfferingId,
          title,
          description,
          price: isNaN(parsedPrice) ? 0 : parsedPrice,
          imageUrl,
            sellerName: selectedBusinessActor?.name,
          initialVotes: 0,
          hasVotedInitially: false,
      }]);
      setIsOpen(false);
      resetForm();
      toast({ title: 'Success', description: 'Offering created successfully' });
    } catch (err: unknown) {
        if (err instanceof Error) {
            toast({ title: 'Error', description: err.message, variant: 'destructive' });
        } else {
             toast({ title: 'Error', description: 'An unexpected error occurred.', variant: 'destructive' });
        }
    } finally {
      setIsCreating(false);
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setPrice('');
    clearMedia();
  };

  const handleVote = async (id: string) => {
    if (!user) return;
    await submitVote(user.uid, id);
    // State is optimistically updated in ListingCard
  };

  if (!activeActor) return null;

  if (!selectedBusinessId) {
    return (
      <div className="w-full max-w-2xl mx-auto px-4 py-10">
        <div className="rounded-2xl border border-dashed border-border/60 bg-muted p-8 text-center">
          <h2 className="text-xl font-bold mb-2">No Business Selected</h2>
          <p className="text-sm text-muted-foreground mb-4">Create or select a business from your dashboard before managing offerings.</p>
          <Button asChild>
            <Link href="/business/dashboard">Open Business Dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-8 sm:py-12">
        <header className="mb-8 flex justify-between items-center">
            <div>
                <h1 className="text-3xl font-bold tracking-tight text-primary flex items-center gap-2">
                    <Store className="h-8 w-8" />
                    Offerings & Services
                </h1>
                <p className="mt-2 text-muted-foreground">Manage the goods and services you offer to the tribe.</p>
            </div>
            <Dialog open={isOpen} onOpenChange={setIsOpen}>
                <DialogTrigger asChild>
                    <Button className="bg-primary hover:bg-primary/90">
                        <Plus className="h-4 w-4 mr-1.5" /> List New Offering
                    </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Create New Offering</DialogTitle>
                        <DialogDescription className="sr-only">Add a new product offering to your store</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label htmlFor="title">Title</Label>
                            <Input id="title" placeholder="What are you offering?" value={title} onChange={(e) => setTitle(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="description">Description</Label>
                            <Textarea id="description" placeholder="Provide details about your good or service." value={description} onChange={(e) => setDescription(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="price">Price ($)</Label>
                            <Input id="price" type="number" placeholder="0.00" value={price} onChange={(e) => setPrice(e.target.value)} />
                        </div>

                        <div className="grid gap-2">
                            <Label>Product Image</Label>
                            <div className="flex items-center gap-4">
                                {mediaPreview ? (
                                    <div className="relative h-20 w-20 rounded-lg overflow-hidden border">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={mediaPreview} alt="Preview" className="h-full w-full object-cover" />
                                        <button 
                                            onClick={clearMedia}
                                            className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 shadow-sm hover:bg-destructive/90"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="h-20 w-20 rounded-lg border-2 border-dashed flex flex-col items-center justify-center text-muted-foreground hover:bg-muted transition-colors"
                                    >
                                        <ImageIcon className="h-6 w-6 mb-1 opacity-40" />
                                        <span className="text-[10px] font-medium">Add Photo</span>
                                    </button>
                                )}
                                <input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    className="hidden" 
                                    accept="image/*" 
                                    onChange={handleFileSelect} 
                                />
                                <div className="flex-1">
                                    <p className="text-[10px] text-muted-foreground leading-tight">
                                        Upload a high-quality photo to help your offering stand out. Max 25MB.
                                    </p>
                                </div>
                            </div>
                        </div>

                        <Button onClick={handleCreate} disabled={isCreating || isUploading} className="w-full bg-primary hover:bg-primary/90 mt-2">
                            {isCreating || isUploading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                            {isUploading ? 'Uploading Image...' : 'Publish Listing'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </header>

        {isLoading ? (
            <div className="flex justify-center py-20"><Icons.spinner className="w-8 h-8 animate-spin" /></div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {offerings.map(listing => (
                    <ListingCard key={listing.id} listing={listing} onVote={handleVote} />
                ))}
                
                {offerings.length === 0 && (
                    <div className="col-span-full py-20 text-center bg-muted rounded-xl border border-dashed">
                        <Package className="h-10 w-10 mx-auto text-muted-foreground opacity-30 mb-4" />
                        <h3 className="text-lg font-semibold">No Offerings Yet</h3>
                        <p className="text-sm text-muted-foreground mb-6">Start selling your products or services to reach more customers.</p>
                        <Button variant="outline" onClick={() => setIsOpen(true)} className="border-primary/20 text-primary hover:bg-primary/5">
                            Create Your First Listing
                        </Button>
                    </div>
                )}
            </div>
        )}
    </div>
  );
}

export default function OfferingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center">
          <Icons.spinner className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <OfferingsPageContent />
    </Suspense>
  );
}

