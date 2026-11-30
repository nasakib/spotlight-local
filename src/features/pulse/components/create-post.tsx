
'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { useUser, useFirebase } from '@/shared/providers/firebase';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Image as ImageIcon, MapPin, X, Loader2, Search, ExternalLink, LocateFixed, Mic, AlertTriangle, Map, BarChart3, PlusCircle } from 'lucide-react';
import { createPostAction, addCommentAction } from '@/app/pulse/actions/posts';
import { searchPlacesAction } from '@/app/pulse/actions/search';
import { getMyPlansAction } from '@/app/pulse/actions/plans';
import { useToast } from '@/shared/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { uploadFile } from '@/lib/firebase';
import type { PostPoll, PublicPlan } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MentionBanner } from './mention-banner';
import { SecureVoiceRecorder } from '@/components/secure-voice-recorder';
import { SecureAudioPlayer } from '@/components/secure-audio-player';
import { cn } from '@/shared/utils';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useGuestActionGuard } from '@/shared/hooks/use-guest-action-guard';
import { LocationSharingBanner } from '@/features/location-sharing/components/location-sharing-banner';
import { useLocationSharingSettings } from '@/features/location-sharing/hooks/use-location-sharing-settings';
import {
    canUseLocationFeature,
    getIdentityRequirementCopy,
    getLocationFeatureGateCopy,
    hasPublicIdentity,
} from '@/features/location-sharing/model';

const MAX_CHARS = 280;
const MAP_LOCATION_REQUIRED_MESSAGE = 'Map pulses need either a general place tag or your precise current location so nearby users can see your pulse on the map.';
const LOCATION_PRECISION_LABEL: Record<'general' | 'precise', string> = {
    general: 'General',
    precise: 'Precise',
};

export function CreatePost({
  onPostCreated,
  replyToPostId,
  replyToCommentId,
  tribeId,
  className,
}: {
  onPostCreated?: () => void;
  replyToPostId?: string;
  replyToCommentId?: string;
  tribeId?: string;
  className?: string;
}) {  const actorContext = useOptionalActor();
  const { user } = useUser();
  const { storage } = useFirebase();
    const { isGuest, requireMember, guestDialog } = useGuestActionGuard();
        const {
                locationMode,
                identityLabel,
                isLoading: isLocationSharingLoading,
        } = useLocationSharingSettings();
    const activeActor = actorContext?.activeActor ?? (user && !user.isAnonymous ? {
    id: user.uid,
    type: 'USER' as const,
    name: user.displayName || 'User',
    image: user.photoURL || undefined,
  } : null);
  
  const [content, setContent] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [locationName, setLocationName] = useState<string | null>(null);
  const [googlePlaceId, setGooglePlaceId] = useState<string | null>(null);
  const [linkedPlanId, setLinkedPlanId] = useState<string | null>(null);
  const [showOnMap, setShowOnMap] = useState(false);
    const [isPollEnabled, setIsPollEnabled] = useState(false);
    const [pollQuestion, setPollQuestion] = useState('');
    const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{placeId?: string, name?: string, address?: string, latitude?: number, longitude?: number}[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);

  // Mention state
  const [showMentions, setShowMentions] = useState(false);
  const [mentionPosition, setMentionPosition] = useState({ top: 0, left: 0 });

  // Plans state
  const [publicPlans, setPublicPlans] = useState<PublicPlan[]>([]);

  // Image Upload State
  const [isUploading, setIsUploading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'audio' | 'none'>('none');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Geo State
  const [latitude, setLatitude] = useState<number | undefined>();
  const [longitude, setLongitude] = useState<number | undefined>();
  const [city, setCity] = useState<string | undefined>();
  const [state, setState] = useState<string | undefined>();
  const [locationPrecision, setLocationPrecision] = useState<'general' | 'precise' | undefined>();
  const [isLocating, setIsLocating] = useState(false);

  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchQuery.length >= 2) {
        setIsSearching(true);
        const result = await searchPlacesAction(searchQuery);
        if (result.results) {
          setSearchResults(result.results);
        }
        setIsSearching(false);
      } else {
        setSearchResults([]);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
      if (!activeActor?.id) return;
      const actorId = activeActor.id;
      const loadPlans = async () => {
          const res = await getMyPlansAction(actorId);
          if (res.plans) setPublicPlans(res.plans as PublicPlan[]);
      };
      loadPlans();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeActor?.id]);

    const normalizedPollOptions = pollOptions.map((option) => option.trim()).filter(Boolean);
    const isPollInvalid = !replyToPostId && isPollEnabled && (!pollQuestion.trim() || normalizedPollOptions.length < 2);
    const isMapPostingBlockedByPrivacy = !replyToPostId && !canUseLocationFeature(locationMode);
    const isMapPostingBlockedByIdentity = !replyToPostId
            && activeActor?.type === 'USER'
            && !isLocationSharingLoading
            && !hasPublicIdentity(identityLabel);
    const isMapPostingDisabled = isMapPostingBlockedByPrivacy || isMapPostingBlockedByIdentity;
    const mapPostingGateCopy = isMapPostingBlockedByPrivacy
            ? getLocationFeatureGateCopy('map-posts')
            : isMapPostingBlockedByIdentity
                    ? getIdentityRequirementCopy('map-posts')
                    : null;

    useEffect(() => {
        if (isMapPostingDisabled && showOnMap) {
            setShowOnMap(false);
        }
    }, [isMapPostingDisabled, showOnMap]);

    if (!activeActor || isGuest) {
        return (
            <>
                <div className={cn('border border-border/40 bg-background rounded-3xl overflow-hidden', className)}>
                    <div className="px-4 py-4 flex gap-3">
                        <Avatar className="h-11 w-11 shrink-0 ring-2 ring-background shadow-sm">
                            <AvatarFallback className="bg-primary/5 text-primary">sL</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 space-y-3">
                            <Textarea
                                placeholder={replyToPostId ? 'Guests can read replies, but replying requires an account.' : 'Guests can browse the pulse, but sending a pulse requires an account.'}
                                className="resize-none min-h-[100px] border-none focus-visible:ring-0 px-2 py-1 text-[17px] leading-normal bg-transparent placeholder:text-muted-foreground/50"
                                disabled
                            />
                            <div className="rounded-2xl border border-border/20 bg-muted/50 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                                Browse in guest mode now, then convert your session when you want to post, reply, upload media, or link plans.
                            </div>
                            <Button
                                type="button"
                                className="rounded-2xl font-bold"
                                onClick={() => requireMember({
                                    title: replyToPostId ? 'Create an account to reply' : 'Create an account to send a pulse',
                                    description: replyToPostId
                                        ? 'Guests can follow conversations, but replying and media uploads are saved to member accounts.'
                                        : 'Guests can explore the live pulse, but posting, media uploads, and map visibility are member features.',
                                })}
                            >
                                <PlusCircle className="h-4 w-4 mr-2" />
                                {replyToPostId ? 'Create Account to Reply' : 'Create Account to Send Pulse'}
                            </Button>
                        </div>
                    </div>
                </div>
                {guestDialog}
            </>
        );
    }

  const handlePost = async () => {
    if (!content.trim() || content.length > MAX_CHARS) return;
        if (!replyToPostId && showOnMap && isMapPostingDisabled && mapPostingGateCopy) {
            toast({
                title: mapPostingGateCopy.title,
                description: mapPostingGateCopy.description,
                variant: 'destructive',
            });
            return;
        }
        if (!replyToPostId && showOnMap && (latitude == null || longitude == null)) {
            toast({
                title: 'Attach a location before posting to the map.',
                description: MAP_LOCATION_REQUIRED_MESSAGE,
                variant: 'destructive',
            });
            return;
        }
        if (isPollInvalid) {
            toast({ title: 'Finish the poll first', description: 'Polls need a question and at least two options.', variant: 'destructive' });
            return;
        }

        const pollPayload: PostPoll | undefined = !replyToPostId && isPollEnabled
            ? {
                    question: pollQuestion.trim(),
                    options: normalizedPollOptions,
                    votes: Object.fromEntries(normalizedPollOptions.map((_, index) => [String(index), 0])),
                }
            : undefined;
    
    setIsPosting(true);
    try {
        const idToken = await user?.getIdToken();
        if (!idToken) throw new Error('Not authenticated');

        if (replyToPostId) {
            const result = await addCommentAction(
                idToken,
                replyToPostId,
                content,
                activeActor.id,
                activeActor.type as 'USER' | 'BUSINESS',
                linkedPlanId || undefined,
                replyToCommentId || undefined,
                mediaUrls.length > 0 ? mediaUrls : undefined,
                mediaType,
                latitude,
                longitude,
                city,
                state,
                googlePlaceId || undefined,
                locationName || undefined
            );
            if (result.error) throw new Error(result.error);
        } else {
            const result = await createPostAction(
                idToken,
                content,
                activeActor.id,
                activeActor.type as 'USER' | 'BUSINESS',
                tribeId,
                googlePlaceId || undefined,                locationName || undefined,
                linkedPlanId || undefined,
                mediaUrls.length > 0 ? mediaUrls : undefined,
                mediaType,
                latitude,
                longitude,
                city,
                state,
                showOnMap,
                pollPayload,
                locationPrecision
            );
            if (result.error) throw new Error(result.error);
        }

        toast({ title: 'Success', description: replyToPostId ? 'Reply pulse sent.' : 'Pulse sent.' });
        setContent('');
        setLocationName(null);
        setGooglePlaceId(null);
        setLinkedPlanId(null);
        setMediaUrls([]);
        setMediaType('none');
        setLatitude(undefined);
        setLongitude(undefined);
        setCity(undefined);
        setState(undefined);
        setLocationPrecision(undefined);
        setShowOnMap(false);
        setIsPollEnabled(false);
        setPollQuestion('');
        setPollOptions(['', '']);
        
        // Notify parent to refresh pulse
        onPostCreated?.();
        // Force server components to re-fetch and update seamlessly
        router.refresh();
    } catch (error: unknown) {
        toast({ 
            title: 'Error', 
            description: error instanceof Error ? error.message : 'Failed to send pulse',
            variant: 'destructive'
        });
    } finally {
        setIsPosting(false);
    }
  };

  const handleSelectPlace = (place: {placeId?: string, name?: string, address?: string, latitude?: number, longitude?: number}) => {
      if (place.name && place.placeId) {
        setLocationName(place.name);
        setGooglePlaceId(place.placeId);
        setLatitude(place.latitude);
        setLongitude(place.longitude);
        setLocationPrecision('general');
        setIsPopoverOpen(false);
        setSearchQuery('');
        
        // Parse city and state from formatted address if available to avoid stale IP lookup defaults
        if (place.address) {
          const parts = place.address.split(',').map(p => p.trim());
          if (parts.length >= 3) {
            // e.g. "Hoschton, GA 30548, USA" -> parts: ["Hoschton", "GA 30548", "USA"]
            setCity(parts[0]);
            const stateZip = parts[1].split(' ');
            if (stateZip.length > 0) {
              setState(stateZip[0]);
            }
          } else if (parts.length === 2) {
            // e.g. "Hoschton, Georgia" -> parts: ["Hoschton", "Georgia"]
            setCity(parts[0]);
            setState(parts[1]);
          }
        } else {
          setCity(undefined);
          setState(undefined);
        }
      }
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      
      if (!storage) {
          toast({ 
              title: 'Upload Unavailable', 
              description: 'Firebase Storage is not initialized. Please check your configuration.',
              variant: 'destructive'
          });
          return;
      }
      if (!user || user.isAnonymous) {
          if (!requireMember({
              title: 'Create an account to upload media',
              description: 'Guests can browse the pulse, but image, audio, and video uploads require a full account.',
          })) {
              return;
          }
          return;
      }

      // Validate file size (25MB limit)
      const maxSize = 25 * 1024 * 1024;
      if (file.size > maxSize) {
          toast({ title: 'File Too Large', description: 'Please select a file under 25MB.', variant: 'destructive' });
          if (fileInputRef.current) fileInputRef.current.value = '';
          return;
      }

      setIsUploading(true);
      try {
          // Use a clean path — uploadFile generates a UUID filename internally,
          // so we only need the directory. Raw file.name from mobile devices
          // (e.g. "IMG 1234.HEIC") contain spaces/special chars that break Storage refs.
          const url = await uploadFile(storage, file, `post_images/${user.uid}`);
          setMediaUrls([url]);
          if (file.type.startsWith('video/')) {
              setMediaType('video');
          } else if (file.type.startsWith('audio/')) {
              setMediaType('audio');
          } else {
              setMediaType('image');
          }
          toast({ title: 'Media Attached', description: 'Your media is ready to be sent.' });
      } catch (error: unknown) {
          const errMsg = error instanceof Error ? error.message : 'Failed to upload media';
          console.error('[CreatePost] Upload failed:', errMsg);
          toast({ 
              title: 'Upload Failed', 
              description: errMsg,
              variant: 'destructive'
          });
      } finally {
          setIsUploading(false);
          if (fileInputRef.current) fileInputRef.current.value = '';
      }
  };

  const handleGetGeneralLocation = async () => {
      setIsLocating(true);
      try {
          const response = await fetch('/api/ip-location', { cache: 'no-store' });
          if (!response.ok) {
              throw new Error('Could not determine your general location.');
          }
          const data = (await response.json()) as { location?: string; coords?: { lat: number; lon: number } };
          const label = typeof data.location === 'string' ? data.location.trim() : '';
          if (!label) {
              throw new Error('No general location was returned.');
          }
          const city = label.split(',')[0]?.trim() || label;
          setLocationName(city);
          setCity(city);
          setLocationPrecision('general');
          if (data.coords?.lat && data.coords?.lon) {
              setLatitude(data.coords.lat);
              setLongitude(data.coords.lon);
          }
      } catch (err) {
          console.warn('[CreatePost] general location error:', err);
          // Graceful fallback to default City Centroid (New York City) so map publishing doesn't fail
          setLocationName('New York City');
          setCity('New York City');
          setLocationPrecision('general');
          setLatitude(40.7128);
          setLongitude(-74.0060);
          
          toast({
              title: 'General location loaded',
              description: 'Using default general location coordinates for map tags.',
          });
      } finally {
          setIsLocating(false);
      }
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setContent(value);

    // Detect @ symbol
    const cursorPosition = e.target.selectionStart;
    const lastChar = value[cursorPosition - 1];
    
    if (lastChar === '@') {
      setShowMentions(true);
      // We could use a library to get exact coordinates, 
      // but for a "banner window" a fixed position relative to the textarea works well.
      setMentionPosition({ top: 40, left: 0 });
    } else if (showMentions && (lastChar === ' ' || !lastChar)) {
      setShowMentions(false);
    }
  };

  const handleMentionSelect = (value: string) => {
    const cursorPosition = content.lastIndexOf('@');
    // Replace the @ with @value
    const before = content.substring(0, cursorPosition);
    setContent(before + '@' + value + ' ');
    setShowMentions(false);
  };

  const charsLeft = MAX_CHARS - content.length;
  const isOverLimit = charsLeft < 0;
  const locationPrecisionLabel = locationPrecision ? LOCATION_PRECISION_LABEL[locationPrecision] : undefined;

  return (
        <>
            <div className={cn("border border-border/40 bg-background rounded-3xl overflow-hidden", className)}>
            <div className="px-4 pt-4 flex gap-3 pb-2">
        <Avatar className="h-11 w-11 shrink-0 ring-2 ring-background shadow-sm">
          <AvatarImage src={activeActor.image} alt={activeActor.name} />
          <AvatarFallback className="bg-primary/5 text-primary">{activeActor.name.charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="flex-1 space-y-3 relative">
            <Textarea 
              placeholder={replyToPostId ? `Add a reply, ${activeActor.name}...` : `Share what's happening locally...`} 
              className="resize-none min-h-[100px] border-none focus-visible:ring-0 px-2 py-1 text-[17px] leading-normal bg-transparent placeholder:text-muted-foreground/50"
              value={content}
              onChange={handleContentChange}
              disabled={isPosting}
            />

            {showMentions && (
              <div className="absolute z-50 animate-in fade-in zoom-in duration-200 shadow-2xl" style={{ top: mentionPosition.top, left: mentionPosition.left }}>
                <MentionBanner 
                  onSelect={handleMentionSelect} 
                  onClose={() => setShowMentions(false)} 
                />
              </div>
            )}
            
            <div className="flex flex-wrap gap-2 items-center">
                {locationName && (
                    <div className="inline-flex items-center gap-1.5 bg-primary/10 text-primary text-[11px] font-bold px-2.5 py-1 rounded-full border border-primary/10 animate-in fade-in zoom-in duration-300">
                        <MapPin className="h-3 w-3" />
                        {locationName}
                        <span
                            className="rounded-full bg-background/60 px-1.5 py-0.5 uppercase tracking-wider"
                            aria-label={`Location precision: ${locationPrecisionLabel}`}
                        >
                            {locationPrecisionLabel}
                        </span>
                        <button
                            onClick={() => {
                                setLocationName(null);
                                setGooglePlaceId(null);
                                setLatitude(undefined);
                                setLongitude(undefined);
                                setCity(undefined);
                                setState(undefined);
                                setLocationPrecision(undefined);
                                setShowOnMap(false);
                            }}
                            className="ml-1 hover:text-primary/70 transition-colors"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    </div>
                )}
                {linkedPlanId && linkedPlanId !== 'none' && (
                    <div className="inline-flex items-center gap-1.5 bg-secondary text-secondary-foreground text-[11px] font-bold px-2.5 py-1 rounded-full border border-border animate-in fade-in zoom-in duration-300">
                        <ExternalLink className="h-3 w-3" />
                        {publicPlans.find(p => p.id === linkedPlanId)?.publicTitle || 'Plan Linked'}
                        <button onClick={() => setLinkedPlanId(null)} className="ml-1 hover:text-foreground/70 transition-colors">
                            <X className="h-3 w-3" />
                        </button>
                    </div>
                )}
            </div>

            {/* Warning when linking a saved (private) plan */}
            {linkedPlanId && linkedPlanId !== 'none' && (publicPlans.find(p => p.id === linkedPlanId) as Record<string, unknown>)?._source === 'saved' && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 animate-in fade-in slide-in-from-top-2 duration-300">
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium leading-relaxed">
                        This is a <strong>personal saved plan</strong>. Linking it to a pulse will make its title visible to anyone who sees this pulse.
                    </p>
                </div>
            )}

            {/* Show on Map toggle — always visible for new posts (not replies).
                Precise vs General precision is a sub-option that becomes
                available the moment the toggle is enabled, so users can
                explicitly pick "General" without hunting for a separate
                control. */}
            {!replyToPostId && (
                <div className="mt-3 space-y-2 animate-in fade-in duration-300">
                    <div className={cn(
                        'flex items-center gap-3 rounded-2xl border border-border/40 bg-muted/50 px-4 py-3 transition-opacity',
                        isMapPostingDisabled && 'opacity-60'
                    )}>
                        <Map className="h-5 w-5 text-primary shrink-0" />
                        <div className="flex-1 min-w-0">
                            <Label htmlFor="showOnMap" className="text-sm font-bold cursor-pointer block">Show on Map</Label>
                            <p className="text-[11px] text-muted-foreground leading-snug">Pin this pulse to the local map for nearby users</p>
                        </div>
                        <Switch
                            id="showOnMap"
                            checked={showOnMap}
                            onCheckedChange={(checked) => {
                                if (isMapPostingDisabled) {
                                    return;
                                }
                                setShowOnMap(checked);
                                if (checked) {
                                    if (!locationName && latitude === undefined) {
                                        setLocationPrecision('general');
                                        handleGetGeneralLocation();
                                    }
                                }
                            }}
                            disabled={isMapPostingDisabled}
                        />
                    </div>
                    {/* Location Selection — only meaningful while Show on Map is on. */}
                    {showOnMap && !mapPostingGateCopy && (
                        <div className="flex items-center gap-2 rounded-2xl border border-border/40 bg-background/60 p-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setLocationPrecision('general');
                                    setIsPopoverOpen(true);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors bg-primary text-primary-foreground shadow-sm"
                            >
                                <MapPin className="h-3.5 w-3.5" />
                                {locationName && locationPrecision === 'general' ? locationName : 'Add Location'}
                            </button>
                        </div>
                    )}
                    {mapPostingGateCopy ? (
                        <LocationSharingBanner
                            title={mapPostingGateCopy.title}
                            description={mapPostingGateCopy.description}
                            variant="warning"
                        />
                    ) : showOnMap && locationPrecision === 'general' ? (
                        <div className="flex items-start gap-2.5 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 animate-in fade-in slide-in-from-top-2 duration-300">
                            <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                            <p className="text-[11px] text-primary font-medium leading-relaxed">
                                This drops a pulsing general-area pin.
                            </p>
                        </div>
                    ) : null}
                </div>
            )}

            {!replyToPostId && (
                <div className="mt-3 space-y-2 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 rounded-2xl border border-border/40 bg-muted/50 px-4 py-3">
                        <BarChart3 className="h-5 w-5 text-primary shrink-0" />
                        <div className="flex-1 min-w-0">
                            <Label htmlFor="attachPoll" className="text-sm font-bold cursor-pointer block">Tribe Poll</Label>
                            <p className="text-[11px] text-muted-foreground leading-snug">Add a quick 2-4 option poll to this pulse</p>
                        </div>
                        <Switch
                            id="attachPoll"
                            checked={isPollEnabled}
                            onCheckedChange={(checked) => {
                                setIsPollEnabled(checked);
                                if (!checked) {
                                    setPollQuestion('');
                                    setPollOptions(['', '']);
                                }
                            }}
                        />
                    </div>
                    {isPollEnabled && (
                        <div className="space-y-3 rounded-2xl border border-border/20 bg-card/70 px-4 py-4 animate-in fade-in slide-in-from-top-2 duration-300">
                            <div className="inline-flex items-center rounded-full border border-border/20 bg-primary/5 px-2.5 py-1 text-[10px] uppercase tracking-widest text-primary">
                                Tribe Poll
                            </div>
                            <Input
                                value={pollQuestion}
                                onChange={(event) => setPollQuestion(event.target.value)}
                                placeholder="Ask a quick local question"
                                className="h-11 rounded-2xl border-border/30 bg-background"
                            />
                            <div className="space-y-2">
                                {pollOptions.map((option, index) => (
                                    <div key={`${index}-${option.length}`} className="flex items-center gap-2">
                                        <Input
                                            value={option}
                                            onChange={(event) => {
                                                setPollOptions((currentOptions) => currentOptions.map((currentOption, currentIndex) => (
                                                    currentIndex === index ? event.target.value : currentOption
                                                )));
                                            }}
                                            placeholder={`Option ${index + 1}`}
                                            className="h-10 rounded-2xl border-border/30 bg-background"
                                        />
                                        {pollOptions.length > 2 && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-10 w-10 rounded-full text-muted-foreground hover:text-destructive"
                                                onClick={() => setPollOptions((currentOptions) => currentOptions.filter((_, currentIndex) => currentIndex !== index))}
                                            >
                                                <X className="h-4 w-4" />
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-[11px] text-muted-foreground">Add 2-4 options. Empty fields are ignored.</p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="rounded-full"
                                    onClick={() => setPollOptions((currentOptions) => currentOptions.length >= 4 ? currentOptions : [...currentOptions, ''])}
                                    disabled={pollOptions.length >= 4}
                                >
                                    <PlusCircle className="mr-2 h-4 w-4" />
                                    Add option
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}
            
            {mediaUrls.length > 0 && (
                <div className="mt-2">
                    {mediaType === 'audio' ? (
                        <div className="relative w-full max-w-[240px]">
                            <SecureAudioPlayer url={mediaUrls[0]} variant="compact" />
                            <button 
                                onClick={() => { setMediaUrls([]); setMediaType('none'); }} 
                                className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 shadow-md"
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </div>
                    ) : (
                        <div className="relative w-24 h-24 rounded-2xl overflow-hidden border border-border">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={mediaUrls[0]} alt="Attached media" className="w-full h-full object-cover" />
                            <button 
                                onClick={() => { setMediaUrls([]); setMediaType('none'); }} 
                                className="absolute top-1 right-1 bg-black/50 hover:bg-black/70 text-white rounded-full p-1"
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </div>
                    )}
                </div>
            )}

            {isRecording && (
                <div className="mt-3">
                    <SecureVoiceRecorder 
                        onStop={async (file) => {
                            if (!storage || !user) return;
                            setIsUploading(true);
                            setIsRecording(false);
                            try {
                                const url = await uploadFile(storage, file, `post_audio/${user.uid}`);
                                setMediaUrls([url]);
                                setMediaType('audio');
                                toast({ title: 'Audio Attached' });
                            } catch (error) {
                                console.error('Audio upload failed:', error);
                                toast({ title: 'Upload Failed', variant: 'destructive' });
                            } finally {
                                setIsUploading(false);
                            }
                        }}
                        onCancel={() => setIsRecording(false)}
                    />
                </div>
            )}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-border/40 px-2 sm:px-4 py-2 gap-2">
        <div className="flex items-center gap-0.5 sm:gap-1 flex-1 min-w-0 overflow-x-auto [&::-webkit-scrollbar]:hidden">
            <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/*,video/*,audio/*"
                multiple
                onChange={onFileChange}
            />
            <Button 
                variant="ghost" 
                size="icon" 
                className="h-9 w-9 shrink-0 text-muted-foreground hover:text-primary rounded-full hover:bg-primary/10 transition-all"
                title="Add Media"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading || isPosting || isRecording}
            >
                {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4.5 w-4.5" />}
            </Button>
            <Button 
                variant="ghost" 
                size="icon" 
                className={cn("h-9 w-9 shrink-0 rounded-full transition-all", isRecording ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-primary hover:bg-primary/10")}
                title="Record Audio"
                onClick={() => setIsRecording(true)}
                disabled={isUploading || isPosting || isRecording}
            >
                <Mic className="h-4.5 w-4.5" />
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className={cn("h-9 w-9 shrink-0 rounded-full transition-all", locationName && locationPrecision === 'general' ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-primary hover:bg-primary/10')}
                title="Grab General Location"
                onClick={handleGetGeneralLocation}
                disabled={isLocating || isPosting || isRecording}
            >
                {isLocating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
            </Button>            
            <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
                <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 text-muted-foreground hover:text-primary rounded-full hover:bg-primary/10 transition-all" disabled={isPosting} title="Tag Location">
                        <MapPin className="h-5 w-5" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0 w-72 shadow-2xl border-primary/10" align="start">
                    <div className="p-2.5 border-b bg-muted">
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input 
                                placeholder="Search local spots..." 
                                className="pl-9 h-9 bg-background" 
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="max-h-64 overflow-y-auto">
                        {isSearching ? (
                            <div className="p-6 flex justify-center">
                                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                            </div>
                        ) : searchResults.length > 0 ? (
                            searchResults.map((place, idx) => (
                                <button
                                    key={place.placeId || idx}
                                    className="w-full text-left p-3.5 hover:bg-primary/5 transition-colors border-b border-border/30 last:border-0"
                                    onClick={() => handleSelectPlace(place)}
                                >
                                    <p className="font-bold text-sm leading-none mb-1">{place.name || 'Unknown'}</p>
                                    <p className="text-[11px] text-muted-foreground truncate">{place.address || 'No address'}</p>
                                </button>
                            ))
                        ) : searchQuery.length >= 2 ? (
                            <p className="p-6 text-center text-sm text-muted-foreground">No matching spots found.</p>
                        ) : (
                            <p className="p-6 text-center text-[13px] text-muted-foreground">Start typing to find local gems...</p>
                        )}
                    </div>
                </PopoverContent>
            </Popover>

            {replyToPostId ? (
                <div className="h-9 px-3 inline-flex shrink-0 items-center rounded-full bg-primary/10 text-primary text-xs font-medium gap-2">
                    <ExternalLink className="h-4 w-4 shrink-0" />
                    <span className="whitespace-nowrap truncate max-w-[100px] sm:max-w-none">Replying to Pulse</span>
                </div>
            ) : (
                <Select value={linkedPlanId || ""} onValueChange={(val) => setLinkedPlanId(val === "none" ? null : val)}>
                    <SelectTrigger className="h-9 border-none bg-transparent hover:bg-primary/10 text-muted-foreground hover:text-primary px-3 rounded-full gap-2 shadow-none focus:ring-0 transition-all font-medium text-xs min-w-0 max-w-[120px] sm:max-w-[200px]">
                        <ExternalLink className="h-4 w-4 shrink-0" />
                        <SelectValue placeholder="Link a Plan" className="truncate" />
                    </SelectTrigger>
                    <SelectContent className="w-56">
                        <SelectItem value="none" className="text-xs">None</SelectItem>
                        {publicPlans.map(plan => (
                            <SelectItem key={plan.id} value={plan.id} className="text-xs">
                              {(plan as Record<string, unknown>)._source === 'saved' ? '🔒 ' : '🌐 '}{plan.publicTitle}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
        </div>
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <span className={`text-[11px] font-bold tracking-tighter ${isOverLimit ? 'text-destructive' : 'text-muted-foreground/50'}`}>
                {charsLeft}
            </span>
            <Button 
                size="sm" 
                onClick={handlePost} 
                disabled={!content.trim() || isOverLimit || isPosting || isUploading || isPollInvalid} 
                className="bg-primary hover:bg-primary/90 rounded-full px-6 font-bold shadow-sm shadow-primary/20 transition-all hover:scale-105"
            >
                {isPosting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Post
            </Button>
        </div>
      </div>
        </div>
        {guestDialog}
        </>
  );
}

