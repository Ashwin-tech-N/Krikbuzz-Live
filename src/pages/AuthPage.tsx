import { useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Eye, EyeOff, Loader2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AUTH_BACKDROP_IMAGE } from '../data/matches';
import { SafeImage } from '../components/common/SafeImage';
import { ThemeSwitcher } from '../components/common/ThemeSwitcher';

const PASSWORD_MIN_LENGTH = 11;

interface PasswordRule {
  id: string;
  label: string;
  test: (pw: string) => boolean;
}

const PASSWORD_RULES: PasswordRule[] = [
  { id: 'length', label: `At least ${PASSWORD_MIN_LENGTH} characters`, test: (pw) => pw.length >= PASSWORD_MIN_LENGTH },
  { id: 'upper', label: 'One uppercase letter (A–Z)', test: (pw) => /[A-Z]/.test(pw) },
  { id: 'lower', label: 'One lowercase letter (a–z)', test: (pw) => /[a-z]/.test(pw) },
  { id: 'digit', label: 'One number (0–9)', test: (pw) => /\d/.test(pw) },
  { id: 'special', label: 'One special character (!@#$...)', test: (pw) => /[^A-Za-z0-9]/.test(pw) },
];

interface AuthPageProps {
  mode: 'login' | 'signup';
}

export function AuthPage({ mode }: AuthPageProps) {
  const isSignup = mode === 'signup';
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, signUp, isAuthenticated, isLoading } = useAuth();

  const redirectTarget =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ruleChecks = useMemo(
    () => PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(password) })),
    [password],
  );
  const allRulesPassed = ruleChecks.every((rule) => rule.passed);
  const passwordsMatch = password === confirmPassword;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (isSignup && name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (isSignup) {
      if (!allRulesPassed) {
        setError(
          `Password must be at least ${PASSWORD_MIN_LENGTH} characters and include uppercase, lowercase, a number, and a special character.`,
        );
        return;
      }
      if (!passwordsMatch) {
        setError('Passwords do not match.');
        return;
      }
    } else if (password.length === 0) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    const result = isSignup
      ? await signUp(name, email, password)
      : await signIn(email, password);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? 'Authentication failed. Please try again.');
      return;
    }
    navigate(redirectTarget, { replace: true });
  };

  if (!isLoading && isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  return (
    <div className="min-h-dvh bg-kb-bg grid grid-cols-1 lg:grid-cols-12">
      {/* Intentionally dark architectural stadium panel across both themes */}
      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden border-r border-kb-border bg-[#080B12]">
        <SafeImage
          src={AUTH_BACKDROP_IMAGE}
          alt="Architectural night view of cricket stadium roof arches"
          className="absolute inset-0 w-full h-full object-cover"
          fallbackLabel=""
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#080B12] via-[#080B12]/35 to-[#080B12]/65"
        />
        <div className="relative z-10 h-full flex flex-col justify-between p-12 xl:p-16">
          <Link
            to="/"
            className="flex items-center gap-2 font-display text-lg font-extrabold tracking-[-0.03em] text-[#F5F7FA] self-start"
          >
            <span aria-hidden="true" className="w-2 h-4 bg-[#397EFF] inline-block" />
            <span>
              KRIKBUZZ<span className="text-[#CBD5E3] font-medium ml-1.5 text-xs tracking-[0.06em]">LIVE</span>
            </span>
          </Link>

          <div className="max-w-md space-y-3">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#CBD5E3]">
              International match centre
            </p>
            <h2 className="text-3xl xl:text-4xl font-extrabold tracking-tight text-[#F5F7FA] leading-tight">
              Broadcast precision for every delivery, prediction, and statistic.
            </h2>
            <p className="text-sm text-[#98A6B8] leading-relaxed">
              Sign in to lock live over predictions, join matchday fan rooms, and ask the Match AI.
            </p>
          </div>
        </div>
      </div>

      {/* Form Panel */}
      <div className="lg:col-span-6 flex flex-col justify-between px-5 py-8 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-kb-muted hover:text-kb-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            All matches
          </Link>
          <ThemeSwitcher />
        </div>

        <div className="w-full max-w-md mx-auto py-10 space-y-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-kb-text">
              {isSignup ? 'Create account' : 'Sign in'}
            </h1>
            <p className="text-sm text-kb-muted mt-1.5">
              {isSignup
                ? 'Join Krikbuzz Live as a Fan to lock over predictions and join match rooms.'
                : 'Enter your email and password to continue.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {isSignup ? (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block kb-kicker text-kb-text">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Rohan Verma"
                  className="w-full min-h-[46px] px-3.5 rounded-sm border border-kb-border bg-kb-surface text-sm text-kb-text placeholder:text-kb-muted focus:outline-none focus:border-kb-accent"
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block kb-kicker text-kb-text">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[46px] px-3.5 rounded-sm border border-kb-border bg-kb-surface text-sm text-kb-text placeholder:text-kb-muted focus:outline-none focus:border-kb-accent"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block kb-kicker text-kb-text">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={isSignup ? `At least ${PASSWORD_MIN_LENGTH} characters` : 'Enter password'}
                  className="w-full min-h-[46px] pl-3.5 pr-12 rounded-sm border border-kb-border bg-kb-surface text-sm text-kb-text placeholder:text-kb-muted focus:outline-none focus:border-kb-accent"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 bottom-0 w-11 flex items-center justify-center text-kb-muted hover:text-kb-text"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {isSignup ? (
                <ul
                  aria-label="Password requirements"
                  className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5"
                >
                  {ruleChecks.map((rule) => (
                    <li
                      key={rule.id}
                      className={`flex items-center gap-1.5 text-[11px] transition-colors ${
                        rule.passed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-kb-muted'
                      }`}
                    >
                      {rule.passed ? (
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <X className="w-3.5 h-3.5 shrink-0 opacity-50" aria-hidden="true" />
                      )}
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {isSignup ? (
              <div className="space-y-1.5">
                <label htmlFor="auth-confirm-password" className="block kb-kicker text-kb-text">
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full min-h-[46px] pl-3.5 pr-12 rounded-sm border border-kb-border bg-kb-surface text-sm text-kb-text placeholder:text-kb-muted focus:outline-none focus:border-kb-accent"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-0 top-0 bottom-0 w-11 flex items-center justify-center text-kb-muted hover:text-kb-text"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword.length > 0 && !passwordsMatch ? (
                  <p className="text-[11px] text-kb-live">Passwords do not match.</p>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="border-y border-kb-live/45 bg-kb-live/10 px-3.5 py-2.5 text-xs font-medium text-kb-live"
              >
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-sm bg-kb-accent text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-kb-accent-hover disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
              {isSignup ? 'Create account' : 'Sign in'}
            </button>

            <p className="text-[11px] text-kb-muted text-center">
              Protected by Argon2id password hashing and signed JWT sessions.
            </p>
          </form>

          <p className="text-sm text-kb-muted text-center pt-5 border-t border-kb-border">
            {isSignup ? 'Already have an account?' : 'New to Krikbuzz Live?'}{' '}
            <Link
              to={isSignup ? '/login' : '/signup'}
              className="font-semibold text-kb-accent-text hover:text-kb-accent transition-colors"
            >
              {isSignup ? 'Sign in' : 'Create account'}
            </Link>
          </p>
        </div>

        <div className="h-4" aria-hidden="true" />
      </div>
    </div>
  );
}
