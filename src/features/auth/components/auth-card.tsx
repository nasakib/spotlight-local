'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import {
  AuthErrorCodes,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  linkWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Icons } from '@/components/icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Info } from 'lucide-react';
import { useToast } from '@/shared/hooks/use-toast';
import { useAuth, useUser } from '@/shared/providers/firebase';
import { evaluatePasswordPolicy, isPasswordPolicySatisfied } from '@/shared/utils/password-security';
import { getSafeRedirect } from '@/shared/utils/safe-redirect';
import {
  checkBreachedPasswordAction,
  handleUserCreation,
  prepareEmailPasswordSignup,
} from '@/app/auth/server-actions';

type Mode = 'signin' | 'signup';

interface AuthCardProps {
  mode: Mode;
}

const COPY: Record<Mode, {
  title: string;
  description: string;
  guestTitle: string;
  guestBody: string;
  emailLabel: string;
  primaryCta: string;
  primaryBusyCta: string;
  googleCta: string;
  switchPrompt: string;
  switchCta: string;
  switchHref: Mode;
  footer: string;
}> = {
  signin: {
    title: 'Welcome Back',
    description: 'Use Google or your email to pick up where you left off.',
    guestTitle: 'Upgrade your session',
    guestBody: 'Sign in to keep your discoveries and plans for next time.',
    emailLabel: 'Email Sign-in',
    primaryCta: 'Sign in with Email',
    primaryBusyCta: 'Signing in…',
    googleCta: 'Sign in with Google',
    switchPrompt: 'New here?',
    switchCta: 'Create an Account',
    switchHref: 'signup',
    footer: 'By continuing, you agree to our Terms of Service.',
  },
  signup: {
    title: 'Join the Tribe',
    description: 'Start with Google or email. You can polish your profile after.',
    guestTitle: 'Preserve your progress',
    guestBody: 'Converting your guest session keeps your saved spots and plans.',
    emailLabel: 'Email Sign-up',
    primaryCta: 'Create Account',
    primaryBusyCta: 'Creating account…',
    googleCta: 'Sign up with Google',
    switchPrompt: 'Have an account?',
    switchCta: 'Sign In Instead',
    switchHref: 'signin',
    footer: 'By signing up, you agree to our Terms of Service.',
  },
};

function getErrorCode(error: unknown): string {
  return error instanceof Error && 'code' in error ? String((error as { code: string }).code) : '';
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  [AuthErrorCodes.POPUP_CLOSED_BY_USER]: 'The popup was closed before completion.',
  'auth/popup-blocked': 'Popups are blocked. Switching to full-page sign-in.',
  'auth/unauthorized-domain': 'This domain is not authorized for sign-in. Add it in Firebase Auth to continue.',
  'auth/operation-not-allowed': 'Google sign-in is disabled for this project.',
  'auth/internal-error': 'An internal authentication error occurred. Check your Firebase config.',
  'auth/invalid-api-key': 'The Firebase API key is invalid. Check your environment variables.',
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/user-not-found': 'No account found for that email.',
  'auth/too-many-requests': 'Too many attempts. Please try again later.',
  'auth/email-already-in-use': 'That email is already in use. Please sign in instead.',
  'auth/invalid-email': 'Please enter a valid email address.',
};

export function AuthCard({ mode }: AuthCardProps) {
  const copy = COPY[mode];
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const auth = useAuth();
  const { user, loading: isUserLoading } = useUser();

  const redirectUrl = getSafeRedirect(
    searchParams?.get('redirect'),
    mode === 'signup' ? '/get-started' : user?.isAnonymous ? '/get-started' : '/pulse'
  );

  // Form state — used by both modes (signup uses extra fields).
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [username, setUsername] = useState('');

  const [isGoogleBusy, setIsGoogleBusy] = useState(false);
  const [isEmailBusy, setIsEmailBusy] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  const [breachState, setBreachState] = useState<{ checking: boolean; breached: boolean; count: number }>({
    checking: false,
    breached: false,
    count: 0,
  });
  const passwordPolicy = useMemo(() => evaluatePasswordPolicy(password), [password]);

  // Prefill email from query (used by signup → signin handoff).
  useEffect(() => {
    const prefilled = searchParams?.get('email');
    if (prefilled) setEmail(prefilled);
  }, [searchParams]);

  // Redirect if already signed in (non-anonymous).
  useEffect(() => {
    if (!isUserLoading && user && !user.isAnonymous) {
      router.replace(redirectUrl);
    }
  }, [user, isUserLoading, router, redirectUrl]);



  // Debounced HIBP breach check during signup.
  useEffect(() => {
    if (mode !== 'signup') return;
    let cancelled = false;
    if (!password || password.length < 8) {
      setBreachState({ checking: false, breached: false, count: 0 });
      return;
    }
    setBreachState((prev) => ({ ...prev, checking: true }));
    const timer = window.setTimeout(async () => {
      const result = await checkBreachedPasswordAction(password);
      if (cancelled) return;
      if (result.success) {
        setBreachState({ checking: false, breached: !!result.breached, count: result.count ?? 0 });
      } else {
        setBreachState({ checking: false, breached: false, count: 0 });
      }
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [password, mode]);

  const completeSignIn = useCallback(async (finalUser: User) => {
    await handleUserCreation({
      uid: finalUser.uid,
      displayName: finalUser.displayName,
      email: finalUser.email,
      photoURL: finalUser.photoURL,
      isAnonymous: finalUser.isAnonymous,
      emailVerified: finalUser.emailVerified,
    });
    const finalUrl = getSafeRedirect(searchParams?.get('redirect'), mode === 'signup' ? '/get-started' : '/pulse');
    window.location.href = finalUrl;
  }, [mode, searchParams]);

  // Finish a Google sign-in that came back from signInWithRedirect (popup blocked).
  useEffect(() => {
    if (!auth) return;
    let cancelled = false;
    getRedirectResult(auth)
      .then(async (result) => {
        if (cancelled || !result?.user) return;
        setIsGoogleBusy(true);
        try {
          await completeSignIn(result.user);
        } catch (error) {
          const code = getErrorCode(error);
          toast({
            title: mode === 'signup' ? 'Sign-up Error' : 'Sign-in Error',
            description: AUTH_ERROR_MESSAGES[code] ?? 'Could not finish signing in with Google.',
            variant: 'destructive',
          });
        } finally {
          setIsGoogleBusy(false);
        }
      })
      .catch(() => {
        // Nothing pending, or the redirect was cancelled.
      });
    return () => {
      cancelled = true;
    };
  }, [auth, completeSignIn, mode, toast]);

  const performGoogle = useCallback(async () => {
    if (!auth) {
      toast({ title: 'Authentication service not ready. Please try again.', variant: 'destructive' });
      return;
    }
    setIsGoogleBusy(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    // Only attempt to LINK an anonymous guest into a Google identity on the
    // signup screen. On the signin screen we always sign in as the existing
    // Google user, which is what users expect.
    const shouldLinkAnon = mode === 'signup' && !!auth.currentUser?.isAnonymous;

    try {
      let result;
      // We must fire popup *immediately* to avoid Safari blocking it. 
      // Do not use `await` before calling the popup function.
      if (shouldLinkAnon && auth.currentUser) {
        try {
          result = await linkWithPopup(auth.currentUser, provider);
        } catch (linkError: unknown) {
          const linkCode = getErrorCode(linkError);
          if (
            linkCode === AuthErrorCodes.CREDENTIAL_ALREADY_IN_USE ||
            linkCode === 'auth/email-already-in-use' ||
            linkCode === 'auth/account-exists-with-different-credential'
          ) {
            // The user already has an account. Log them into it seamlessly without a new popup.
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const credential = GoogleAuthProvider.credentialFromError(linkError as any);
            if (credential) {
              result = await signInWithCredential(auth, credential);
            } else {
              // Fallback if credential wasn't extracted
              toast({ title: 'Account exists', description: 'Please tap Google again to sign in.', variant: 'destructive' });
              return;
            }
          } else {
            throw linkError;
          }
        }
      } else {
        result = await signInWithPopup(auth, provider);
      }
      
      toast({ title: mode === 'signup' ? 'Account Created!' : 'Signed In Successfully!' });
      await completeSignIn(result.user);
    } catch (error: unknown) {
      const code = getErrorCode(error);
      if (code === AuthErrorCodes.POPUP_CLOSED_BY_USER) {
        return; // User intentionally closed it
      } else if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported'
      ) {
        // Popups are unreliable in in-app browsers and some Safari builds.
        // Fall back to a full-page redirect and finish in the effect above.
        toast({
          title: 'Continuing with Google',
          description: 'Your browser blocked the popup, so we are redirecting instead.',
        });
        await signInWithRedirect(auth, provider);
      } else {
        toast({
          title: mode === 'signup' ? 'Sign-up Error' : 'Sign-in Error',
          description: AUTH_ERROR_MESSAGES[code] ?? 'Something went wrong. Please try again.',
          variant: 'destructive',
        });
      }
    } finally {
      setIsGoogleBusy(false);
    }
  }, [auth, mode, searchParams, toast]);

  const performEmailSignIn = useCallback(async () => {
    if (!auth) return;
    if (!email || !password) {
      toast({ title: 'Missing Credentials', description: 'Please enter email and password.', variant: 'destructive' });
      return;
    }
    setIsEmailBusy(true);
    try {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!result.user.emailVerified) {
        await sendEmailVerification(result.user, {
          url: `${window.location.origin}/signin`,
          handleCodeInApp: true,
        });
        toast({
          title: 'Email Not Verified',
          description: 'Please verify your email first. A new verification email was sent.',
          variant: 'destructive',
        });
        return;
      }
      await handleUserCreation({
        uid: result.user.uid,
        displayName: result.user.displayName,
        email: result.user.email,
        photoURL: result.user.photoURL,
        isAnonymous: result.user.isAnonymous,
        emailVerified: result.user.emailVerified,
      });
      toast({ title: 'Signed In Successfully!' });
      const finalUrl = getSafeRedirect(searchParams?.get('redirect'), '/pulse');
      window.location.href = finalUrl;
    } catch (error: unknown) {
      const code = getErrorCode(error);
      toast({
        title: 'Sign-in Error',
        description: AUTH_ERROR_MESSAGES[code] ?? 'Failed to sign in. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsEmailBusy(false);
    }
  }, [auth, email, password, searchParams, toast]);

  const performEmailSignUp = useCallback(async () => {
    if (!auth) return;
    if (!isPasswordPolicySatisfied(password)) {
      toast({ title: 'Weak Password', description: 'Use a stronger password that satisfies all required checks.', variant: 'destructive' });
      return;
    }
    if (breachState.breached) {
      toast({ title: 'Compromised Password', description: 'This password appears in known breaches. Choose another.', variant: 'destructive' });
      return;
    }
    if (password !== confirmPassword) {
      toast({ title: 'Password Mismatch', description: 'Passwords must match.', variant: 'destructive' });
      return;
    }
    setIsEmailBusy(true);
    try {
      const prep = await prepareEmailPasswordSignup({ username, email });
      if (!prep.success || !prep.normalizedEmail || !prep.normalizedUsername) {
        throw new Error(prep.error || 'Unable to validate signup details.');
      }
      const cred = await createUserWithEmailAndPassword(auth, prep.normalizedEmail, password);
      await updateProfile(cred.user, { displayName: prep.normalizedUsername });
      await sendEmailVerification(cred.user, {
        url: `${window.location.origin}/signin`,
        handleCodeInApp: true,
      });
      await handleUserCreation({
        uid: cred.user.uid,
        displayName: prep.normalizedUsername,
        email: prep.normalizedEmail,
        photoURL: cred.user.photoURL,
        isAnonymous: cred.user.isAnonymous,
        emailVerified: cred.user.emailVerified,
      });
      await signOut(auth);
      toast({
        title: 'Account Created',
        description: 'Verification email sent. Verify, then sign in.',
      });
      router.push(`/signin?email=${encodeURIComponent(prep.normalizedEmail)}&redirect=${encodeURIComponent('/get-started')}`);
    } catch (error: unknown) {
      const code = getErrorCode(error);
      const message = AUTH_ERROR_MESSAGES[code] ?? (error instanceof Error ? error.message : 'Could not create account right now.');
      toast({ title: 'Sign-up Error', description: message, variant: 'destructive' });
    } finally {
      setIsEmailBusy(false);
    }
  }, [auth, breachState.breached, confirmPassword, email, password, router, toast, username]);

  const handleForgotPassword = useCallback(async () => {
    if (!auth) return;
    if (!email) {
      toast({ title: 'Enter your email', description: 'Type your email above, then tap "Forgot password?".', variant: 'destructive' });
      return;
    }
    setIsResettingPassword(true);
    try {
      await sendPasswordResetEmail(auth, email.trim(), {
        url: `${window.location.origin}/signin`,
        handleCodeInApp: false,
      });
      toast({ title: 'Password reset sent', description: 'Check your inbox for a reset link.' });
    } catch (error: unknown) {
      const code = getErrorCode(error);
      toast({
        title: 'Reset failed',
        description: AUTH_ERROR_MESSAGES[code] ?? 'Could not send reset email. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsResettingPassword(false);
    }
  }, [auth, email, toast]);

  if (isUserLoading || (user && !user.isAnonymous)) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Icons.spinner className="h-10 w-10" />
      </div>
    );
  }

  const switchQuery = searchParams?.toString();
  const switchHref = `/${copy.switchHref}${switchQuery ? `?${switchQuery}` : ''}`;

  const handleEmailSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isEmailBusy) return;
    if (mode === 'signup') {
      void performEmailSignUp();
    } else {
      void performEmailSignIn();
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="absolute top-6 left-4 sm:left-6">
        <Button variant="ghost" asChild className="rounded-full text-muted-foreground hover:text-foreground">
          <Link href="/">&larr; Home</Link>
        </Button>
      </div>

      {user?.isAnonymous && (
        <Alert className="max-w-md mb-6 rounded-3xl border border-primary/30 bg-primary/5 animate-fade-in-down shadow-sm">
          <Info className="h-5 w-5 text-primary" />
          <AlertTitle className="font-bold text-primary">{copy.guestTitle}</AlertTitle>
          <AlertDescription className="text-muted-foreground">{copy.guestBody}</AlertDescription>
        </Alert>
      )}

      <Card className="w-full max-w-md rounded-3xl border-border/40 bg-background shadow-2xl shadow-black/10 animate-fade-in-up overflow-hidden">
        <CardHeader className="text-center pb-6 pt-8 sm:pt-10">
          <div className="bg-primary/5 mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl border border-primary/15 shadow-inner">
            <Image src="/icon.svg" alt="sL" width={48} height={48} className="h-10 w-10 text-primary" />
          </div>
          <CardTitle className="text-3xl font-black tracking-tight text-foreground sm:text-[2.25rem]">
            {copy.title}
          </CardTitle>
          <CardDescription className="mt-2 px-2 text-base text-muted-foreground">
            {copy.description}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 px-6 sm:px-8">
          {/* Email block */}
          <form
            onSubmit={handleEmailSubmit}
            className="space-y-4 rounded-2xl border border-border/60 bg-muted/40 p-4"
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              {copy.emailLabel}
            </p>

            {mode === 'signup' && (
              <div className="space-y-1.5">
                <Label htmlFor="auth-username">Username</Label>
                <Input
                  id="auth-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="your_name"
                  autoCapitalize="none"
                  autoCorrect="off"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoCapitalize="none"
                autoCorrect="off"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 12 characters' : 'Your password'}
              />

              {mode === 'signup' && (
                <div className="space-y-2 rounded-2xl border border-border/60 bg-background p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Strength: {passwordPolicy.label}</span>
                    <span>{passwordPolicy.score}/5</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted">
                    <div
                      className="h-1.5 rounded-full bg-primary transition-all"
                      style={{ width: `${(passwordPolicy.score / 5) * 100}%` }}
                    />
                  </div>
                  <ul className="space-y-1 text-muted-foreground">
                    <li className={passwordPolicy.criteria.minLength ? 'text-green-600' : ''}>At least 12 characters</li>
                    <li className={passwordPolicy.criteria.uppercase ? 'text-green-600' : ''}>Contains uppercase</li>
                    <li className={passwordPolicy.criteria.lowercase ? 'text-green-600' : ''}>Contains lowercase</li>
                    <li className={passwordPolicy.criteria.number ? 'text-green-600' : ''}>Contains number</li>
                    <li className={passwordPolicy.criteria.special ? 'text-green-600' : ''}>Contains symbol</li>
                    <li className={passwordPolicy.criteria.noSpaces ? 'text-green-600' : ''}>No spaces</li>
                  </ul>
                  {breachState.checking && (
                    <p className="text-muted-foreground">Checking known breach databases…</p>
                  )}
                  {!breachState.checking && breachState.breached && (
                    <p className="text-destructive">
                      This password has appeared in {breachState.count} breaches. Choose another.
                    </p>
                  )}
                  {!breachState.checking && !breachState.breached && password.length >= 8 && (
                    <p className="text-green-600">No breach match found.</p>
                  )}
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <div className="space-y-1.5">
                <Label htmlFor="auth-confirm">Confirm Password</Label>
                <Input
                  id="auth-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                />
              </div>
            )}

            <Button
              type="submit"
              disabled={isEmailBusy || (mode === 'signup' && breachState.checking)}
              className="h-12 w-full rounded-2xl text-base font-bold"
            >
              {isEmailBusy ? <Icons.spinner /> : copy.primaryCta}
            </Button>

            {mode === 'signin' && (
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={isResettingPassword}
                className="rounded-full self-start px-1 text-xs font-semibold text-primary transition-colors hover:text-primary/80 disabled:opacity-50"
              >
                {isResettingPassword ? 'Sending reset email…' : 'Forgot password?'}
              </button>
            )}
          </form>

          {/* Google */}
          <Button
            onClick={performGoogle}
            disabled={isGoogleBusy || isUserLoading}
            variant="outline"
            className="group h-12 w-full rounded-2xl border-border/60 font-bold shadow-sm transition-all hover:border-primary/30 hover:bg-primary/5"
          >
            {isGoogleBusy ? (
              <Icons.spinner />
            ) : (
              <>
                <Icons.google className="mr-3 h-5 w-5 transition-transform group-hover:scale-110" />
                {copy.googleCta}
              </>
            )}
          </Button>

          {/* Switch mode */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border/40" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 font-bold tracking-[0.18em] text-muted-foreground/60">
                {copy.switchPrompt}
              </span>
            </div>
          </div>
          <Button
            asChild
            variant="secondary"
            className="h-12 w-full rounded-2xl font-bold transition-all hover:bg-secondary/80"
          >
            <Link href={switchHref}>{copy.switchCta}</Link>
          </Button>
        </CardContent>

        <CardFooter className="justify-center pb-8 pt-2 text-xs">
          <p className="px-6 text-center leading-relaxed text-muted-foreground/60">{copy.footer}</p>
        </CardFooter>
      </Card>
    </main>
  );
}

