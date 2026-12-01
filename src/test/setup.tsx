import React from 'react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

type MockUserState = {
  user: null | {
    uid: string;
    isAnonymous?: boolean;
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  };
  loading: boolean;
  error: Error | null;
};

const defaultUserState: MockUserState = {
  user: {
    uid: 'test-user',
        isAnonymous: true,
    displayName: 'Test User',
    email: 'test@example.com',
    photoURL: 'https://example.com/avatar.png',
  },
  loading: false,
  error: null,
};

const mockUserState: MockUserState = structuredClone(defaultUserState);

const mockServices = {
  isConfigured: true,
  firebaseApp: {},
  firestore: {},
  storage: {},
  auth: {},
  db: {},
};

const mockRouter = {
  push: vi.fn(),
  replace: vi.fn(),
  prefetch: vi.fn(),
  back: vi.fn(),
};

const mockSearchParamsStore = new Map<string, string>();

const mockLocalStorage = {
  getItem: vi.fn<(key: string) => string | null>((key) =>
    mockSearchParamsStore.has(key) ? mockSearchParamsStore.get(key)! : null
  ),
  setItem: vi.fn<(key: string, value: string) => void>((key, value) => {
    mockSearchParamsStore.set(key, value);
  }),
  removeItem: vi.fn<(key: string) => void>((key) => {
    mockSearchParamsStore.delete(key);
  }),
  clear: vi.fn(() => {
    mockSearchParamsStore.clear();
  }),
};

Object.defineProperty(window, 'localStorage', {
  value: mockLocalStorage,
  configurable: true,
});

if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

Object.assign(navigator, {
  clipboard: {
    writeText: vi.fn().mockResolvedValue(undefined),
  },
  geolocation: {
    getCurrentPosition: vi.fn((success?: PositionCallback, error?: PositionErrorCallback) => {
      if (success) {
        success({
          coords: {
            latitude: 0,
            longitude: 0,
            altitude: null,
            accuracy: 0,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
          },
          timestamp: Date.now(),
        } as GeolocationPosition);
      } else if (error) {
        error({
          code: 1,
          message: 'Geolocation not supported',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        } as GeolocationPositionError);
      }
    }),
    watchPosition: vi.fn((success?: PositionCallback) => {
      if (success) {
        success({
          coords: {
            latitude: 0,
            longitude: 0,
            altitude: null,
            accuracy: 0,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
          },
          timestamp: Date.now(),
        } as GeolocationPosition);
      }
      return 1; // watch ID
    }),
    clearWatch: vi.fn(),
  },
});

class ResizeObserverMock {
  observe() {
    return undefined;
  }
  unobserve() {
    return undefined;
  }
  disconnect() {
    return undefined;
  }
}

if (typeof window.ResizeObserver === 'undefined') {
  Object.defineProperty(window, 'ResizeObserver', {
    value: ResizeObserverMock,
    configurable: true,
  });
}

class IntersectionObserverMock {
  constructor() {}
  observe() {
    return undefined;
  }
  unobserve() {
    return undefined;
  }
  disconnect() {
    return undefined;
  }
  takeRecords() {
    return [];
  }
}

if (typeof window.IntersectionObserver === 'undefined') {
  Object.defineProperty(window, 'IntersectionObserver', {
    value: IntersectionObserverMock,
    configurable: true,
  });
}

const resetMockUserState = () => {
  mockUserState.user = structuredClone(defaultUserState.user);
  mockUserState.loading = defaultUserState.loading;
  mockUserState.error = defaultUserState.error;
};

beforeEach(() => {
  resetMockUserState();
  mockSearchParamsStore.clear();
  mockLocalStorage.getItem.mockClear();
  mockLocalStorage.setItem.mockClear();
  mockLocalStorage.removeItem.mockClear();
  mockLocalStorage.clear.mockClear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  resetMockUserState();
});

vi.mock('@/shared/providers/firebase/provider', () => ({
  FirebaseProvider: ({ children }: { children: React.ReactNode }) => children,
  useFirebase: () => mockServices,
  useUser: () => mockUserState,
  useAuth: () => ({
    currentUser: mockUserState.user,
  }),
  useFirestore: () => mockServices.firestore,
  useFirebaseApp: () => mockServices.firebaseApp,
  __setMockUserState: (state: Partial<MockUserState>) => {
    if (state.user !== undefined) {
      mockUserState.user = state.user;
    }
    if (state.loading !== undefined) {
      mockUserState.loading = state.loading;
    }
    if (state.error !== undefined) {
      mockUserState.error = state.error;
    }
  },
}));

vi.mock('@/shared/providers/firebase', () => ({
  FirebaseClientProvider: ({ children }: { children: React.ReactNode }) => children,
  initializeFirebase: () => ({
    firebaseApp: mockServices.firebaseApp,
    auth: null,
    firestore: mockServices.firestore,
    storage: null,
    isConfigured: true,
  }),
  useUser: () => mockUserState,
  useAuth: () => ({
    currentUser: mockUserState.user,
  }),
  useFirebase: () => mockServices,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => ({
    get: (key: string) => mockSearchParamsStore.get(key) ?? null,
  }),
  useParams: () => ({
    planId: 'test-plan',
  }),
  usePathname: () => '/',
  redirect: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: () => ({
    get: (key: string) => {
      const value = mockSearchParamsStore.get(key);
      return value ? { value } : undefined;
    },
  }),
  headers: () => new Map(),
}));

vi.mock('next/script', () => ({
  __esModule: true,
  default: () => null,
}));

vi.mock('next/image', () => ({
  __esModule: true,
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) =>
    React.createElement('img', props),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('next/dynamic', () => ({
  __esModule: true,
  default: (loader: any) => {
    return React.lazy(() =>
      loader()
        .then((resolved: any) => {
          if (resolved && resolved.default) {
            return resolved;
          }
          return { default: resolved };
        })
        .catch((err: any) => {
          console.error('[next/dynamic mock error]:', err);
          throw err;
        })
    );
  },
}));
/* eslint-enable @typescript-eslint/no-explicit-any */

vi.mock('firebase/auth', () => {
  class MockGoogleAuthProvider {
    setCustomParameters = vi.fn();
    static credentialFromResult = vi.fn();
    static credentialFromError = vi.fn();
  }

  class MockAuthError extends Error {
    code?: string;
    constructor(message?: string, code?: string) {
      super(message);
      this.code = code;
      this.name = 'AuthError';
    }
  }

  return {
    getAuth: vi.fn(() => ({})),
    signOut: vi.fn().mockResolvedValue(undefined),
    signInAnonymously: vi.fn().mockResolvedValue({ user: { uid: 'anonymous-user' } }),
    signInWithPopup: vi.fn().mockResolvedValue({ user: { uid: 'popup-user' } }),
    signInWithRedirect: vi.fn().mockResolvedValue(undefined),
    linkWithPopup: vi.fn().mockResolvedValue({ user: { uid: 'linked-user' } }),
    linkWithRedirect: vi.fn().mockResolvedValue(undefined),
    signInWithCredential: vi.fn().mockResolvedValue({ user: { uid: 'credential-user' } }),
    getRedirectResult: vi.fn().mockResolvedValue(null),
    GoogleAuthProvider: MockGoogleAuthProvider,
    GoogleCredProvider: MockGoogleAuthProvider,
    AuthErrorCodes: {
      POPUP_CLOSED_BY_USER: 'auth/popup-closed-by-user',
      CREDENTIAL_ALREADY_IN_USE: 'auth/credential-already-in-use',
    },
    AuthError: MockAuthError,
    onAuthStateChanged: vi.fn(),
  };
});

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  doc: vi.fn(() => ({})),
  deleteDoc: vi.fn().mockResolvedValue(undefined),
  onSnapshot: vi.fn(() => vi.fn()),
  query: vi.fn(),
  limit: vi.fn(),
  orderBy: vi.fn(),
  where: vi.fn(),
  Timestamp: {
    now: vi.fn(() => ({ toDate: () => new Date() })),
  },
}));

vi.mock('@/shared/providers/firebase/firestore/use-collection', () => ({
  useCollection: () => ({
    data: [
      {
        name: 'Mock Spot',
        placeId: 'mock-spot',
        description: 'A delightful mock location.',
      },
    ],
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@/shared/providers/firebase/firestore/use-doc', () => ({
  useDocument: () => ({
    data: null,
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@/shared/providers/weather', () => ({
  useWeather: () => ({
    weather: null,
    location: 'Test City',
    setLocation: vi.fn(),
    isWeatherLoading: false,
    timeOfDay: 'day',
  }),
  WeatherProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/weather-display', () => ({
  __esModule: true,
  default: () => <div data-testid="weather-display" />,
}));

vi.mock('@/components/result-card', () => ({
  __esModule: true,
  default: ({ result }: { result: { name?: string } }) => (
    <div data-testid="result-card">{result?.name ?? 'Result Card'}</div>
  ),
}));

vi.mock('@/features/search/components/search-form', () => ({
  __esModule: true,
  default: ({ onSearch }: { onSearch: () => void }) => (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSearch();
      }}
      data-testid="search-form"
    >
      <button type="submit">Search</button>
    </form>
  ),
}));

vi.mock('@/components/plan-chat', () => ({
  __esModule: true,
  default: () => <div data-testid="plan-chat" />,
}));

vi.mock('@/components/ui/toaster', () => ({
  Toaster: () => null,
}));

vi.mock('@/features/search/hooks/use-search', () => ({
  useSearch: () => ({
    state: {
      bestResult: null,
      otherResults: [],
      isLoading: false,
      error: null,
      noResults: false,
      showSignInPrompt: false,
      showNewFeatureAlert: false,
    },
    handleSearch: vi.fn(),
    handleCopyError: vi.fn(),
    dismissNewFeatureAlert: vi.fn(),
  }),
}));

vi.mock('@/services/weather', () => ({
  getWeather: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/services/google-maps', () => ({
  searchGoogleMaps: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/ai/genkit', () => ({
  ai: {
    definePrompt: vi.fn().mockImplementation(() => vi.fn().mockResolvedValue({ output: { recommendations: [], events: [], plan: null, profile: null } })),
  },
}));

vi.mock('@/services/server/firestore', () => ({
  getBusinessProfileForUser: vi.fn().mockResolvedValue({
    name: 'Test Business',
    adCredits: 1000,
    photos: [],
  }),
  upsertBusinessProfile: vi.fn().mockResolvedValue(undefined),
  getSavedSpotsByUserId: vi.fn().mockResolvedValue([]),
  getAllPublicPlans: vi.fn().mockResolvedValue([
    {
      id: 'plan-1',
      publicTitle: 'Mock Public Plan',
      title: 'Mock Plan Title',
      summary: 'Mock plan summary',
      participants: [],
      maxAttendees: 10,
      proposer: {
        userId: 'user-1',
        userName: 'Planner',
        userPhotoURL: null,
      },
      activities: [],
      createdAt: new Date().toISOString(),
      location: 'Test City',
      idempotencyKey: 'key',
    },
  ]),
  getAllRecommendations: vi.fn().mockResolvedValue([
    {
      id: 'rec-1',
      placeName: 'Mock Place',
      placeAddress: '123 Main St',
      placeId: 'place-1',
      userName: 'Reviewer',
      userPhotoURL: null,
      createdAt: new Date().toISOString(),
      review: 'Great spot!',
      notes: 'Try the special.',
      photos: [],
      videos: [],
    },
  ]),
  joinPublicPlan: vi.fn().mockResolvedValue(undefined),
  getPublicPlanById: vi.fn().mockResolvedValue({
    id: 'plan-1',
    publicTitle: 'Mock Public Plan',
    title: 'Mock Plan Title',
    summary: 'Mock plan summary',
    participants: [],
    maxAttendees: 10,
    proposer: {
      userId: 'user-1',
      userName: 'Planner',
      userPhotoURL: null,
    },
    activities: [],
    createdAt: new Date().toISOString(),
    location: 'Test City',
    idempotencyKey: 'key',
    planDate: new Date().toISOString(),
  }),
  addChatMessageToPlan: vi.fn(),
  getUserProfile: vi.fn().mockResolvedValue({
    preferences: { hasSeenNewFeatureAlert_202407: false },
  }),
  getUserProfilesFromDb: vi.fn().mockResolvedValue([
    {
      uid: 'friend-1',
      displayName: 'Friend One',
      email: 'friend@example.com',
      photoURL: null,
    },
  ]),
  searchUsersByName: vi.fn().mockResolvedValue([
    {
      uid: 'friend-1',
      displayName: 'Friend One',
      email: 'friend@example.com',
      photoURL: null,
    },
  ]),
  getSavedPlans: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/app/profile/actions', async () => {
  const actual = await vi.importActual<typeof import('@/app/profile/actions')>('@/app/profile/actions');
  return {
    ...actual,
    generateUserProfile: vi.fn().mockResolvedValue({
      profile: {
        summary: 'Loves exploring local cafes and art galleries.',
        interests: ['Coffee', 'Art', 'Live Music'],
        demographic: 'Urban Explorer',
      },
    }),
  };
});

vi.mock('@/app/auth/server-actions', () => ({
  handleUserCreation: vi.fn().mockResolvedValue({ success: true }),
  updateUserPreferences: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/features/search/server/actions', () => ({
  findBestPlace: vi.fn().mockResolvedValue({ result: null, error: null }),
}));

vi.mock('@/app/group-planner/actions', () => ({
  searchUsers: vi.fn().mockResolvedValue([
    {
      uid: 'friend-1',
      displayName: 'Friend One',
      email: 'friend@example.com',
      photoURL: null,
      interests: ['Coffee'],
      summary: 'Friend summary',
      demographic: 'Friend Demo',
    },
  ]),
  generateGroupPlanAction: vi.fn().mockResolvedValue({
    plan: {
      title: 'Mock Group Plan',
      summary: 'Have fun with friends.',
      activities: [
        {
          time: '10:00 AM',
          description: 'Meet at the cafe.',
          establishment: 'Cafe Mock',
        },
      ],
    },
  }),
}));

vi.mock('@/app/pulse/actions', () => ({
  joinPublicPlan: vi.fn().mockResolvedValue({ success: true }),
  getAllPublicPlansAction: vi.fn().mockResolvedValue({ plans: [] }),
  getPulseAction: vi.fn().mockResolvedValue({ posts: [] }),
  getLocalPulseAction: vi.fn().mockResolvedValue({ posts: [] }),
  getPostsByCityAction: vi.fn().mockResolvedValue({ posts: [] }),
  getActorPostsAction: vi.fn().mockResolvedValue({ posts: [] }),
  getTrendingPostsAction: vi.fn().mockResolvedValue({ posts: [] }),
  searchPostsAction: vi.fn().mockResolvedValue({ posts: [] }),
  createPostAction: vi.fn().mockResolvedValue({ success: true }),
  updatePostAction: vi.fn().mockResolvedValue({ success: true }),
  deletePostAction: vi.fn().mockResolvedValue({ success: true }),
  votePostAction: vi.fn().mockResolvedValue({ success: true }),
  repostPostAction: vi.fn().mockResolvedValue({ success: true }),
  addCommentAction: vi.fn().mockResolvedValue({ success: true, comment: {} }),
  updateCommentAction: vi.fn().mockResolvedValue({ success: true }),
  deleteCommentAction: vi.fn().mockResolvedValue({ success: true }),
  getCommentsAction: vi.fn().mockResolvedValue({ comments: [] }),
  likePostAction: vi.fn().mockResolvedValue({ success: true }),
  followAction: vi.fn().mockResolvedValue({ success: true }),
  unfollowAction: vi.fn().mockResolvedValue({ success: true }),
  isFollowingAction: vi.fn().mockResolvedValue({ isFollowing: false }),
  getFollowersAction: vi.fn().mockResolvedValue({ followers: [] }),
  getFollowingAction: vi.fn().mockResolvedValue({ following: [] }),
  getPublicEventsAction: vi.fn().mockResolvedValue({ events: [] }),
  getFeaturedEventsAction: vi.fn().mockResolvedValue({ events: [] }),
  seedMockEventsAction: vi.fn().mockResolvedValue({ success: true }),
  createEventFeatureCheckoutAction: vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/mock' }),
  getTribesAction: vi.fn().mockResolvedValue({ tribes: [] }),
  getUserTribesAction: vi.fn().mockResolvedValue({ tribes: [] }),
  getSponsoredTribesAction: vi.fn().mockResolvedValue({ tribes: [] }),
  createTribeAction: vi.fn().mockResolvedValue({ tribe: { id: 'c1', name: 'Test Tribe', memberCount: 1 } }),
  joinTribeAction: vi.fn().mockResolvedValue({ success: true }),
  leaveTribeAction: vi.fn().mockResolvedValue({ success: true }),
  isTribeMemberAction: vi.fn().mockResolvedValue({ isMember: false }),
  createTribeSponsorshipCheckoutAction: vi.fn().mockResolvedValue({ url: 'https://checkout.stripe.com/mock' }),
  getOrCreateDmThreadAction: vi.fn().mockResolvedValue({ thread: { id: 'thread-1' } }),
  createGroupThreadAction: vi.fn().mockResolvedValue({ thread: { id: 'group-1' } }),
  sendMessageAction: vi.fn().mockResolvedValue({ message: { id: 'msg-1' } }),
  getMessagesAction: vi.fn().mockResolvedValue({ messages: [] }),
  getUserThreadsAction: vi.fn().mockResolvedValue({ threads: [] }),
  getThreadsAction: vi.fn().mockResolvedValue({ threads: [] }),
  getTribeThreadAction: vi.fn().mockResolvedValue({ thread: { id: 'tribe-thread-1' } }),
  getNotificationsAction: vi.fn().mockResolvedValue({ notifications: [] }),
  markNotificationAsReadAction: vi.fn().mockResolvedValue({ success: true }),
  markAllNotificationsAsReadAction: vi.fn().mockResolvedValue({ success: true }),
  getUnreadNotificationCountAction: vi.fn().mockResolvedValue({ count: 0 }),
  searchUsersAction: vi.fn().mockResolvedValue({ users: [] }),
  searchPlacesAction: vi.fn().mockResolvedValue({ results: [] }),
}));

vi.mock('@/app/plan/[planId]/actions', () => ({
  getPlanDetails: vi.fn().mockResolvedValue({
    plan: {
      id: 'plan-1',
      publicTitle: 'Mock Plan',
      title: 'Mock Plan Title',
      summary: 'Mock plan summary',
      participants: [],
      maxAttendees: 5,
      proposer: {
        userId: 'user-1',
        userName: 'Planner',
        userPhotoURL: null,
      },
      activities: [],
      createdAt: new Date().toISOString(),
    },
  }),
  joinPublicPlan: vi.fn().mockResolvedValue({ success: true }),
  recordPlanViewAction: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/app/ai-concierge/actions', () => ({
  generateInterestRecommendations: vi.fn().mockResolvedValue({
    recommendations: [
      {
        category: 'Food & Drink',
        suggestion: 'Visit Mock Bistro',
        reason: 'You love cozy dining experiences.',
      },
    ],
  }),
}));

vi.mock('@/features/planner/server/actions', () => ({
  generateDailyPlan: vi.fn().mockResolvedValue({
    plan: {
      title: 'Mock Daily Plan',
      summary: 'Enjoy a mock day around town.',
      activities: [
        {
          time: '09:00 AM',
          description: 'Start with coffee at Mock Cafe.',
          establishment: 'Mock Cafe',
        },
      ],
    },
  }),
  createCalendarEvent: vi.fn().mockResolvedValue({
    event: 'BEGIN:VCALENDAR\nEND:VCALENDAR',
  }),
  proposePublicPlanAction: vi.fn().mockResolvedValue({
    planId: 'plan-123',
  }),
  getPrefillData: vi.fn().mockResolvedValue({
    location: 'Test City',
  }),
}));

vi.mock('@/app/conditional-planner/actions', () => ({
  createPlanIdeasAction: vi.fn().mockResolvedValue({
    output: {
      planIdeas: [
        {
          title: 'Mock Conditional Plan',
          description: 'Wait for sunny skies.',
          activities: ['Visit the park', 'Grab ice cream'],
          suggestedDate: 'Next sunny weekend',
        },
      ],
    },
  }),
  savePlanAction: vi.fn().mockResolvedValue({
    planId: 'saved-plan-1',
  }),
}));

vi.mock('@/app/locality/actions', () => ({
  getRelevantDeals: vi.fn().mockResolvedValue({
    deals: [
      {
        id: 'deal-1',
        name: 'Mock Bakery',
        address: '1 Mock Way',
        promotions: 'Buy one get one free.',
        endOfDayDeals: '',
      },
    ],
  }),
}));

vi.mock('@/features/events/server/actions', () => ({
  getEventRecommendations: vi.fn().mockResolvedValue({
    recommendations: [
      {
        title: 'Mock Event',
        description: 'A fun mock event.',
        category: 'Music',
        date: '2024-12-31',
        venue: 'Mock Hall',
        reason: 'You enjoy live music.',
      },
    ],
  }),
}));

vi.mock('@/lib/firebase', () => ({
  uploadFile: vi.fn().mockResolvedValue('https://example.com/mock-file.jpg'),
}));

vi.mock('@/lib/firebase-server', () => ({
  getAdminAuth: vi.fn().mockResolvedValue({
    verifySessionCookie: vi.fn().mockResolvedValue({ uid: 'admin-user' }),
    verifyIdToken: vi.fn().mockImplementation((token: string) => Promise.resolve({ uid: token, email: 'test@example.com' })),
  }),
  getAdminFirestore: vi.fn().mockResolvedValue({
    collection: vi.fn(() => ({
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
      doc: vi.fn(() => ({ update: vi.fn(), get: vi.fn().mockResolvedValue({ exists: false }) })),
      add: vi.fn().mockResolvedValue({ id: 'mock-id' }),
    })),
    batch: vi.fn(() => ({ set: vi.fn(), commit: vi.fn().mockResolvedValue(undefined) })),
    runTransaction: vi.fn(async (cb) => {
      const transaction = {
        get: vi.fn().mockResolvedValue({ exists: false, data: () => ({}) }),
        set: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      };
      return cb(transaction);
    }),
  }),
  getAdminStorage: vi.fn(),
}));

vi.mock('@/lib/server-auth', () => ({
  assertUser: vi.fn().mockResolvedValue({ uid: 'test-user', email: 'test@example.com' }),
  assertActorAccess: vi.fn().mockImplementation(async (idToken: string, actorId: string, actorType?: 'USER' | 'BUSINESS') => {
    if (!actorId) {
      throw new Error('Expected actor ID must be provided.');
    }

    if (actorType !== 'BUSINESS' && idToken !== actorId && idToken !== 'mock-token') {
      throw new Error('Unauthorized access attempt.');
    }

    return { uid: idToken, email: 'test@example.com' };
  }),
  verifyIdToken: vi.fn().mockImplementation((token: string) => Promise.resolve({ uid: token, email: 'test@example.com' })),
}));


