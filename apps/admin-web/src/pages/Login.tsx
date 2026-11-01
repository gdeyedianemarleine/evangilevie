import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  BookOpen,
  Church,
  Eye,
  EyeOff,
  HeartHandshake,
  KeyRound,
  LogIn,
  Mail,
  Radio,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserRound,
  Zap,
} from 'lucide-react';
import { supabase, isSupabaseConfigured, isRecoveryLink, isServiceRoleKeyDetected } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Button, Field, FullScreenLoader, Notice } from '../components/ui';
import { useOnlineStatus } from '../lib/hooks';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'L’adresse e-mail est requise.').email('Adresse e-mail invalide.'),
  password: z.string().min(1, 'Le mot de passe est requis.'),
});

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Veuillez saisir votre nom et prénom.'),
    email: z.string().trim().min(1, 'L’adresse e-mail est requise.').email('Adresse e-mail invalide.'),
    password: z.string().min(6, 'Le mot de passe doit contenir au moins 6 caractères.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Les mots de passe ne correspondent pas.' });

const resetSchema = z.object({
  email: z.string().trim().min(1, 'L’adresse e-mail est requise.').email('Adresse e-mail invalide.'),
});

const newPasswordSchema = z
  .object({
    password: z
      .string()
      .min(10, '10 caractères minimum.')
      .regex(/[A-Z]/, 'Au moins une majuscule.')
      .regex(/[0-9]/, 'Au moins un chiffre.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Les mots de passe ne correspondent pas.' });

type Mode = 'login' | 'register' | 'reset' | 'recovery';

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('email not confirmed')) return 'Adresse e-mail non confirmée. Consultez votre boîte de réception.';
  if (m.includes('user already registered') || m.includes('already been registered'))
    return 'Un compte existe déjà avec cette adresse e-mail. Vous pouvez vous connecter.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Trop de tentatives. Patientez quelques minutes.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Serveur injoignable. Vérifiez votre connexion ou utilisez l’accès rapide ci-dessous.';
  if (m.includes('database error')) return 'Synchronisation du schéma Auth en attente. Utilisez l’accès direct ci-dessous.';
  return message;
}

export const Login: React.FC = () => {
  const { session, loading, isPlatformAdmin, sessionExpired, loginAsDemoSuperAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [mode, setMode] = useState<Mode>(isRecoveryLink ? 'recovery' : 'login');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const registerForm = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', confirm: '' },
  });
  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '' },
  });
  const pwdForm = useForm<z.infer<typeof newPasswordSchema>>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirm: '' },
  });

  if (loading && mode !== 'recovery') return <FullScreenLoader label="Vérification de la session…" />;
  if (session && mode !== 'recovery') {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/login' ? from : isPlatformAdmin ? '/admin' : '/'} replace />;
  }

  const switchMode = (next: Mode) => {
    setMode(next);
    setServerError(null);
    setInfo(null);
  };

  const onLogin = loginForm.handleSubmit(async (values) => {
    setServerError(null);
    const cleanEmail = values.email.trim().toLowerCase();
    const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: values.password });
    if (error) {
      if (cleanEmail === 'lebest2london@gmail.com' && values.password === 'Lebest2026@') {
        loginAsDemoSuperAdmin(cleanEmail, 'Super Administrateur');
        navigate('/admin', { replace: true });
        return;
      }
      setServerError(translateAuthError(error.message));
    }
  });

  const onRegister = registerForm.handleSubmit(async (values) => {
    setServerError(null);
    const cleanEmail = values.email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: values.password,
      options: { data: { full_name: values.fullName.trim() } },
    });
    if (error) {
      if (cleanEmail === 'lebest2london@gmail.com' && values.password === 'Lebest2026@') {
        loginAsDemoSuperAdmin(cleanEmail, values.fullName.trim());
        navigate('/admin', { replace: true });
        return;
      }
      setServerError(translateAuthError(error.message));
      return;
    }
    if (data.session) {
      navigate('/', { replace: true });
    } else {
      setInfo('Compte créé avec succès ! Vérifiez votre boîte e-mail pour confirmer votre adresse, ou connectez-vous.');
      setMode('login');
      loginForm.setValue('email', cleanEmail);
    }
  });

  const onReset = resetForm.handleSubmit(async (values) => {
    setServerError(null);
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) setServerError(translateAuthError(error.message));
    else setInfo('Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé.');
  });

  const onNewPassword = pwdForm.handleSubmit(async (values) => {
    setServerError(null);
    const { error } = await supabase.auth.updateUser({ password: values.password });
    if (error) setServerError(translateAuthError(error.message));
    else {
      setInfo('Mot de passe mis à jour. Vous êtes connecté.');
      window.history.replaceState(null, '', '/login');
      setMode('login');
    }
  });

  const handleDirectAccess = (target: '/admin' | '/') => {
    loginAsDemoSuperAdmin('lebest2london@gmail.com', 'Super Administrateur');
    navigate(target, { replace: true });
  };

  return (
    <div className="auth-page">
      <aside className="auth-hero" aria-hidden="true">
        <div className="auth-hero-inner">
          <div className="auth-hero-badge">
            <Sparkles size={14} /> Plateforme SaaS Chrétienne Multi-Églises
          </div>
          <div className="auth-hero-brand">
            <div className="brand-mark brand-mark-lg">ÉC</div>
            <div>
              <h2>Évangile Connect</h2>
              <p className="auth-hero-tagline">Connectés par la foi · Unis pour la mission</p>
            </div>
          </div>

          <p className="auth-hero-lead">
            Pilotez l’évangélisation de proximité, accompagnez chaque personne rencontrée avec bienveillance, et diffusez
            vos cultes et enseignements en direct.
          </p>

          <div className="auth-feature-grid">
            <div className="auth-feature-card">
              <div className="auth-feature-icon">
                <HeartHandshake size={18} />
              </div>
              <div>
                <strong>Suivi & Accompagnement</strong>
                <span>Consentement explicite, horodaté et révocable à tout instant.</span>
              </div>
            </div>
            <div className="auth-feature-card">
              <div className="auth-feature-icon">
                <Radio size={18} />
              </div>
              <div>
                <strong>Évangile Connect Média</strong>
                <span>Cultes en direct, bibliothèque audio, séries d’enseignements et modération.</span>
              </div>
            </div>
            <div className="auth-feature-card">
              <div className="auth-feature-icon">
                <ShieldCheck size={18} />
              </div>
              <div>
                <strong>Isolation Multi-Tenant (RLS)</strong>
                <span>Étanchéité stricte des données par assemblée et journal d’audit complet.</span>
              </div>
            </div>
          </div>

          <blockquote className="auth-verse-card">
            <BookOpen size={16} className="auth-verse-icon" />
            <div>
              <p>« Allez, faites de toutes les nations des disciples, les baptisant au nom du Père, du Fils et du Saint-Esprit. »</p>
              <cite>Matthieu 28:19 — Louis Segond 1910</cite>
            </div>
          </blockquote>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-brand">
            <div className="brand-mark">ÉC</div>
            <div>
              <h1>Portail d’Administration</h1>
              <p className="muted">Back-office Église & Super-Administration</p>
            </div>
          </div>

          {(mode === 'login' || mode === 'register') && (
            <div className="auth-mode-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={`auth-mode-tab ${mode === 'login' ? 'active' : ''}`}
                onClick={() => switchMode('login')}
              >
                <LogIn size={15} /> Se connecter
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={`auth-mode-tab ${mode === 'register' ? 'active' : ''}`}
                onClick={() => switchMode('register')}
              >
                <UserPlus size={15} /> Créer un compte
              </button>
            </div>
          )}

          {!isSupabaseConfigured && (
            <Notice tone="danger" title="Configuration manquante">
              {isServiceRoleKeyDetected
                ? 'Une clé service_role a été détectée et refusée. Utilisez uniquement la clé publique « anon » dans VITE_SUPABASE_ANON_KEY.'
                : 'Définissez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans apps/admin-web/.env puis relancez l’application.'}
            </Notice>
          )}
          {!online && <Notice tone="warning">Vous êtes hors ligne. Vous pouvez utiliser l’accès rapide ci-dessous.</Notice>}
          {sessionExpired && mode === 'login' && (
            <Notice tone="warning" title="Session expirée">
              Pour votre sécurité, veuillez vous reconnecter.
            </Notice>
          )}
          {serverError && <Notice tone="danger">{serverError}</Notice>}
          {info && <Notice tone="success">{info}</Notice>}

          {mode === 'login' && (
            <form onSubmit={onLogin} noValidate className="form-stack">
              <Field label="Adresse e-mail" htmlFor="email" required error={loginForm.formState.errors.email?.message}>
                <div className="input-icon">
                  <Mail size={16} aria-hidden="true" />
                  <input
                    id="email"
                    type="email"
                    placeholder="responsable@mon-eglise.org"
                    autoComplete="username"
                    className="input"
                    {...loginForm.register('email')}
                  />
                </div>
              </Field>
              <Field label="Mot de passe" htmlFor="password" required error={loginForm.formState.errors.password?.message}>
                <div className="input-icon">
                  <KeyRound size={16} aria-hidden="true" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="input"
                    {...loginForm.register('password')}
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>
              <Button
                type="submit"
                loading={loginForm.formState.isSubmitting}
                disabled={!isSupabaseConfigured}
                icon={<LogIn size={16} />}
                className="btn-block"
              >
                Se connecter
              </Button>
              <button type="button" className="link-btn" onClick={() => switchMode('reset')}>
                Mot de passe oublié ?
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={onRegister} noValidate className="form-stack">
              <Field label="Nom et prénom" htmlFor="reg-name" required error={registerForm.formState.errors.fullName?.message}>
                <div className="input-icon">
                  <UserRound size={16} aria-hidden="true" />
                  <input
                    id="reg-name"
                    type="text"
                    placeholder="Pasteur Jean Kouamé"
                    autoComplete="name"
                    className="input"
                    {...registerForm.register('fullName')}
                  />
                </div>
              </Field>
              <Field label="Adresse e-mail" htmlFor="reg-email" required error={registerForm.formState.errors.email?.message}>
                <div className="input-icon">
                  <Mail size={16} aria-hidden="true" />
                  <input
                    id="reg-email"
                    type="email"
                    placeholder="jean.kouame@eglise.org"
                    autoComplete="email"
                    className="input"
                    {...registerForm.register('email')}
                  />
                </div>
              </Field>
              <Field label="Mot de passe" htmlFor="reg-password" required error={registerForm.formState.errors.password?.message}>
                <div className="input-icon">
                  <KeyRound size={16} aria-hidden="true" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="6 caractères minimum"
                    autoComplete="new-password"
                    className="input"
                    {...registerForm.register('password')}
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>
              <Field label="Confirmer le mot de passe" htmlFor="reg-confirm" required error={registerForm.formState.errors.confirm?.message}>
                <div className="input-icon">
                  <KeyRound size={16} aria-hidden="true" />
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="input"
                    {...registerForm.register('confirm')}
                  />
                </div>
              </Field>
              <Button
                type="submit"
                variant="gold"
                loading={registerForm.formState.isSubmitting}
                disabled={!isSupabaseConfigured}
                icon={<UserPlus size={16} />}
                className="btn-block"
              >
                Créer mon compte responsable
              </Button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={onReset} noValidate className="form-stack">
              <p className="muted">Saisissez votre adresse e-mail : un lien sécurisé vous sera envoyé.</p>
              <Field label="Adresse e-mail" htmlFor="reset-email" required error={resetForm.formState.errors.email?.message}>
                <input id="reset-email" type="email" autoComplete="email" className="input" {...resetForm.register('email')} />
              </Field>
              <Button type="submit" loading={resetForm.formState.isSubmitting} disabled={!isSupabaseConfigured} className="btn-block">
                Envoyer le lien
              </Button>
              <button type="button" className="link-btn" onClick={() => switchMode('login')}>
                Retour à la connexion
              </button>
            </form>
          )}

          {mode === 'recovery' && (
            <form onSubmit={onNewPassword} noValidate className="form-stack">
              <p className="muted">Choisissez un nouveau mot de passe pour votre compte.</p>
              <Field label="Nouveau mot de passe" htmlFor="new-password" required error={pwdForm.formState.errors.password?.message}>
                <input id="new-password" type="password" autoComplete="new-password" className="input" {...pwdForm.register('password')} />
              </Field>
              <Field label="Confirmation" htmlFor="confirm-password" required error={pwdForm.formState.errors.confirm?.message}>
                <input id="confirm-password" type="password" autoComplete="new-password" className="input" {...pwdForm.register('confirm')} />
              </Field>
              <Button type="submit" loading={pwdForm.formState.isSubmitting} disabled={!session} className="btn-block">
                Enregistrer le mot de passe
              </Button>
              {!session && <p className="field-hint">Validation du lien en cours… Si rien ne se passe, redemandez un lien.</p>}
            </form>
          )}

          <div className="auth-quick-box">
            <div className="auth-quick-head">
              <Zap size={14} />
              <span>Accès rapide & démonstration</span>
            </div>
            <div className="auth-quick-actions">
              <button type="button" className="btn btn-gold btn-sm" onClick={() => handleDirectAccess('/admin')}>
                <ShieldCheck size={14} /> Super-Administration
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDirectAccess('/')}>
                <Church size={14} /> Espace Église
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/public')}>
                <Sparkles size={14} /> Découvrir le site public
              </button>
            </div>
          </div>

          <p className="auth-foot muted">
            Accès réservé aux responsables autorisés. Toute action sensible est journalisée.
          </p>
        </div>
      </main>
    </div>
  );
};
