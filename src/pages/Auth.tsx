import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, User, Loader2, ShieldCheck } from 'lucide-react';
import authLogo from '@/assets/logo.png';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable/index';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Footer } from '@/components/Footer';
import { Input } from '@/components/ui/input';

export default function Auth() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', name: '' });
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [verifying, setVerifying] = useState(false);

  const getRedirectPath = () => {
    const hasPending = sessionStorage.getItem('pendingGenerationData');
    return hasPending ? '/new' : '/dashboard';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email, password: form.password });
        if (error) {
          if (error.message?.toLowerCase().includes('email not confirmed')) {
            // Resend OTP and show verification screen
            await supabase.auth.resend({ type: 'signup', email: form.email });
            toast.info('Your email is not verified yet. We sent a new verification code.');
            setOtpStep(true);
            return;
          }
          throw error;
        }
        navigate(getRedirectPath());
      } else {
        const { data, error } = await supabase.auth.signUp({ email: form.email, password: form.password, options: { data: { full_name: form.name } } });
        if (error) throw error;
        // If user already exists and is confirmed, treat as login error
        if (data.user?.identities?.length === 0) {
          toast.error('An account with this email already exists. Please sign in.');
          setIsLogin(true);
          return;
        }
        // Don't sign out — it invalidates the OTP token
        toast.success('A verification code has been sent to your email');
        setOtpStep(true);
      }
    } catch (err: any) {
      toast.error(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const attributeReferral = async (userId: string) => {
    const refCode = localStorage.getItem('referral_code');
    if (!refCode) return;
    try {
      const { data: referrer } = await supabase
        .from('profiles')
        .select('id')
        .eq('referral_code', refCode)
        .single();
      if (referrer && referrer.id !== userId) {
        await supabase.from('affiliate_referrals').insert({
          referrer_id: referrer.id,
          referred_user_id: userId,
        } as any).then(() => localStorage.removeItem('referral_code'));
      }
    } catch { /* ignore duplicates */ }
  };

  const handleVerifyOtp = async () => {
    const normalizedOtp = otp.trim();
    if (normalizedOtp.length < 4) return;
    setVerifying(true);
    try {
      const { data: verifyData, error } = await supabase.auth.verifyOtp({
        email: form.email,
        token: normalizedOtp,
        type: 'signup',
      });
      if (error) throw error;
      if (verifyData?.user) await attributeReferral(verifyData.user.id);
      toast.success('Email verified successfully!');
      navigate(getRedirectPath());
    } catch (err: any) {
      toast.error(err.message || 'Invalid verification code');
    } finally {
      setVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: form.email });
      if (error) throw error;
      toast.success('Verification code resent!');
    } catch (err: any) {
      toast.error(err.message || 'Failed to resend code');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    try {
      const hasPending = sessionStorage.getItem('pendingGenerationData');
      const redirectPath = hasPending ? '/new' : '/dashboard';
      const { error } = await lovable.auth.signInWithOAuth('google', { redirect_uri: window.location.origin + redirectPath });
      if (error) throw error;
    } catch (err: any) {
      toast.error(err.message || 'Google sign-in failed');
      setGoogleLoading(false);
    }
  };

  if (otpStep) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 mb-4">
              <ShieldCheck className="w-7 h-7 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground">{t('auth.verifyTitle') || 'Verify your email'}</h1>
            <p className="text-muted-foreground text-sm mt-2">
              {t('auth.verifyDesc') || 'Enter the verification code we sent to'} <span className="font-medium text-foreground">{form.email}</span>
            </p>
          </div>

          <div className="mb-6">
            <Input
              value={otp}
              onChange={e => setOtp(e.target.value)}
              placeholder={t('auth.otpPlaceholder') || 'Paste or type your code'}
              autoComplete="one-time-code"
              className="h-12 text-center text-base tracking-[0.2em]"
            />
          </div>

          <button
            onClick={handleVerifyOtp}
            disabled={verifying || otp.trim().length < 4}
            className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : (t('auth.verifyBtn') || 'Verify & Continue')}
          </button>

          <p className="text-center text-sm text-muted-foreground mt-4">
            {t('auth.noCode') || "Didn't receive the code?"}{' '}
            <button onClick={handleResendOtp} disabled={loading} className="text-primary font-medium hover:underline">
              {loading ? (t('auth.sending') || 'Sending...') : (t('auth.resend') || 'Resend')}
            </button>
          </p>

          <button
            onClick={() => { setOtpStep(false); setOtp(''); }}
            className="w-full text-center text-sm text-muted-foreground mt-2 hover:text-foreground transition-colors"
          >
            {t('auth.backToSignup') || '← Back to sign up'}
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex-1 flex items-center justify-center px-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="flex justify-end mb-4">
            <LanguageSwitcher />
          </div>
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 mb-4">
              <img src={authLogo} alt="CreaX" className="w-16 h-16 rounded-lg object-contain" />
              <span className="text-2xl font-black tracking-tight text-foreground">CreaX</span>
            </div>
            <h1 className="text-2xl font-bold text-foreground">{isLogin ? t('auth.welcomeBack') : t('auth.createAccount')}</h1>
            <p className="text-muted-foreground text-sm mt-1">{isLogin ? t('auth.signInAccount') : t('auth.startGenerating')}</p>
          </div>

          <button
            onClick={handleGoogle}
            disabled={googleLoading}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl border border-border bg-card text-foreground font-medium text-sm hover:bg-secondary transition-all mb-4"
          >
            {googleLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : (
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
            )}
            {t('auth.google')}
          </button>

          <div className="flex items-center gap-3 mb-4">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">{t('auth.or')}</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {!isLogin && (
              <div className="relative">
                <User className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input type="text" placeholder={t('auth.fullName')} value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} className="w-full ps-10 pe-4 py-3 rounded-xl bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
              </div>
            )}
            <div className="relative">
              <Mail className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input type="email" placeholder={t('auth.email')} value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} required className="w-full ps-10 pe-4 py-3 rounded-xl bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
            </div>
            <div className="relative">
              <Lock className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input type="password" placeholder={t('auth.password')} value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} required minLength={6} className="w-full ps-10 pe-4 py-3 rounded-xl bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm" />
            </div>
            <button type="submit" disabled={loading} className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-all flex items-center justify-center gap-2">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : isLogin ? t('auth.signIn') : t('auth.createBtn')}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            {isLogin ? t('auth.noAccount') : t('auth.haveAccount')}{' '}
            <button onClick={() => setIsLogin(!isLogin)} className="text-primary font-medium hover:underline">
              {isLogin ? t('auth.signUp') : t('auth.signInLink')}
            </button>
          </p>
        </motion.div>
      </div>
      <Footer />
    </div>
  );
}
