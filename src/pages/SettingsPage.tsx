import { useState } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import {
  changePassword,
  disconnectGoogleCalendar,
  extractErrorMessage,
  fetchGoogleAuthUrl,
  updateProfile,
} from '../api/client';
import type { GoogleCalendarStatus, User } from '../types/smarttask';
import { SmartImage } from '../components/SmartImage';

interface SettingsPageProps {
  user: User;
  googleStatus: GoogleCalendarStatus | null;
  onUserUpdated: (user: User) => void;
  onRefreshGoogleStatus: () => void;
  onSeedSampleData: () => Promise<void>;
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

export function SettingsPage({
  user,
  googleStatus,
  onUserUpdated,
  onRefreshGoogleStatus,
  onSeedSampleData,
}: SettingsPageProps) {
  const [fullName, setFullName] = useState(user.full_name);
  const [timezone, setTimezone] = useState(user.timezone || 'UTC');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleErr, setGoogleErr] = useState<string | null>(null);
  const [seedingBusy, setSeedingBusy] = useState(false);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const updated = await updateProfile({ full_name: fullName.trim(), timezone });
      onUserUpdated(updated);
      setProfileMsg('Profile preferences updated.');
    } catch (err) {
      setProfileErr(extractErrorMessage(err));
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    setPwMsg(null);
    setPwErr(null);
    try {
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPwMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwErr(extractErrorMessage(err));
    } finally {
      setPwSaving(false);
    }
  };

  const handleConnectGoogle = async () => {
    setGoogleBusy(true);
    setGoogleErr(null);
    try {
      const { auth_url } = await fetchGoogleAuthUrl();
      window.location.assign(auth_url);
    } catch (err) {
      setGoogleErr(extractErrorMessage(err));
      setGoogleBusy(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setGoogleBusy(true);
    setGoogleErr(null);
    try {
      await disconnectGoogleCalendar();
      onRefreshGoogleStatus();
    } catch (err) {
      setGoogleErr(extractErrorMessage(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-zinc-900">Settings</h1>
        <p className="text-sm text-zinc-500 mt-0.5">
          Manage your profile, timezone, password security, and optional Google Calendar connection.
        </p>
      </div>

      {/* Profile Settings */}
      <section className="rounded-2xl border border-rose-200/70 bg-white p-6">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-rose-200 bg-zinc-100">
            <SmartImage
              src="/src/assets/images/user_profile_avatar_1797243206512.jpg"
              alt={user.full_name}
              fallbackTitle={user.full_name}
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-zinc-900">Account Profile</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Email address: <span className="font-medium text-zinc-700">{user.email}</span>
            </p>
          </div>
        </div>

        <form onSubmit={handleProfileSave} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-zinc-700">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              minLength={2}
              required
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700">Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 flex items-center justify-between pt-2">
            <div>
              {profileMsg && <p className="text-xs font-medium text-emerald-600">{profileMsg}</p>}
              {profileErr && <p className="text-xs font-medium text-red-600">{profileErr}</p>}
            </div>
            <button
              type="submit"
              disabled={profileSaving}
              className="rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 disabled:opacity-50"
            >
              {profileSaving ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>

      {/* Google Calendar OAuth Integration */}
      <section className="rounded-2xl border border-rose-200/70 bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-zinc-900">
              Google Calendar Integration (Optional)
            </h2>
            <p className="mt-1 text-xs text-zinc-600">
              {googleStatus?.message ||
                'Checking Google Calendar OAuth configuration status…'}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Status:{' '}
              <span
                className={`font-semibold ${
                  googleStatus?.sync_active ? 'text-emerald-600' : 'text-zinc-700'
                }`}
              >
                {googleStatus?.sync_active
                  ? `Active (${googleStatus.google_email || 'Connected'})`
                  : googleStatus?.oauth_configured
                  ? 'Ready to Connect (Sync Inactive)'
                  : 'OAuth Credentials Not Configured (Sync Inactive)'}
              </span>
            </p>
          </div>

          <div className="shrink-0">
            {googleStatus?.connected ? (
              <button
                type="button"
                disabled={googleBusy}
                onClick={handleDisconnectGoogle}
                className="rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                Disconnect Google
              </button>
            ) : (
              <button
                type="button"
                disabled={googleBusy || !googleStatus?.oauth_configured}
                onClick={handleConnectGoogle}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
              >
                {googleStatus?.oauth_configured
                  ? 'Connect Google Account'
                  : 'OAuth Setup Required on Server'}
              </button>
            )}
          </div>
        </div>

        {googleErr && <p className="mt-3 text-xs text-red-600">{googleErr}</p>}

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-100 bg-rose-50/40 p-3.5 text-xs text-zinc-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>
            External calendar creates, updates, and deletions are gated by the exact same
            SmartTask pending-confirmation modal. No external event is modified without your
            explicit approval.
          </span>
        </div>
      </section>

      {/* Password Update */}
      <section className="rounded-2xl border border-rose-200/70 bg-white p-6">
        <h2 className="font-display text-base font-bold text-zinc-900">Change Password</h2>
        <form onSubmit={handlePasswordChange} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-zinc-700">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700">New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
              placeholder="Minimum 8 characters"
              className="mt-1.5 w-full rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between pt-2">
            <div>
              {pwMsg && <p className="text-xs font-medium text-emerald-600">{pwMsg}</p>}
              {pwErr && <p className="text-xs font-medium text-red-600">{pwErr}</p>}
            </div>
            <button
              type="submit"
              disabled={pwSaving}
              className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              {pwSaving ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </section>

      {/* Sample Starter Data */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-rose-200/70 bg-white px-6 py-4">
        <div>
          <h2 className="font-display text-sm font-bold text-zinc-900">Sample Starter Data</h2>
          <p className="text-xs text-zinc-500">
            Populate your workspace with sample tasks, calendar events, alarms, and starter AI chat messages.
          </p>
        </div>
        <button
          type="button"
          disabled={seedingBusy}
          onClick={async () => {
            setSeedingBusy(true);
            try {
              await onSeedSampleData();
            } finally {
              setSeedingBusy(false);
            }
          }}
          className="rounded-xl bg-gradient-to-r from-orange-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:from-orange-700 hover:to-rose-600 disabled:opacity-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          {seedingBusy ? 'Loading…' : 'Load Sample Data'}
        </button>
      </section>

      {/* API Documentation Link */}
      <section className="flex items-center justify-between rounded-2xl border border-rose-200/70 bg-white px-6 py-4">
        <div>
          <h2 className="font-display text-sm font-bold text-zinc-900">FastAPI Swagger Documentation</h2>
          <p className="text-xs text-zinc-500">
            Inspect interactive OpenAPI schemas and test endpoints directly.
          </p>
        </div>
        <a
          href="/docs"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
        >
          Open /docs
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </section>
    </div>
  );
}
