export type Permission = NotificationPermission | 'unavailable';

export function permission(): Permission {
  try {
    if (window.isSecureContext && window.Notification) return Notification.permission;
  } catch {
    // Some privacy settings restrict even reading the permission.
  }
  return 'unavailable';
}

export async function requestNotifications(): Promise<Permission> {
  const current = permission();
  if (current !== 'default') return current;
  try {
    return await new Promise<NotificationPermission>((resolve, reject) => {
      // Older browsers only implement the callback form.
      Notification.requestPermission(resolve)?.then(resolve, reject);
    });
  } catch {
    return 'unavailable';
  }
}

export function notify(message: string) {
  if (permission() !== 'granted') return;
  try {
    new Notification('FocusFlow-59', { body: message, tag: 'focusflow-phase' });
  } catch {
    // Mobile browsers can refuse direct construction even with permission.
  }
}
