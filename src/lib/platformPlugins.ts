import type { PluginLifecycleState, PluginRecord, PluginTargetModule } from '../types';

export function filterPluginsForModule(
  plugins: PluginRecord[],
  scope: PluginTargetModule | 'all'
): PluginRecord[] {
  if (scope === 'all') return plugins;
  return plugins.filter(p => (p.targetModule || 'shared') === scope || (scope !== 'shared' && p.targetModule === 'shared'));
}

export function getActivePluginsForExtension(
  plugins: PluginRecord[],
  extensionPoint: string
): PluginRecord[] {
  return plugins.filter(
    p =>
      p.installed &&
      p.enabled &&
      p.lifecycleState !== 'FAILED' &&
      p.lifecycleState !== 'SUSPENDED' &&
      p.lifecycleState !== 'DISABLED' &&
      p.extensionPoints.includes(extensionPoint)
  );
}

export function resolvePluginLifecycle(p: PluginRecord): PluginLifecycleState {
  if (p.lifecycleState) return p.lifecycleState;
  if (!p.installed) return 'DISCOVERED';
  return p.enabled ? 'ACTIVE' : 'DISABLED';
}

export function validateWebhookUrl(rawUrl: string): { ok: true; normalizedUrl: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Webhook URL cannot be empty.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid absolute HTTPS URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Webhook endpoints must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Webhook URLs must not embed credentials.' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:')
  ) {
    return { ok: false, error: 'Webhook URLs cannot target loopback or internal hostnames.' };
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return { ok: false, error: 'Webhook URLs cannot target private, loopback, or cloud metadata IP ranges.' };
    }
  }
  return { ok: true, normalizedUrl: parsed.toString() };
}
