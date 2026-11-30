'use client';

import { useState, useEffect } from 'react';
import { useUser, useAuth } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, ShieldCheck, UserCheck, FingerprintPattern as Fingerprint, Loader2, Shield } from 'lucide-react';
import { requestVerificationAction, getAuthTier, syncVerificationTierAction } from './actions';
import { useToast } from '@/shared/hooks/use-toast';
import { cn } from '@/shared/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhoneAuthProvider, RecaptchaVerifier, linkWithCredential } from 'firebase/auth';

const TIERS = [
  {
    level: 0,
    name: 'Guest',
    description: 'Unauthenticated or newly registered account.',
    requirements: ['None'],
    benefits: ['View public pulse', 'Search spots'],
    color: 'bg-muted text-muted-foreground',
  },
  {
    level: 1,
    name: 'Basic',
    description: 'Email verified member of the tribe.',
    requirements: ['Verify Email Address'],
    benefits: ['Post to pulse', 'Join tribes', 'Save spots'],
    color: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  },
  {
    level: 2,
    name: 'Verified',
    description: 'Identity confirmed via phone or social linkage.',
    requirements: ['Link Phone Number', 'Connect Social Account'],
    benefits: ['Higher visibility in search', 'Create tribes', 'Message others'],
    color: 'bg-green-500/10 text-green-500 border-green-500/20',
  },
  {
    level: 3,
    name: 'Fully Verified',
    description: 'Highest level of trust. Spotlight Local badge.',
    requirements: ['Government ID Check', 'SSN Verification', 'Background Audit'],
    benefits: ['Spotlight Local Badge on profile', 'Top-tier trust status', 'Priority support', 'Exclusive events'],
    color: 'bg-primary text-primary-foreground',
  },
];

/**
 * Verification page content — extracted for lazy loading via next/dynamic.
 * Uses RecaptchaVerifier which requires browser APIs (ssr: false).
 */
export default function VerificationContent() {
  const { user, loading: userLoading } = useUser();
  const auth = useAuth();
  const [currentTier, setCurrentTier] = useState<number | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifyingPhone, setIsVerifyingPhone] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const rawPhoneTestToken = process.env.NEXT_PUBLIC_FIREBASE_PHONE_TEST_TOKEN || '';
  const testToken = rawPhoneTestToken.replace(/^Here is the testing token:\s*/i, '').trim();
  const allowPhoneTestMode = process.env.NODE_ENV !== 'production' && !!testToken;

  useEffect(() => {
    if (!userLoading && !user) {
      router.push('/signin?redirect=/verification');
    }
  }, [user, userLoading, router]);

  useEffect(() => {
    if (user) {
      getAuthTier(user.uid).then((res) => {
        setCurrentTier(res.tier);
        setVerificationStatus(res.status);
      });
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const sync = async () => {
      const phoneVerified = !!user.phoneNumber;
      const emailVerified = !!user.emailVerified;
      const res = await syncVerificationTierAction(user.uid, { phoneVerified, emailVerified });
      if (res.success && typeof res.tier === 'number') {
        setCurrentTier(res.tier);
      }
    };
    void sync();
  }, [user]);

  useEffect(() => {
    if (typeof window === 'undefined' || !allowPhoneTestMode) return;
    (window as Window & { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = testToken;
  }, [allowPhoneTestMode, testToken]);

  const handleRequestVerification = async (targetTier: number) => {
    if (!user) return;
    if (targetTier !== 3) return;

    setIsUpgrading(true);
    
    const res = await requestVerificationAction(user.uid, targetTier);
    if (res.success) {
      setVerificationStatus(`pending_level_${targetTier}`);
      toast({
        title: 'Verification Requested!',
        description: 'We will review your application and get back to you shortly.',
      });
    } else {
      toast({
        title: 'Request Failed',
        description: res.error,
        variant: 'destructive',
      });
    }
    setIsUpgrading(false);
  };

  const handleSendPhoneCode = async () => {
    if (!auth || !user) return;
    if (!phoneNumber.trim()) {
      toast({ title: 'Phone number required', description: 'Enter a valid phone number in E.164 format.', variant: 'destructive' });
      return;
    }

    setIsSendingCode(true);
    try {
      auth.settings.appVerificationDisabledForTesting = allowPhoneTestMode;
      const verifier = new RecaptchaVerifier(auth, 'phone-recaptcha-container', {
        size: 'invisible',
      });

      const provider = new PhoneAuthProvider(auth);
      const id = await provider.verifyPhoneNumber(phoneNumber.trim(), verifier);
      setVerificationId(id);
      toast({ title: 'Code sent', description: 'Enter the SMS verification code to continue.' });
    } catch (error) {
      console.error('Failed to send phone verification code:', error);
      toast({ title: 'Phone verification failed', description: 'Could not send verification code.', variant: 'destructive' });
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleVerifyPhoneCode = async () => {
    if (!auth || !user || !verificationId || !verificationCode.trim()) return;
    setIsVerifyingPhone(true);
    try {
      const credential = PhoneAuthProvider.credential(verificationId, verificationCode.trim());
      await linkWithCredential(user, credential);
      const res = await syncVerificationTierAction(user.uid, {
        phoneVerified: true,
        emailVerified: !!user.emailVerified,
      });
      if (res.success && typeof res.tier === 'number') {
        setCurrentTier(res.tier);
      }
      toast({ title: 'Phone verified', description: 'Your phone is now linked and prioritized for verification status.' });
      setVerificationCode('');
      setVerificationId(null);
    } catch (error) {
      console.error('Failed to verify phone code:', error);
      toast({ title: 'Invalid verification code', description: 'Please check your code and try again.', variant: 'destructive' });
    } finally {
      setIsVerifyingPhone(false);
    }
  };

  if (userLoading || currentTier === null) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground font-medium">Loading verification status...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <header className="text-center mb-12">
        <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-primary/10 mb-4">
          <ShieldCheck className="h-10 w-10 text-primary" />
        </div>
        <h1 className="text-4xl font-black tracking-tight mb-3">Verification Center</h1>
        <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
          Elevate your status on Spotlight Local to unlock new features and build trust within the tribe.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
        <Card className="border-2 border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-primary" />
              Current Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <div className={cn("h-16 w-16 rounded-2xl flex items-center justify-center text-2xl font-black", TIERS[currentTier].color)}>
                {currentTier === 3 ? 'Spotlight Local' : currentTier}
              </div>
              <div>
                <h3 className="text-xl font-bold">{TIERS[currentTier].name}</h3>
                <p className="text-muted-foreground text-sm">{TIERS[currentTier].description}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Why Verify?
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>• Verified users are 5x more likely to be followed.</p>
            <p>• Protect the tribe from spam and bad actors.</p>
            <p>• Gain access to premium moderation and safety tools.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Phone Verification (Priority)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="phone-number">Phone Number</Label>
              <Input
                id="phone-number"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+14155550123"
                disabled={!!user?.phoneNumber}
              />
            </div>
            {user?.phoneNumber ? (
              <Badge className="bg-green-500/10 text-green-600 border border-green-500/20">Verified: {user.phoneNumber}</Badge>
            ) : (
              <Button onClick={handleSendPhoneCode} disabled={isSendingCode} className="w-full">
                {isSendingCode ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send Code'}
              </Button>
            )}
            {verificationId && !user?.phoneNumber && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="phone-code">Verification Code</Label>
                  <Input
                    id="phone-code"
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value)}
                    placeholder="123456"
                  />
                </div>
                <Button onClick={handleVerifyPhoneCode} disabled={isVerifyingPhone} className="w-full">
                  {isVerifyingPhone ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify Phone'}
                </Button>
              </>
            )}
            <div id="phone-recaptcha-container" />
            <p className="text-xs text-muted-foreground">
              Phone verification is prioritized over email for trust level assignment.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <h2 className="text-2xl font-bold px-1">Available Levels</h2>
        <div className="grid grid-cols-1 gap-4">
          {TIERS.map((tier) => (
            <Card key={tier.level} className={cn(
              "transition-all duration-300",
              currentTier === tier.level ? "ring-2 ring-primary bg-primary/5" : "hover:border-primary/50",
              currentTier > tier.level ? "opacity-75" : ""
            )}>
              <div className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className={cn("h-12 w-12 shrink-0 rounded-xl flex items-center justify-center font-black", tier.color)}>
                    {tier.level === 3 ? 'Spotlight Local' : tier.level}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold">{tier.name}</h3>
                      {currentTier === tier.level && <Badge className="bg-primary text-primary-foreground">Active</Badge>}
                      {currentTier > tier.level && <CheckCircle2 className="h-5 w-5 text-green-500" />}
                    </div>
                    <p className="text-muted-foreground text-sm">{tier.description}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 md:justify-end flex-1">
                  {tier.benefits.map((benefit, i) => (
                    <Badge key={i} variant="outline" className="bg-background text-[10px] uppercase tracking-wider font-bold">
                      {benefit}
                    </Badge>
                  ))}
                </div>

                <div className="w-full md:w-auto">
                  {currentTier === tier.level ? (
                    <Button disabled variant="outline" className="w-full md:w-32">
                      Current Level
                    </Button>
                  ) : currentTier > tier.level ? (
                    <Button disabled variant="ghost" className="w-full md:w-32 text-green-500">
                      Completed
                    </Button>
                  ) : tier.level === 1 ? (
                    <Button 
                      disabled
                      className="w-full md:w-40 font-bold"
                    >
                      Verify Email
                    </Button>
                  ) : tier.level === 2 ? (
                    <Button 
                      disabled
                      className="w-full md:w-40 font-bold"
                    >
                      Verify Phone Above
                    </Button>
                  ) : tier.level === 3 ? (
                    <Button 
                      onClick={() => handleRequestVerification(tier.level)} 
                      disabled={isUpgrading || currentTier < 2 || verificationStatus === 'pending_level_3'}
                      className="w-full md:w-40 font-bold"
                    >
                      {isUpgrading ? <Loader2 className="h-4 w-4 animate-spin" /> : verificationStatus === 'pending_level_3' ? 'Pending Review' : currentTier < 2 ? 'Locked' : 'Request Verification'}
                    </Button>
                  ) : null}
                </div>
              </div>
              
              {tier.level > 0 && (
                <div className="px-6 pb-4 pt-0 border-t border-border/40 mt-2">
                    <div className="flex items-center gap-4 py-3">
                        <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground shrink-0">Requirements:</span>
                        <div className="flex flex-wrap gap-4">
                            {tier.requirements.map((req, i) => (
                                <div key={i} className="flex items-center gap-1.5 text-xs font-medium text-foreground/80">
                                    <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                                    {req}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      </div>

      <footer className="mt-16 p-8 bg-muted rounded-3xl border border-dashed border-muted-foreground/20 text-center">
        <Fingerprint className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
        <h3 className="font-bold text-muted-foreground mb-2">Privacy & Security</h3>
        <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
          We take your data security seriously. Verification information is encrypted and never shared with third parties without your explicit consent. Level 3 verification involves secure third-party auditing.
        </p>
      </footer>
    </div>
  );
}

