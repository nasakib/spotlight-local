
'use client';

import { useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Icons } from '@/components/icons';
import { Image as ImageIcon, Utensils, Ticket, Award, Plus, Trash2 } from 'lucide-react';
import type { BusinessProfile } from '@/lib/types';
import Image from 'next/image';

export const BusinessProfileFormSchema = z.object({
  name: z.string().min(1, { message: 'Business name is required.' }),
  address: z.string().min(1, { message: 'Address is required.' }),
  description: z.string().optional(),
  menu: z.string().optional(),
  promotionsList: z.array(z.object({ value: z.string().min(1, "Promotion cannot be empty") })).optional(),
  endOfDayDealsList: z.array(z.object({ value: z.string().min(1, "Deal cannot be empty") })).optional(),
  photos: z.custom<FileList>().optional(),
  isOverflowMode: z.boolean().optional(),
  overflowPartnersString: z.string().optional(),
});

export type BusinessProfileFormValues = z.infer<typeof BusinessProfileFormSchema>;

interface BusinessProfileFormProps {
  profile: BusinessProfile | null;
  isSubmitting: boolean;
  onSubmit: (data: BusinessProfileFormValues) => void;
  existingPhotos: string[];
}

/**
 * Renders the form for creating and editing a business profile.
 * This component is used by the `BusinessDashboardPage`.
 */
export function BusinessProfileForm({ profile, isSubmitting, onSubmit, existingPhotos }: BusinessProfileFormProps) {
  const parseList = (text?: string) => {
    if (!text) return [];
    return text.split('\n').filter(s => s.trim().length > 0).map(s => ({ value: s.trim() }));
  };

  const form = useForm<BusinessProfileFormValues>({
    resolver: zodResolver(BusinessProfileFormSchema),
    defaultValues: {
      name: profile?.name || '',
      address: profile?.address || '',
      description: profile?.description || '',
      menu: profile?.menu || '',
      promotionsList: parseList(profile?.promotions),
      endOfDayDealsList: parseList(profile?.endOfDayDeals),
      isOverflowMode: profile?.isOverflowMode || false,
      overflowPartnersString: profile?.overflowPartners?.join(', ') || '',
    },
  });

  const { fields: promoFields, append: appendPromo, remove: removePromo } = useFieldArray({
    control: form.control,
    name: "promotionsList",
  });

  const { fields: eodFields, append: appendEod, remove: removeEod } = useFieldArray({
    control: form.control,
    name: "endOfDayDealsList",
  });

  useEffect(() => {
    form.reset({
      name: profile?.name || '',
      address: profile?.address || '',
      description: profile?.description || '',
      menu: profile?.menu || '',
      promotionsList: parseList(profile?.promotions),
      endOfDayDealsList: parseList(profile?.endOfDayDeals),
      isOverflowMode: profile?.isOverflowMode || false,
      overflowPartnersString: profile?.overflowPartners?.join(', ') || '',
    });
  }, [form, profile]);

  return (
    <Card className="md-surface border-border/50">
      <CardHeader>
        <CardTitle>{profile ? 'Edit Your Profile' : 'Create Your Profile'}</CardTitle>
        <CardDescription>
          This information will be shown to customers on your business&apos;s page.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="name">Business Name</Label>
            <Input id="name" {...form.register('name')} placeholder="e.g., The Gilded Bean" />
            {form.formState.errors.name && <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Address</Label>
            <Input id="address" {...form.register('address')} placeholder="e.g., 123 Main St, Anytown, USA" />
            {form.formState.errors.address && <p className="text-sm text-destructive">{form.formState.errors.address.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" placeholder="A short, catchy description of your business that highlights what makes it special." {...form.register('description')} />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="menu"><Utensils className="inline-block mr-2 h-4 w-4" />Menu Highlights</Label>
            <Textarea id="menu" placeholder="List your popular items, e.g., &#10;- Iced Latte - $5&#10;- Avocado Toast - $12&#10;- House-made Croissant - $4" {...form.register('menu')} rows={5} />
            <p className="text-xs text-muted-foreground">Enter a few of your most popular menu items. Use new lines for each item and include prices if possible.</p>
          </div>

           <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label><Ticket className="inline-block mr-2 h-4 w-4" />Current Promotions</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => appendPromo({ value: '' })}>
                    <Plus className="h-4 w-4 mr-1" /> Add Promotion
                </Button>
            </div>
             <p className="text-xs text-muted-foreground mt-0">List any special deals, discounts, or events you are currently offering.</p>
             <div className="space-y-2">
                {promoFields.map((field, index) => (
                    <div key={field.id} className="flex items-start gap-2">
                        <div className="flex-1">
                            <Input placeholder="e.g., Happy Hour: 2-for-1 drinks from 4-6 PM" {...form.register(`promotionsList.${index}.value`)} />
                            {form.formState.errors.promotionsList?.[index]?.value && (
                                <p className="text-xs text-destructive mt-1">{form.formState.errors.promotionsList[index]?.value?.message}</p>
                            )}
                        </div>
                        <Button type="button" variant="ghost" size="icon" onClick={() => removePromo(index)} className="text-destructive hover:bg-destructive/10">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </div>
                ))}
                {promoFields.length === 0 && <p className="text-sm text-muted-foreground italic">No promotions active.</p>}
             </div>
          </div>

           <div className="space-y-4">
             <div className="flex items-center justify-between">
                <Label><Award className="inline-block mr-2 h-4 w-4" />End-of-Day Deals (for food waste)</Label>
                <Button type="button" variant="outline" size="sm" onClick={() => appendEod({ value: '' })}>
                    <Plus className="h-4 w-4 mr-1" /> Add Deal
                </Button>
            </div>
             <p className="text-xs text-muted-foreground mt-0">Offer special discounts on items nearing the end of their shelf life to reduce food waste.</p>
             <div className="space-y-2">
                {eodFields.map((field, index) => (
                    <div key={field.id} className="flex items-start gap-2">
                         <div className="flex-1">
                            <Input placeholder="e.g., 50% off all pastries after 8 PM." {...form.register(`endOfDayDealsList.${index}.value`)} />
                            {form.formState.errors.endOfDayDealsList?.[index]?.value && (
                                <p className="text-xs text-destructive mt-1">{form.formState.errors.endOfDayDealsList[index]?.value?.message}</p>
                            )}
                        </div>
                        <Button type="button" variant="ghost" size="icon" onClick={() => removeEod(index)} className="text-destructive hover:bg-destructive/10">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </div>
                ))}
                {eodFields.length === 0 && <p className="text-sm text-muted-foreground italic">No end-of-day deals active.</p>}
             </div>
          </div>

          <div className="space-y-4 p-4 border rounded-md bg-secondary/10">
            <h3 className="font-semibold flex items-center gap-2">Overflow Management</h3>
            <p className="text-sm text-muted-foreground">Automatically refer customers to partner businesses when you are too busy during peak times.</p>
            
            <div className="flex items-center gap-2">
              <input type="checkbox" id="isOverflowMode" className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary" {...form.register('isOverflowMode')} />
              <Label htmlFor="isOverflowMode" className="cursor-pointer">Enable Overflow Mode</Label>
            </div>

            <div className="space-y-2">
              <Label htmlFor="overflowPartnersString">Partner Business IDs</Label>
              <Input id="overflowPartnersString" placeholder="e.g., business-id-1, business-id-2" {...form.register('overflowPartnersString')} />
              <p className="text-xs text-muted-foreground">Comma-separated list of partner business IDs to recommend when Overflow Mode is active.</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="photos"><ImageIcon className="inline-block mr-2 h-4 w-4" />Upload Photos</Label>
             {existingPhotos.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-2">
                {existingPhotos.map(url => (
                  <div key={url} className="relative aspect-square">
                    <Image src={url} alt="Existing photo" fill className="rounded-md object-cover" />
                  </div>
                ))}
              </div>
            )}
            <Input id="photos" type="file" multiple accept="image/*" {...form.register('photos')} />
             <p className="text-xs text-muted-foreground">Showcase your business with high-quality photos of your space, products, or food.</p>
          </div>

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? <Icons.spinner /> : 'Save Profile'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

