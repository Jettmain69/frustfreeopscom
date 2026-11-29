import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AppHeader } from '@/components/app/AppHeader';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, LoaderCircle, ShieldCheck, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { identityFileError } from '@/lib/identity';
import { PRO_SUBSCRIPTION } from '@/lib/plans';
import { money } from '@/lib/currency';
import { ProUpgradeButton } from '@/components/ProUpgradeButton';
import { proBenefits, PRO_CHECKOUT_URL } from '@/lib/pro-upsell';

export default function AccountSettings() {
  const { user, profile, role, loading, refreshProfile } = useAuth();
  const [latest, setLatest] = useState<Tables<'identity_verification_submissions'> | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [uploaded, setUploaded] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!user) return;
    const { data, error: e } = await supabase.from('identity_verification_submissions').select('*').eq('user_id', user.id).order('submitted_at', { ascending: false }).limit(1).maybeSingle();
    if (e) setError('Verification details could not be loaded. Try refreshing.');
    else setLatest(data);
    await refreshProfile();
  }, [user, refreshProfile]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const focus = () => void load();
    window.addEventListener('focus', focus);
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30000);
    return () => { window.removeEventListener('focus', focus); window.clearInterval(timer); };
  }, [load]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !file || busy) return;
    const invalid = identityFileError(file);
    if (invalid) { setError(invalid); return; }
    setBusy(true); setError('');
    try {
      let path = uploaded;
      if (!path) {
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[file.type] ?? 'jpg';
        path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage.from('identity-verification').upload(path, file);
        if (uploadError) throw new Error('Your document could not be uploaded. Please try again.');
        setUploaded(path);
      }
      const { error: submitError } = await supabase.rpc('submit_identity_verification', { _file_path: path, _note: note });
      if (submitError) throw new Error(submitError.message);
      await load(); setThanks(true); setFile(null); setUploaded(null); setNote('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Verification could not be submitted. Try again.'); }
    finally { setBusy(false); }
  };
  if (loading) return <main className="workspace-theme flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="animate-spin text-primary" aria-label="Loading account settings" /></main>;
  if (!user) return <Navigate to="/auth" replace />;
  const status = profile?.identity_verification_status ?? 'unverified';
  return <main className="workspace-theme min-h-screen bg-background text-foreground"><AppHeader /><div className="container max-w-3xl px-4 py-10 sm:px-6">
    <Button asChild variant="ghost" size="sm"><Link to="/dashboard"><ArrowLeft />Dashboard</Link></Button>
    <h1 className="mt-6 text-3xl">Account settings</h1>
    <section id="plan" className="mt-8 border-y border-border py-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Plan</h2><Badge variant={profile?.plan === 'pro' ? 'default' : 'outline'}>{profile?.plan === 'pro' ? 'Pro' : 'Free'}</Badge></div><p className="mt-4 text-lg font-semibold">Pro · {money(PRO_SUBSCRIPTION.amountUsd)} / {PRO_SUBSCRIPTION.interval}</p>{profile?.plan === 'pro' ? <p className="mt-2 text-sm text-muted-foreground">Pro access active</p> : <div className="mt-4 space-y-3 text-sm text-muted-foreground">{role && <ul className="list-inside list-disc space-y-2">{proBenefits(role).map(benefit => <li key={benefit}>{benefit}</li>)}</ul>}<ProUpgradeButton />{!PRO_CHECKOUT_URL && <p>Subscription checkout is not available yet.</p>}</div>}</section>
    <section className="mt-8 border-y border-border py-6" aria-labelledby="verification-heading">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="verification-heading" className="text-xl font-semibold">Verification</h2><Badge variant={status === 'verified' ? 'default' : 'outline'}><ShieldCheck className="mr-1 h-4 w-4" />{status === 'pending_review' ? 'Pending review' : status === 'verified' ? 'Identity verified' : 'Unverified'}</Badge></div>
      {status === 'verified' ? <p className="mt-4 text-sm text-muted-foreground">Your identity is verified.</p> : status === 'pending_review' ? <p className="mt-4 text-sm text-muted-foreground">Your document is awaiting review. We’ll review your account within 24 hours.</p> : <>
        {latest?.status === 'rejected' && <div className="mt-4 border-l-2 border-destructive pl-4"><p className="text-sm font-semibold">Verification rejected</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{latest.rejection_reason}</p></div>}
        <form className="mt-6 space-y-5" onSubmit={e => void submit(e)}>
          <div className="space-y-2"><Label htmlFor="identity-document">Photo holding your residential / ID card, or proof of residence</Label><Input id="identity-document" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required disabled={busy} onChange={e => { setFile(e.target.files?.[0] ?? null); setUploaded(null); setError(''); }} /><p className="text-xs text-muted-foreground">JPG, PNG, WebP or PDF · Maximum 10 MB · Private document</p></div>
          <div className="space-y-2"><Label htmlFor="identity-note">Short note (optional)</Label><Textarea id="identity-note" rows={3} maxLength={1000} value={note} disabled={busy} onChange={e => setNote(e.target.value)} /></div>
          <Button type="submit" disabled={!file || busy}>{busy ? <LoaderCircle className="animate-spin" /> : <Upload />}{busy ? 'Submitting…' : 'Submit for review'}</Button>
        </form>
      </>}
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
    </section>
    <Dialog open={thanks} onOpenChange={setThanks}><DialogContent className="workspace-theme border-border bg-card text-card-foreground"><DialogHeader><DialogTitle>Thanks!</DialogTitle><DialogDescription>Thanks! Your account will be reviewed within 24 hours.</DialogDescription></DialogHeader><Button onClick={() => setThanks(false)}>Done</Button></DialogContent></Dialog>
  </div></main>;
}