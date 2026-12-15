import { useState } from 'react';
import { CalendarHeart, Eye, EyeOff, Heart } from 'lucide-react';
import { extractErrorMessage, loginUser, registerUser } from '../api/client';
import type { AuthResponse } from '../types/smarttask';
import { SmartImage } from './SmartImage';

interface AuthScreenProps {
  onAuthenticated: (auth: AuthResponse) => void;
}

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [seedSample, setSeedSample] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await registerUser({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          timezone,
          seed_sample: seedSample,
        });
        onAuthenticated(res);
      } else {
        const res = await loginUser({
          email: email.trim(),
          password,
        });
        onAuthenticated(res);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#fffaf8] via-[#fff5f2] to-[#fff0eb] flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Full-Height Visual Showcase Column */}
        <div className="lg:col-span-7 relative min-h-[340px] lg:min-h-[540px] rounded-2xl border border-rose-200/70 bg-zinc-900 overflow-hidden shadow-sm">
          <SmartImage
            src="/src/assets/images/login_workspace_hero_1797243203886.jpg"
            alt="Sunlit SmartTask workspace desk with orange planner notebook and desktop calendar"
            fallbackTitle="SmartTask Workspace"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/85 via-zinc-950/25 to-zinc-950/10" />
          <div className="relative z-10 flex h-full flex-col justify-between p-7 sm:p-10 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-sm">
                <CalendarHeart className="h-5 w-5" />
              </div>
              <span className="font-display text-xl font-bold tracking-tight">
                SmartTask
              </span>
            </div>

            <div className="max-w-xl">
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-balance leading-tight">
                Plan your days with love, clarity, and confirmation on every step.
              </h1>
              <p className="mt-3 text-sm sm:text-base text-rose-100/90 leading-relaxed">
                Organize meaningful tasks, coordinate your calendar effortlessly, and approve every update before it saves.
              </p>
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-5 rounded-2xl border border-orange-200/70 bg-white/95 p-7 sm:p-9 flex flex-col justify-center shadow-xs">
          <div className="flex items-center gap-1 rounded-xl bg-orange-50/80 p-1 w-fit border border-orange-100">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === 'login'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === 'register'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="mt-6 font-display text-2xl font-bold text-zinc-900 flex items-center gap-2">
            {mode === 'login' ? 'Welcome back' : 'Create your space'}
            <Heart className="h-5 w-5 text-rose-500 fill-rose-500" />
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            {mode === 'login'
              ? 'Enter your details to step into your warm, organized workspace.'
              : 'Your password is securely protected and your space starts private.'}
          </p>

          {error && (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  required
                  minLength={2}
                  className="mt-1.5 w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-400/20"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
                className="mt-1.5 w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-400/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Password</label>
              <div className="relative mt-1.5">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 pr-10 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-400/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-rose-500"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Timezone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-rose-400 focus:outline-none"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
                <label className="mt-3 flex items-center gap-2 text-xs text-zinc-600">
                  <input
                    type="checkbox"
                    checked={seedSample}
                    onChange={(e) => setSeedSample(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 text-rose-500 focus:ring-rose-400"
                  />
                  Include sample tasks, calendar events, and alarms to get started
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:from-orange-700 hover:to-rose-600 disabled:opacity-50"
            >
              <Heart className="h-4 w-4 fill-white/90" />
              {loading
                ? mode === 'login'
                  ? 'Signing in…'
                  : 'Creating account…'
                : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
            </button>

            {mode === 'login' && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setEmail('alex@smarttask.dev');
                    setPassword('SmartTask123!');
                    setError(null);
                  }}
                  className="text-xs font-medium text-zinc-500 underline-offset-2 hover:text-rose-600 hover:underline"
                >
                  Use seeded sample account (alex@smarttask.dev)
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
