
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Icons } from '@/components/icons';
import { uploadFile } from '@/lib/firebase';
import { addRecommendation } from '@/shared/services/firestore';
import { useRouter } from 'next/navigation';
import { LocationSharingBanner } from '@/features/location-sharing/components/location-sharing-banner';
import { useLocationSharingSettings } from '@/features/location-sharing/hooks/use-location-sharing-settings';
import { getIdentityRequirementCopy, hasPublicIdentity } from '@/features/location-sharing/model';

const FormSchema = z.object({
  review: z.string().optional(),
  notes: z.string().optional(),
  photos: z.custom<FileList>().optional(),
  videos: z.custom<FileList>().optional(),
});

interface RecommendationFormProps {
  placeId: string;
  placeName: string;
  placeAddress: string;
}

export default function RecommendationForm({ placeId, placeName, placeAddress }: RecommendationFormProps) {
  const { user } = useUser();
  const { storage, db } = useFirebase();
  const { toast } = useToast();
  const router = useRouter();
  const {
    identityLabel,
    photoURL,
    isLoading: isLocationSharingLoading,
  } = useLocationSharingSettings();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const identityGateCopy = getIdentityRequirementCopy('tribe-reviews');
  const isIdentityMissing = !isLocationSharingLoading && !hasPublicIdentity(identityLabel);

  const form = useForm<z.infer<typeof FormSchema>>({
    resolver: zodResolver(FormSchema),
    defaultValues: { review: '', notes: '' },
  });

  const onSubmit = async (data: z.infer<typeof FormSchema>) => {
    if (!user || !storage || !db) {
      toast({ title: 'Please sign in to submit a recommendation.', variant: 'destructive' });
      router.push('/signin');
      return;
    }
    if (isLocationSharingLoading) {
      return;
    }
    if (isIdentityMissing || !identityLabel) {
      toast({
        title: identityGateCopy.title,
        description: identityGateCopy.description,
        variant: 'destructive',
      });
      return;
    }
    if (!data.review && !data.notes && (!data.photos || data.photos.length === 0) && (!data.videos || data.videos.length === 0)) {
        toast({ title: 'Please add some content to your recommendation.', variant: 'destructive' });
        return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);

    try {
      const photoUrls: string[] = [];
      const videoUrls: string[] = [];
      
      const photoFiles = data.photos ? Array.from(data.photos) : [];
      const videoFiles = data.videos ? Array.from(data.videos) : [];
      const totalFiles = photoFiles.length + videoFiles.length;
      let filesUploaded = 0;


      for (const file of photoFiles) {
        const url = await uploadFile(storage, file, `recommendations/${user.uid}/photos`);
        photoUrls.push(url);
        filesUploaded++;
        setUploadProgress((filesUploaded / totalFiles) * 100);
      }

      for (const file of videoFiles) {
        const url = await uploadFile(storage, file, `recommendations/${user.uid}/videos`);
        videoUrls.push(url);
        filesUploaded++;
        setUploadProgress((filesUploaded / totalFiles) * 100);
      }
      
      const recommendationData = {
        userId: user.uid,
        userName: identityLabel,
        userPhotoURL: photoURL,
        placeId,
        placeName,
        placeAddress,
        review: data.review,
        notes: data.notes,
        photos: photoUrls,
        videos: videoUrls,
      };

      await addRecommendation(db, recommendationData);

      toast({ title: 'Success!', description: 'Your recommendation has been submitted.' });
      form.reset();
      // Optionally, close the dialog after successful submission
      // This would require passing a callback from the parent.

    } catch (error: unknown) {
      // This will now mainly catch errors from file uploads, not Firestore.
      toast({ title: 'Submission Error', description: error instanceof Error ? error.message : 'An unknown error occurred.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
      setUploadProgress(0);
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      {isIdentityMissing && (
        <LocationSharingBanner
          title={identityGateCopy.title}
          description={identityGateCopy.description}
          variant="warning"
        />
      )}
      <div className="space-y-2">
        <Label htmlFor="review">Your Review</Label>
        <Textarea id="review" placeholder="What did you like or dislike?" {...form.register('review')} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Personal Notes (optional)</Label>
        <Textarea id="notes" placeholder="Any private notes or reminders..." {...form.register('notes')} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="photos">Upload Photos</Label>
        <Input id="photos" type="file" multiple accept="image/*" {...form.register('photos')} />
      </div>
       <div className="space-y-2">
        <Label htmlFor="videos">Upload Videos</Label>
        <Input id="videos" type="file" multiple accept="video/*" {...form.register('videos')} />
      </div>
      
      {isSubmitting && (
        <div className="space-y-2">
            <Label>Uploading...</Label>
            <Progress value={uploadProgress} />
        </div>
      )}

      <Button type="submit" disabled={isSubmitting || isLocationSharingLoading || isIdentityMissing} className="w-full">
        {isSubmitting ? <Icons.spinner className="mr-2" /> : 'Submit Recommendation'}
      </Button>
    </form>
  );
}

