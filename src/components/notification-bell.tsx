'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Bell, Check, Heart, MessageSquare, Repeat2, UserPlus, MapPin, Star, CalendarCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { getNotificationsAction, markNotificationAsReadAction, markAllNotificationsAsReadAction, getUnreadNotificationCountAction } from '@/app/pulse/actions/notifications';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/shared/utils';
import { useNotificationPermission } from '@/shared/hooks/use-notification-permission';
import { useToast } from '@/shared/hooks/use-toast';
import { collection, query, orderBy, limit as firestoreLimit } from 'firebase/firestore';
import { useCollection } from '@/shared/providers/firebase/firestore/use-collection';
import { COLLECTIONS, SUBCOLLECTIONS } from '@/lib/collections';
import { checkSavedPlanConditions } from '@/services/notifications';
import { CalendarRange, Globe2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

const PLAN_ALERT_POLL_INTERVAL_MS = 15 * 60 * 1000;

function getPlanAlertStorageKey(userId: string) {
  const dayKey = new Date().toISOString().slice(0, 10);
  return `sl-plan-alerts:${userId}:${dayKey}`;
}

function getSentPlanAlertIds(userId: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = window.localStorage.getItem(getPlanAlertStorageKey(userId));
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

function setSentPlanAlertIds(userId: string, planIds: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getPlanAlertStorageKey(userId), JSON.stringify(Array.from(new Set(planIds))));
  } catch {}
}

interface NotificationItem {
  id: string;
  recipientId: string;
  type: string;
  actorId: string;
  actorName: string;
  actorImage?: string;
  referenceId?: string;
  referenceType?: string;
  message: string;
  read: boolean;
  createdAt: string;
  isPlanAlert?: boolean;
  planId?: string;
}

const ICON_MAP: Record<string, React.ReactNode> = {
  like: <Heart className="h-3.5 w-3.5 text-pink-500" />,
  comment: <MessageSquare className="h-3.5 w-3.5 text-blue-500" />,
  repost: <Repeat2 className="h-3.5 w-3.5 text-green-500" />,
  follow: <UserPlus className="h-3.5 w-3.5 text-purple-500" />,
  proximity: <MapPin className="h-3.5 w-3.5 text-orange-500" />,
  regular_earned: <Star className="h-3.5 w-3.5 text-yellow-500" />,
  regular_promo: <Star className="h-3.5 w-3.5 text-yellow-500" />,
  reservation_confirmed: <Check className="h-3.5 w-3.5 text-emerald-500" />,
  reservation_reminder: <Bell className="h-3.5 w-3.5 text-blue-500" />,
  calendar_event: <CalendarCheck className="h-3.5 w-3.5 text-teal-500" />,
  plan_ready: <CalendarCheck className="h-3.5 w-3.5 text-green-500" />,
  purchase_receipt: <Check className="h-3.5 w-3.5 text-emerald-500" />,
};

export function NotificationBell({ renderTrigger }: { renderTrigger?: (unreadCount: number) => React.ReactNode }) {
  const { user } = useUser();
  const { firestore } = useFirebase();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { permission, requestPermission, sendNotification } = useNotificationPermission();
  const isFetchingRef = useRef(false);
  const router = useRouter();
  const { toast } = useToast();
  const previousNotifId = useRef<string | null>(null);

  const fetchUnreadCount = useCallback(async () => {
    if (!user || isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const result = await getUnreadNotificationCountAction(user.uid);
      if (result.count != null) setUnreadCount(result.count);
    } finally {
      isFetchingRef.current = false;
    }
  }, [user]);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    const result = await getNotificationsAction(user.uid, 20);
    
    // Fetch plan alerts
    let planAlertItems: NotificationItem[] = [];
    try {
      const matchingPlans = await checkSavedPlanConditions(user.uid);
      if (matchingPlans.length > 0) {
        planAlertItems = matchingPlans.map(plan => ({
          id: `plan-alert-${plan.id}`,
          recipientId: user.uid,
          type: 'plan_ready',
          actorId: 'system',
          actorName: 'System',
          message: `Time for: ${plan.title}. The weather is perfect for your plan.`,
          read: false,
          createdAt: new Date().toISOString(),
          isPlanAlert: true,
          planId: plan.id
        }));
      }
    } catch (error) {
      console.error('Failed to check plan conditions', error);
    }

    if (result.notifications || planAlertItems.length > 0) {
      const dbNotifs = (result.notifications || []) as NotificationItem[];
      setNotifications([...planAlertItems, ...dbNotifs]);
    }
    setIsLoading(false);
  }, [user]);

  const notificationsQuery = useMemo(() => {
    if (!firestore || !user) return null;
    return query(
      collection(firestore, COLLECTIONS.USERS, user.uid, SUBCOLLECTIONS.NOTIFICATIONS),
      orderBy('createdAt', 'desc'),
      firestoreLimit(1)
    );
  }, [firestore, user]);

  const { data: rawNotif } = useCollection<NotificationItem>(notificationsQuery, { suppressGlobalError: true });

  // Sync instantaneously when Firestore detects a new notification
  useEffect(() => {
    fetchUnreadCount();
    if (isOpen) {
      loadNotifications();
    }
    
    // Toast "Pulse received." when a new notification arrives
    if (rawNotif && rawNotif.length > 0) {
      const latestNotif = rawNotif[0];
      if (latestNotif.id !== previousNotifId.current) {
        previousNotifId.current = latestNotif.id;
        if (!latestNotif.read) {
          toast({
            title: 'Pulse received.',
            description: latestNotif.message || 'You have a new notification.'
          });
        }
      }
    }
  }, [rawNotif, fetchUnreadCount, isOpen, loadNotifications, toast]);

  const handleOpen = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      loadNotifications();
      // Request PWA notification permission on first interaction
      if (permission === 'default') {
        requestPermission();
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    const idToken = await user.getIdToken();
    await markAllNotificationsAsReadAction(idToken, user.uid);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const resolveDeeplink = useCallback((notif: NotificationItem): string | null => {
    if (notif.isPlanAlert && notif.planId) return '/calendar';
    const ref = notif.referenceId;
    switch (notif.type) {
      case 'like':
      case 'comment':
      case 'repost':
        return ref ? `/post/${ref}` : '/pulse';
      case 'follow':
        return notif.actorId ? `/users/${notif.actorId}` : '/users';
      case 'proximity':
        return '/pulse';
      case 'regular_earned':
      case 'regular_promo':
        return ref ? `/business/${ref}` : '/pulse';
      case 'reservation_confirmed':
      case 'reservation_reminder':
      case 'calendar_event':
      case 'plan_ready':
        return '/calendar';
      case 'purchase_receipt':
        return '/wallet';
      default:
        return null;
    }
  }, []);

  const handleClickNotification = async (notif: NotificationItem) => {
    if (!user) return;

    // Mark as read first (best-effort)
    if (!notif.read && !notif.isPlanAlert) {
      try {
        const idToken = await user.getIdToken();
        await markNotificationAsReadAction(idToken, user.uid, notif.id);
      } catch (err) {
        console.error('Failed to mark notification as read', err);
      }
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }

    const target = resolveDeeplink(notif);
    if (target) {
      setIsOpen(false);
      router.push(target);
    }
  };

  const checkPlanAlertsInBackground = useCallback(async () => {
    if (!user || permission !== 'granted') return;
    try {
      const matchingPlans = await checkSavedPlanConditions(user.uid);
      if (matchingPlans.length === 0) return;

      const sentPlanIds = getSentPlanAlertIds(user.uid);
      const freshPlans = matchingPlans.filter((plan) => !sentPlanIds.includes(plan.id));

      if (freshPlans.length === 0) return;

      freshPlans.forEach((plan) => {
        sendNotification(`Time for: ${plan.title}`, {
          body: 'The weather is perfect for your plan. Open Calendar to view it.',
          tag: `plan-ready-${plan.id}`,
        });
      });

      setSentPlanAlertIds(user.uid, [...sentPlanIds, ...freshPlans.map((plan) => plan.id)]);
      // Optionally trigger reload of notifications UI if open
      if (isOpen) {
        loadNotifications();
      }
    } catch (error) {
      console.error('Background check failed', error);
    }
  }, [user, permission, sendNotification, isOpen, loadNotifications]);

  useEffect(() => {
    if (!user || permission !== 'granted') return;

    let intervalId: number | null = null;
    const startPolling = () => {
      if (intervalId !== null) return;
      void checkPlanAlertsInBackground();
      intervalId = window.setInterval(() => {
        void checkPlanAlertsInBackground();
      }, PLAN_ALERT_POLL_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalId === null) return;
      window.clearInterval(intervalId);
      intervalId = null;
    };

    startPolling();

    return () => stopPolling();
  }, [user, permission, checkPlanAlertsInBackground]);

  if (!user) return null;

  return (
    <Popover open={isOpen} onOpenChange={handleOpen}>
      <PopoverTrigger asChild>
        {renderTrigger ? (
          renderTrigger(unreadCount)
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="relative h-9 w-9 rounded-full hover:bg-primary/10 transition-all"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5 text-muted-foreground" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-4.5 min-w-[18px] rounded-full bg-primary text-[10px] font-bold text-primary-foreground flex items-center justify-center px-1 shadow-sm shadow-primary/30 animate-in zoom-in duration-200">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        className="w-[22rem] p-0 shadow-2xl border-border/60 rounded-3xl overflow-hidden"
        align="end"
        sideOffset={8}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/40 bg-muted">
          <h3 className="font-bold text-sm tracking-tight">Activity</h3>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="text-[11px] font-semibold text-primary hover:text-primary/80 transition-colors"
            >
              Mark all read
            </button>
          )}
        </div>

        <div className="max-h-[400px] overflow-y-auto">
          {isLoading ? (
            <div className="p-8 text-center">
              <div className="h-5 w-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center">
              <Bell className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No notifications yet</p>
            </div>
          ) : (
            notifications.map((notif) => (
              <button
                key={notif.id}
                onClick={() => handleClickNotification(notif)}
                className={cn(
                  'w-full text-left px-4 py-3 flex gap-3 items-start transition-colors border-b border-border/20 last:border-0',
                  notif.read
                    ? 'bg-transparent hover:bg-muted'
                    : 'bg-primary/[0.03] hover:bg-primary/[0.06]'
                )}
              >
                <Avatar className="h-9 w-9 shrink-0 mt-0.5">
                  <AvatarImage src={notif.actorImage} alt={notif.actorName} />
                  <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                    {notif.actorName?.charAt(0) || '?'}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="p-1 rounded-full bg-muted">
                      {ICON_MAP[notif.type] || <Bell className="h-3.5 w-3.5 text-muted-foreground" />}
                    </span>
                    {!notif.read && (
                      <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                    )}
                  </div>
                  <p className="text-[13px] leading-snug text-foreground/90 line-clamp-2">
                    {notif.message}
                  </p>
                  {notif.isPlanAlert && (
                    <div className="mt-2">
                      <Button size="sm" variant="secondary" className="h-7 text-[11px] rounded-full px-3">
                        <CalendarRange className="h-3 w-3 mr-1.5" /> View in Calendar
                      </Button>
                    </div>
                  )}
                  <p className="text-[11px] text-muted-foreground/60 mt-1">
                    {notif.createdAt
                      ? formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })
                      : ''}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Quick access: Tribes + Calendar (moved out of sidebar) */}
        <div className="grid grid-cols-2 gap-2 border-t border-border/40 bg-muted/30 p-2">
          <button
            onClick={() => {
              setIsOpen(false);
              router.push('/tribes');
            }}
            className="flex items-center justify-center gap-2 rounded-2xl bg-background px-3 py-2.5 text-xs font-bold transition-colors hover:bg-primary/10 hover:text-primary"
          >
            <Globe2 className="h-4 w-4" /> Tribes
          </button>
          <button
            onClick={() => {
              setIsOpen(false);
              router.push('/calendar');
            }}
            className="flex items-center justify-center gap-2 rounded-2xl bg-background px-3 py-2.5 text-xs font-bold transition-colors hover:bg-primary/10 hover:text-primary"
          >
            <CalendarRange className="h-4 w-4" /> Calendar
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

