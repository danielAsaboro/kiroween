/**
 * Base paths for the static site. One place, so both apps and the landing
 * page agree. Set SITE_BASE to change where the site is hosted, for example
 * SITE_BASE=/ for a root domain. The default suits
 * https://danielasaboro.github.io/kiroween/.
 */
const SITE_BASE = normalise(process.env['SITE_BASE'] ?? '/kiroween/');

function normalise(base: string): string {
  const withLead = base.startsWith('/') ? base : `/${base}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

/** Public base for the landing page. */
export function siteBase(command: 'build' | 'serve'): string {
  return command === 'build' ? SITE_BASE : '/';
}

/** Public base for one app, e.g. /kiroween/app-one/. Dev serves from the root. */
export function appBase(
  app: 'app-one' | 'app-two' | 'app-three',
  command: 'build' | 'serve',
): string {
  return command === 'build' ? `${SITE_BASE}${app}/` : '/';
}
