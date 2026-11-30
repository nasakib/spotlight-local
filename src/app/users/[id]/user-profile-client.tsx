'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { useOptionalActor } from '@/shared/providers/actor-context';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { followAction, unfollowAction, isFollowingAction, getFollowersAction, getFollowingAction } from '@/app/pulse/actions/connections';
import { getOrCreateDmThreadAction } from '@/app/messages/actions';
import type { UserProfileData } from '@/services/server/social/users';
import {
  updateUserStatusAction,
  getUserTodayPlanSummaryAction,
  updateUserBannerAction,
  updateUserThemeAction,
  updateUserVisibilityAction,
  updateUserAvatarAction,
} from './actions';
import dynamic from 'next/dynamic';

const EditProfileDialog = dynamic(
  () => import('./edit-profile-dialog').then((mod) => mod.EditProfileDialog),
  { ssr: false }
);

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MessageSquare, Loader2, Sparkles, MapPin, CalendarDays, Settings2, Camera, CheckCircle2, Palette, Sunrise, ExternalLink, Pencil, Trophy, Award, Heart, Bookmark } from 'lucide-react';

import { formatDistanceToNow } from 'date-fns';
import { uploadFile } from '@/lib/firebase';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import Link from 'next/link';
import { cn } from '@/shared/utils';
import {
  getAvatarStyleClasses,
  getDayPeriod,
  getThemePalette,
  normalizeProfileTheme,
  PROFILE_AVATAR_STYLE_VALUES,
  PROFILE_POST_SURFACE_VALUES,
  PROFILE_THEME_CONTRAST_VALUES,
  PROFILE_THEME_PATTERN_VALUES,
  PROFILE_THEME_PRESETS,
  type DayPeriod,
  type ProfileThemeSettings,
} from '@/shared/theme/profile-theme';

type ThemeColorKey = 'cardColor' | 'accentColor' | 'fontColor';
const MAX_BANNER_SIZE_BYTES = 8 * 1024 * 1024;
const STATUS_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

export default function UserProfileClient({
  userId,
  profile,
}: {
  userId: string;
  profile: UserProfileData;
}) {
  const { user } = useUser();
  const { storage } = useFirebase();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const router = useRouter();
  const { toast } = useToast();

  // Status
  const [statusMessage, setStatusMessage] = useState(profile.statusMessage || '');
  const [isEditingStatus, setIsEditingStatus] = useState(false);
  const [statusDraft, setStatusDraft] = useState(profile.statusMessage || '');
  const [isSavingStatus, setIsSavingStatus] = useState(false);

  // Today's plan
  const [planTitle, setPlanTitle] = useState<string | undefined>();
  const [planSummary, setPlanSummary] = useState<string | undefined>();
  const [isLoadingPlan, setIsLoadingPlan] = useState(true);

  // Social
  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isPendingFollow, setIsPendingFollow] = useState(false);
  const [isMessaging, setIsMessaging] = useState(false);
  const [bannerUrl, setBannerUrl] = useState(profile.bannerURL || '');
  const [isUpdatingBanner, setIsUpdatingBanner] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(profile.photoURL || '');
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);
  const [profileTheme, setProfileTheme] = useState<ProfileThemeSettings>(() => normalizeProfileTheme(profile.profileTheme));
  const [isSavingTheme, setIsSavingTheme] = useState(false);
  const [isThemeEditorOpen, setIsThemeEditorOpen] = useState(false);
  const [isPrivate, setIsPrivate] = useState(profile.isPrivate || false);
  const [isSavingVisibility, setIsSavingVisibility] = useState(false);
  const [dayPeriod, setDayPeriod] = useState<DayPeriod>(() => getDayPeriod());
  const isOwnProfile = user?.uid === userId;

  const themePalette = useMemo(() => getThemePalette(profileTheme, dayPeriod), [profileTheme, dayPeriod]);
  const avatarShapeClass = useMemo(() => getAvatarStyleClasses(profileTheme.avatarStyle), [profileTheme.avatarStyle]);
  const activePreset = useMemo(
    () => PROFILE_THEME_PRESETS.find((preset) => preset.value === profileTheme.preset) || PROFILE_THEME_PRESETS[0],
    [profileTheme.preset]
  );

  const safeBannerUrl = useMemo(() => {
    if (!bannerUrl) return '';
    try {
      const parsed = new URL(bannerUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return bannerUrl;
      }
      return '';
    } catch {
      return '';
    }
  }, [bannerUrl]);

  useEffect(() => {
    setProfileTheme(normalizeProfileTheme(profile.profileTheme));
  }, [profile.profileTheme]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDayPeriod(getDayPeriod());
    }, 60000);

    return () => window.clearInterval(timer);
  }, []);

  const loadProfileData = useCallback(async () => {
    try {
      const followersRes = await getFollowersAction(userId, 'USER');
      if (followersRes.followers) setFollowersCount(followersRes.followers.length);

      const followingRes = await getFollowingAction(userId, 'USER');
      if (followingRes.following) setFollowingCount(followingRes.following.length);

      if (activeActor) {
        const followResult = await isFollowingAction(
          activeActor.id, activeActor.type as 'USER' | 'BUSINESS', userId, 'USER'
        );
        if (followResult.isFollowing !== undefined) {
          setIsFollowing(followResult.isFollowing);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, [userId, activeActor]);

  const loadPlanData = useCallback(async () => {
    setIsLoadingPlan(true);
    try {
      const result = await getUserTodayPlanSummaryAction(userId);
      if (result.title) setPlanTitle(result.title);
      if (result.summary) setPlanSummary(result.summary);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingPlan(false);
    }
  }, [userId]);

  const handleStatusSave = async () => {
    if (!user || !isOwnProfile || isSavingStatus) return;
    setIsSavingStatus(true);
    try {
      const result = await updateUserStatusAction(user.uid, statusDraft.trim());
      if (!result.success) throw new Error(result.error);
      setStatusMessage(statusDraft.trim());
      setIsEditingStatus(false);
      toast({ title: 'Status updated' });
    } catch (error) {
      toast({ title: 'Failed', description: error instanceof Error ? error.message : 'Could not update status.', variant: 'destructive' });
    } finally {
      setIsSavingStatus(false);
    }
  };

  const isStatusExpired = useMemo(() => {
    if (!profile.statusUpdatedAt) return true;
    return Date.now() - new Date(profile.statusUpdatedAt).getTime() > STATUS_EXPIRY_MS;
  }, [profile.statusUpdatedAt]);

  const handlePrivacyToggle = async (checked: boolean) => {
    if (!user || !isOwnProfile || isSavingVisibility) return;
    setIsSavingVisibility(true);
    try {
      const result = await updateUserVisibilityAction(user.uid, checked);
      if (!result.success) throw new Error(result.error);
      setIsPrivate(checked);
      toast({ title: checked ? 'Profile is now Private' : 'Profile is now Public' });
    } catch (error) {
      toast({
        title: 'Update failed',
        description: error instanceof Error ? error.message : 'Failed to update visibility.',
        variant: 'destructive',
      });
    } finally {
      setIsSavingVisibility(false);
    }
  };

  useEffect(() => { loadProfileData(); }, [loadProfileData]);
  useEffect(() => { loadPlanData(); }, [loadPlanData]);

  const handleFollowToggle = async () => {
    if (!activeActor) { router.push(`/signin?redirect=/users/${userId}`); return; }
    setIsPendingFollow(true);
    try {
      if (isFollowing) {
        const idToken = await user!.getIdToken();
        const result = await unfollowAction(idToken, activeActor.id, activeActor.type as 'USER' | 'BUSINESS', userId, 'USER');
        if (result.error) throw new Error(result.error);
        setIsFollowing(false);
        setFollowersCount((prev) => Math.max(0, prev - 1));
        toast({ title: 'Unfollowed' });
      } else {
        const idToken = await user!.getIdToken();
        const result = await followAction(idToken, activeActor.id, activeActor.type as 'USER' | 'BUSINESS', userId, 'USER');
        if (result.error) throw new Error(result.error);
        setIsFollowing(true);
        setFollowersCount(prev => prev + 1);

        toast({
          title: 'Following!',
          description: 'Manual connections are free.',
        });
      }
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Action failed.', variant: 'destructive' });
    } finally {
      setIsPendingFollow(false);
    }
  };

  if (!isOwnProfile && profile.isPrivate && !isFollowing) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-6 text-center">
        <div className="bg-muted w-24 h-24 rounded-full flex items-center justify-center mb-6">
          <Settings2 className="h-10 w-10 text-muted-foreground" />
        </div>
        <h2 className="text-2xl font-black mb-2">This account is private</h2>
        <p className="text-muted-foreground">Follow this user to see their posts and tribes.</p>
        <Button className="mt-6 rounded-full px-8" onClick={handleFollowToggle} disabled={isPendingFollow}>
          {isPendingFollow ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Follow'}
        </Button>
      </div>
    );
  }


  const handleMessage = async () => {
    if (!user) { router.push(`/signin?redirect=/users/${userId}`); return; }
    setIsMessaging(true);
    try {
      const idToken = await user.getIdToken();
      const result = await getOrCreateDmThreadAction(idToken, user.uid, userId);
      if (result.error) throw new Error(result.error);
      router.push('/messages');
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Failed to start conversation.', variant: 'destructive' });
      setIsMessaging(false);
    }
  };



  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !storage || isUpdatingAvatar) return;

    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please upload an image file.', variant: 'destructive' });
      return;
    }

    if (file.size > MAX_BANNER_SIZE_BYTES) {
      toast({ title: 'File too large', description: 'Please upload an image under 8MB.', variant: 'destructive' });
      return;
    }

    setIsUpdatingAvatar(true);
    try {
      const url = await uploadFile(storage, file, `user_avatars/${user.uid}`);
      const result = await updateUserAvatarAction(user.uid, url);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save profile picture.');
      }
      setAvatarUrl(url);
      profile.photoURL = url;
      toast({ title: 'Avatar updated', description: 'Your profile picture has been updated.' });
    } catch (error) {
      toast({
        title: 'Upload failed',
        description: error instanceof Error ? error.message : 'Failed to update avatar.',
        variant: 'destructive',
      });
    } finally {
      e.target.value = '';
      setIsUpdatingAvatar(false);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !storage || isUpdatingBanner) return;

    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please upload an image file.', variant: 'destructive' });
      return;
    }

    if (file.size > MAX_BANNER_SIZE_BYTES) {
      toast({ title: 'File too large', description: 'Please upload an image under 8MB.', variant: 'destructive' });
      return;
    }

    setIsUpdatingBanner(true);
    try {
      const url = await uploadFile(storage, file, `user_banners/${user.uid}`);
      const result = await updateUserBannerAction(user.uid, url);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save profile banner.');
      }
      setBannerUrl(url);
      toast({ title: 'Banner updated', description: 'Your profile banner has been updated.' });
    } catch (error) {
      toast({
        title: 'Upload failed',
        description: error instanceof Error ? error.message : 'Failed to update banner.',
        variant: 'destructive',
      });
    } finally {
      e.target.value = '';
      setIsUpdatingBanner(false);
    }
  };

  const handleThemeSave = async () => {
    if (!user || !isOwnProfile || isSavingTheme) return;

    setIsSavingTheme(true);
    try {
      const result = await updateUserThemeAction(user.uid, profileTheme);
      if (!result.success) {
        throw new Error(result.error || 'Failed to save profile theme.');
      }

      toast({
        title: 'Theme updated',
        description: 'Your profile and post style theme has been saved.',
      });
    } catch (error) {
      toast({
        title: 'Theme save failed',
        description: error instanceof Error ? error.message : 'Unable to save theme settings.',
        variant: 'destructive',
      });
    } finally {
      setIsSavingTheme(false);
    }
  };

  const handleThemeColorChange = (field: ThemeColorKey, value: string) => {
    setProfileTheme((current) => ({
      ...current,
      [field]: value.toLowerCase(),
    }));
  };

  return (
    <div
      className="w-full max-w-[72rem] mx-auto min-h-[100dvh] bg-background border border-border/20 rounded-2xl sm:rounded-3xl my-2 sm:my-4 shadow-sm flex flex-col relative overflow-clip"
      style={{ borderColor: themePalette.borderColor, backgroundImage: themePalette.shellGradient }}
    >
      {/* ── Hero Banner ── */}
      <div className="relative w-full h-52 sm:h-64 overflow-hidden" style={{ backgroundImage: themePalette.bannerGradient }}>
        {safeBannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={safeBannerUrl} alt="Banner" className="absolute inset-0 w-full h-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/60" />
        {isOwnProfile && (
          <label className="absolute top-4 right-4 z-10">
            <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} disabled={isUpdatingBanner} />
            <span className="inline-flex items-center gap-1.5 bg-black/40 backdrop-blur-xl text-white text-[11px] font-semibold px-3.5 py-1.5 rounded-full cursor-pointer hover:bg-black/60 transition-colors">
              {isUpdatingBanner ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
              {isUpdatingBanner ? 'Uploading…' : 'Edit Cover'}
            </span>
          </label>
        )}
        {profile.authTier === 3 && (
          <div className="absolute top-4 left-4 flex items-center gap-1.5 bg-black/40 backdrop-blur-xl text-white text-[10px] font-bold px-3 py-1.5 rounded-full">
            <Sparkles className="h-3 w-3 text-amber-400" /> Spotlight Member
          </div>
        )}
      </div>

      {/* ── Identity Section ── */}
      <div className="relative px-5 sm:px-8">
        {/* Avatar — overlapping the banner */}
        <div className="flex flex-wrap items-end gap-4 -mt-14 sm:-mt-16">
          <div className="relative inline-block">
            <Avatar
              className={cn('h-24 w-24 sm:h-28 sm:w-28 border-[5px] border-background shadow-2xl bg-background shrink-0 ring-2', avatarShapeClass)}
              style={{ ['--tw-ring-color' as string]: themePalette.avatarRing }}
            >
              <AvatarImage src={avatarUrl} className={avatarShapeClass} />
              <AvatarFallback className={cn('bg-primary/10 text-primary text-3xl font-black', avatarShapeClass)}>
                {profile.name?.charAt(0) || 'U'}
              </AvatarFallback>
            </Avatar>
            {isOwnProfile && (
              <label className="absolute bottom-1 right-1 bg-background/90 backdrop-blur-md border border-border text-foreground p-1.5 rounded-full cursor-pointer hover:bg-muted transition-colors shadow-sm z-10" title="Upload Profile Picture">
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} disabled={isUpdatingAvatar} />
                {isUpdatingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              </label>
            )}
          </div>
          {/* Action buttons — right-aligned at avatar level */}
          <div className="flex-1 flex flex-wrap justify-end gap-2 pb-2">
            {isOwnProfile ? (
              <>
                {(profile.authTier ?? 0) < 3 && (
                  <Button variant="ghost" className="rounded-full px-5 font-bold h-9 text-xs border border-primary/20 bg-primary/5 text-primary hover:bg-primary/15 transition-colors bubbly-interaction" onClick={() => router.push('/verification')}>
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Verify Me
                  </Button>
                )}
                <EditProfileDialog 
                  userId={userId} 
                  profile={profile} 
                  onSave={(data) => {
                    profile.name = data.name;
                    profile.username = data.username;
                    profile.bio = data.bio;
                    profile.location = data.location;
                  }}
                />
              </>
            ) : (
              <>
                <Button variant="ghost" size="icon" className="rounded-full h-9 w-9 border border-border/20 bg-transparent hover:bg-muted/50 hover:border-border/60 transition-all" onClick={handleMessage} disabled={isMessaging} title="Message">
                  {isMessaging ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4 text-muted-foreground hover:text-foreground" />}
                </Button>
                <Button variant={isFollowing ? 'ghost' : 'default'} className={cn("rounded-full px-6 font-bold h-9 transition-all", isFollowing ? "border border-border/20 bg-transparent hover:bg-muted/50 hover:border-border/60 text-muted-foreground" : "shadow-sm")} onClick={handleFollowToggle} disabled={isPendingFollow}>
                  {isPendingFollow ? <Loader2 className="h-4 w-4 animate-spin" /> : isFollowing ? 'Following' : 'Follow'}
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Name + handle + bio */}
        <div className="mt-3">
          <h1 className="text-2xl font-black tracking-tight leading-none flex items-center gap-2 drop-shadow-md" style={{ color: themePalette.strongText }}>
            {profile.name}
            {profile.authTier === 1 && <CheckCircle2 className="h-5 w-5 text-blue-400 drop-shadow-sm" />}
            {profile.authTier === 2 && <CheckCircle2 className="h-5 w-5 text-green-400 drop-shadow-sm" />}
            {profile.authTier === 3 && (
              <span className="inline-flex items-center bg-primary text-primary-foreground text-[11px] font-black rounded-md px-1.5 py-0.5 leading-none drop-shadow-sm">sL</span>
            )}
            {profile.isVerifiedCreator && (
              <span className="inline-flex items-center gap-0.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-black rounded-full px-2 py-0.5 leading-none shadow-sm drop-shadow-sm">
                <Sparkles className="h-3 w-3" /> Creator
              </span>
            )}
          </h1>
          <p className="text-sm mt-0.5 font-medium drop-shadow-sm" style={{ color: themePalette.mutedText }}>
            @{profile.username ? profile.username.replace(/\s+/g, '').toLowerCase() : profile.name?.replace(/\s+/g, '').toLowerCase()}
          </p>
          {profile.bio && <p className="text-[14px] mt-3 leading-relaxed text-foreground/85 drop-shadow-md">{profile.bio}</p>}
          {(profile.location || profile.createdAt) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2.5 text-[12px] drop-shadow-sm" style={{ color: themePalette.mutedText }}>
              {profile.location && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {profile.location}</span>}
              {profile.createdAt && <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Joined {formatDistanceToNow(new Date(profile.createdAt), { addSuffix: true })}</span>}
            </div>
          )}
        </div>

        {/* Stats row & Gamification */}
        <div className="flex flex-wrap items-center gap-6 mt-4 pb-4 text-[14px]">
          <Link href={`/users/${userId}/following`} className="group flex items-center gap-1.5">
            <span className="font-black" style={{ color: themePalette.strongText }}>{followingCount}</span>
            <span className="font-medium group-hover:underline decoration-2 underline-offset-4" style={{ color: themePalette.mutedText }}>Following</span>
          </Link>
          <Link href={`/users/${userId}/followers`} className="group flex items-center gap-1.5">
            <span className="font-black" style={{ color: themePalette.strongText }}>{followersCount}</span>
            <span className="font-medium group-hover:underline decoration-2 underline-offset-4" style={{ color: themePalette.mutedText }}>Followers</span>
          </Link>
          {(profile.reputation || 0) > 0 && (
            <div className="flex items-center gap-1.5 ml-auto bg-yellow-500/10 px-3 py-1 rounded-full border border-yellow-500/20 shadow-sm">
               <Trophy className="h-4 w-4 text-yellow-500" />
               <span className="font-black text-yellow-600 dark:text-yellow-400">{profile.reputation}</span>
               <span className="font-bold text-[10px] uppercase tracking-wider text-yellow-600/80 dark:text-yellow-400/80">Rep</span>
            </div>
          )}
        </div>

        {/* Badges */}
        {profile.badges && profile.badges.length > 0 && (
          <div className="flex flex-wrap gap-2 pb-4">
             {profile.badges.map(badge => (
                <div key={badge} title={`Unlocked Gamification Badge: ${badge.replace('_', ' ')}`} className="inline-flex items-center gap-1.5 bg-gradient-to-tr from-yellow-400/20 to-orange-500/20 border border-yellow-500/30 text-yellow-700 dark:text-yellow-400 text-[10px] font-black uppercase tracking-widest rounded-full px-3 py-1 shadow-sm bubbly-interaction">
                   <Award className="h-3.5 w-3.5" />
                   {badge.replace('_', ' ')}
                </div>
             ))}
          </div>
        )}
      </div>

      {/* ── Owner Controls ── */}
      {isOwnProfile && (
        <div className="px-5 sm:px-8 pb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Switch id="privacy-mode" checked={isPrivate} onCheckedChange={handlePrivacyToggle} disabled={isSavingVisibility} />
            <label htmlFor="privacy-mode" className="text-xs font-semibold cursor-pointer" style={{ color: themePalette.mutedText }}>Private</label>
          </div>
          <Sheet open={isThemeEditorOpen} onOpenChange={setIsThemeEditorOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="rounded-full px-4 text-xs font-bold gap-2 border-border/40">
                <Palette className="h-3.5 w-3.5" /> Theme
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full sm:max-w-md md:max-w-xl overflow-y-auto" side="right">
              <SheetHeader className="mb-6 text-left">
                <div className="flex items-center justify-between gap-3">
                  <SheetTitle className="text-xl font-black uppercase tracking-[0.2em] flex items-center gap-2"><Palette className="h-5 w-5" /> Theme Studio</SheetTitle>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground bg-muted px-2 py-1 rounded-full">{dayPeriod}</span>
                </div>
                <SheetDescription className="text-xs leading-relaxed">Choose a palette, custom colors, pattern, post surface, contrast, and avatar style.</SheetDescription>
              </SheetHeader>
              <div className="space-y-6 pb-12">
                <div className="space-y-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Presets</h4>
                  <div className="grid grid-cols-3 gap-2">
                    {PROFILE_THEME_PRESETS.map((preset) => (
                      <button key={preset.value} type="button" onClick={() => setProfileTheme((c) => ({ ...c, preset: preset.value }))}
                        className={cn('rounded-xl border px-3 py-4 transition-all hover:scale-[1.02] active:scale-[0.98]', profileTheme.preset === preset.value && 'ring-2 ring-primary ring-offset-2 ring-offset-background shadow-md')}
                        style={{ backgroundImage: `linear-gradient(140deg, ${preset.primaryHex}33 0%, ${preset.accentHex}30 100%)` }}>
                        <div className="text-[11px] font-black uppercase tracking-wider text-center">{preset.label}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Appearance</h4>
                  <div className="grid grid-cols-2 gap-3">
                    {([['Contrast', 'contrast', PROFILE_THEME_CONTRAST_VALUES], ['Post Surface', 'postSurface', PROFILE_POST_SURFACE_VALUES], ['Avatar', 'avatarStyle', PROFILE_AVATAR_STYLE_VALUES], ['Pattern', 'pattern', PROFILE_THEME_PATTERN_VALUES]] as const).map(([label, field, values]) => (
                      <label key={field} className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {label}
                        <select className="mt-1 w-full rounded-xl border border-border bg-background px-2 py-1.5 text-xs text-foreground"
                          value={profileTheme[field]} onChange={(e) => setProfileTheme((c) => ({ ...c, [field]: e.target.value }))}>
                          {values.map((v: string) => <option key={v} value={v}>{v}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Custom Colors</h4>
                  <div className="grid grid-cols-3 gap-3">
                    {([['Card', 'cardColor', activePreset.primaryHex], ['Accent', 'accentColor', activePreset.accentHex], ['Text', 'fontColor', profileTheme.contrast === 'high' ? '#ffffff' : '#faf5ff']] as const).map(([label, field, fallback]) => (
                      <label key={field} className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {label}
                        <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border bg-background px-2 py-1.5">
                          <input type="color" value={profileTheme[field] || fallback} onChange={(e) => handleThemeColorChange(field, e.target.value)} className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0" />
                          <span className="text-[9px] font-mono font-bold">{(profileTheme[field] || fallback).toUpperCase()}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                  <Button type="button" variant="ghost" className="rounded-full px-4 text-[10px] font-bold text-muted-foreground" onClick={() => setProfileTheme((c) => ({ ...c, cardColor: '', accentColor: '', fontColor: '', pattern: 'none' }))}>
                    Reset colors
                  </Button>
                </div>
                <div className="rounded-2xl border px-4 py-5 shadow-sm" style={{ borderColor: themePalette.endpointBorder, backgroundImage: themePalette.cardGradient }}>
                  <p className="text-xs font-black uppercase tracking-wider" style={{ color: themePalette.strongText }}>Live Preview</p>
                  <p className="mt-1 text-[13px] leading-relaxed" style={{ color: themePalette.mutedText }}>This style applies to your profile shell, post cards, and avatar.</p>
                </div>
                <div className="flex justify-end pt-4 sticky bottom-0 bg-background/90 backdrop-blur-md pb-4 -mx-6 px-6 border-t border-border mt-6">
                  <Button onClick={handleThemeSave} disabled={isSavingTheme} className="rounded-full px-8 py-6 font-black text-sm shadow-xl hover:scale-105 transition-all w-full sm:w-auto"
                    style={{ backgroundColor: themePalette.endpointBorder, color: themePalette.endpointText }}>
                    {isSavingTheme ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Sparkles className="mr-2 h-5 w-5" />} Save Changes
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      )}

      {/* ── Status Bubble ── */}
      <div className="px-5 sm:px-8 pb-3">
        <div className="rounded-2xl border border-border/20 p-4" style={{ backgroundImage: themePalette.panelGradient }}>
          <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: themePalette.mutedText }}>Status</p>
          {isEditingStatus ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={statusDraft}
                onChange={(e) => setStatusDraft(e.target.value)}
                maxLength={100}
                placeholder="☕ What are you up to?"
                className="flex-1 bg-background/60 border border-border/30 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                onKeyDown={(e) => { if (e.key === 'Enter') handleStatusSave(); if (e.key === 'Escape') setIsEditingStatus(false); }}
                autoFocus
              />
              <Button size="sm" className="rounded-xl font-bold" onClick={handleStatusSave} disabled={isSavingStatus}>
                {isSavingStatus ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
              </Button>
              <Button size="sm" variant="ghost" className="rounded-xl" onClick={() => { setIsEditingStatus(false); setStatusDraft(statusMessage); }}>Cancel</Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <p className="text-[15px] flex-1" style={{ color: (!statusMessage || isStatusExpired) ? themePalette.mutedText : themePalette.strongText }}>
                {(!statusMessage || isStatusExpired) ? 'No status set' : statusMessage}
              </p>
              {isOwnProfile && (
                <button onClick={() => { setStatusDraft(statusMessage); setIsEditingStatus(true); }} className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded-lg hover:bg-muted/50">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Today's Plan ── */}
      <div className="px-5 sm:px-8 pb-3">
        <div className="rounded-2xl border border-border/20 p-4" style={{ backgroundImage: themePalette.cardGradient, borderColor: themePalette.endpointBorder }}>
          <div className="flex items-center gap-2 mb-2">
            <Sunrise className="h-4 w-4" style={{ color: themePalette.mutedText }} />
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: themePalette.mutedText }}>Today&apos;s Plan</p>
          </div>
          {isLoadingPlan ? (
            <div className="space-y-2"><Skeleton className="h-4 w-40 rounded-lg" /><Skeleton className="h-3 w-64 rounded-lg" /></div>
          ) : planTitle ? (
            <div>
              <h3 className="text-[15px] font-bold" style={{ color: themePalette.strongText }}>{planTitle}</h3>
              {planSummary && <p className="text-[13px] mt-1 leading-relaxed" style={{ color: themePalette.mutedText }}>{planSummary}</p>}
            </div>
          ) : (
            <div>
              <p className="text-[14px]" style={{ color: themePalette.mutedText }}>
                {isOwnProfile ? 'No plans yet — make one!' : `${profile.name} hasn\u0027t shared any plans.`}
              </p>
              {isOwnProfile && (
                <Button variant="outline" size="sm" className="mt-2 rounded-full text-xs font-bold border-border/40" onClick={() => router.push('/planner')}>
                  <Sunrise className="h-3.5 w-3.5 mr-1.5" /> Create a Plan
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── My Dashboard (Own Profile Only) ── */}
      {isOwnProfile && (
        <div className="px-5 sm:px-8 pb-3">
          <div className="rounded-2xl border border-border/20 p-4" style={{ backgroundImage: themePalette.panelGradient }}>
            <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: themePalette.mutedText }}>My Dashboard</p>
            <div className="grid grid-cols-3 gap-2">
              <Link href="/saved" className="flex flex-col items-center justify-center gap-2 p-3 rounded-xl bg-background/50 hover:bg-background/80 border border-border/30 transition-colors shadow-sm">
                <Heart className="h-5 w-5 text-pink-500" />
                <span className="text-[11px] font-bold" style={{ color: themePalette.strongText }}>Saved Spots</span>
              </Link>
              <Link href="/saved-plans" className="flex flex-col items-center justify-center gap-2 p-3 rounded-xl bg-background/50 hover:bg-background/80 border border-border/30 transition-colors shadow-sm">
                <Bookmark className="h-5 w-5 text-blue-500" />
                <span className="text-[11px] font-bold" style={{ color: themePalette.strongText }}>Saved Plans</span>
              </Link>
              <Link href="/calendar" className="flex flex-col items-center justify-center gap-2 p-3 rounded-xl bg-background/50 hover:bg-background/80 border border-border/30 transition-colors shadow-sm">
                <CalendarDays className="h-5 w-5 text-green-500" />
                <span className="text-[11px] font-bold" style={{ color: themePalette.strongText }}>Calendar</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ── Quick Links ── */}
      <div className="px-5 sm:px-8 pb-6 flex-1">
        <div className="flex flex-wrap gap-2">
          <Link href={`/users/${userId}/posts`} className="inline-flex items-center gap-1.5 rounded-full border border-border/30 px-4 py-2 text-[13px] font-semibold hover:bg-muted/40 transition-colors" style={{ color: themePalette.mutedText }}>
            <ExternalLink className="h-3.5 w-3.5" /> Posts
          </Link>
          <Link href="/planner" className="inline-flex items-center gap-1.5 rounded-full border border-border/30 px-4 py-2 text-[13px] font-semibold hover:bg-muted/40 transition-colors" style={{ color: themePalette.mutedText }}>
            <ExternalLink className="h-3.5 w-3.5" /> Plans
          </Link>
          <Link href="/tribes" className="inline-flex items-center gap-1.5 rounded-full border border-border/30 px-4 py-2 text-[13px] font-semibold hover:bg-muted/40 transition-colors" style={{ color: themePalette.mutedText }}>
            <ExternalLink className="h-3.5 w-3.5" /> Tribes
          </Link>
        </div>
      </div>
    </div>
  );
}
