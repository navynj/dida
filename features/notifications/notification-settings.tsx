'use client';

import { useEffect, useState } from 'react';

import { Switch } from '@/features/group/switch';
import type { NotificationSettings as Settings } from '@/lib/queries/notifications';

import { loadNotificationSettings, setNotificationSettings } from './actions';

/**
 * The two that hold across every group (H32), in the bell's Notification
 * settings (0059): Pause all notifications, which overrides every group;
 * Show titles in notifications, off, so the lock screen says only who and
 * where. Each switch shows at once and saves behind it; a refusal puts it
 * back and says why.
 */
export function GlobalNotificationSwitches() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadNotificationSettings()
      .then((loaded) => live && setSettings(loaded))
      .catch(() => live && setMessage('Notification settings could not be loaded.'));
    return () => {
      live = false;
    };
  }, []);

  async function change(next: Settings): Promise<void> {
    const before = settings;
    setSettings(next);
    setMessage(null);
    const done = await setNotificationSettings(next);
    if (!done.ok) {
      setSettings(before);
      setMessage(done.message);
    }
  }

  return (
    <>
      <label className="flex items-center justify-between gap-4">
        <span className="flex flex-col gap-0.5">
          <span className="text-ink text-sm font-medium">Pause all notifications</span>
          <span className="text-xs text-gray-500">Nothing arrives from any group while on.</span>
        </span>
        <Switch
          on={settings?.paused ?? false}
          disabled={settings === null}
          label="Pause all notifications"
          onChange={(paused) => settings && void change({ ...settings, paused })}
        />
      </label>
      <label className="flex items-center justify-between gap-4">
        <span className="flex flex-col gap-0.5">
          <span className="text-ink text-sm font-medium">Show titles in notifications</span>
          <span className="text-xs text-gray-500">
            Off, your lock screen says only who and where.
          </span>
        </span>
        <Switch
          on={settings?.showTitles ?? false}
          disabled={settings === null}
          label="Show titles in notifications"
          onChange={(showTitles) => settings && void change({ ...settings, showTitles })}
        />
      </label>
      {message ? (
        <p role="alert" className="text-xs text-gray-500">
          {message}
        </p>
      ) : null}
    </>
  );
}
