// Local-First Caching & Persistence for NextRole Job Analytics
// - Job listings: database (Supabase) with a localStorage read-cache.
// - Personal progress (applied): first-party cookies only, isolated per browser.
// - Settings / filters / JD text: localStorage conveniences.

export const LEGACY_COOKIE_APPLIED_KEY = 'job_analytics_applied';
export const COOKIE_THEME_KEY = 'job_analytics_theme';
export const COOKIE_NEW_DAYS_KEY = 'job_analytics_new_days';

export const STORAGE_SETTINGS_KEY = 'job_analytics_settings_v1';
export const STORAGE_FILTERS_KEY = 'job_analytics_filters_v1';
export const STORAGE_DATA_KEY = 'job_analytics_data_v2';
export const STORAGE_JD_KEY = 'job_analytics_jd_cache_v1';
export const STORAGE_APPLIED_KEY = 'job_analytics_applied_v2';
export const STORAGE_SCROLL_KEY = 'job_analytics_scroll_pos_v1';

// Cookie utilities
export function setCookie(name, value, days = 365) {
  try {
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
  } catch (e) {
    console.warn('Cookie set error:', e);
  }
}

export function getCookie(name) {
  try {
    const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + encodeURIComponent(name).replace(/[-.+*]/g, '\\$&') + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export function removeCookie(name) {
  try {
    document.cookie = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax`;
  } catch (e) {
    console.warn('Cookie remove error:', e);
  }
}

// -------------------------------------------------------------
// 1. Settings Persistence (theme, days threshold, analytics deck, sort)
// -------------------------------------------------------------
export function loadCachedSettings() {
  const defaults = {
    theme: 'light',
    newWithinDays: 1,
    showAnalyticsDeck: false,
    sortColumn: 'deadline',
    sortDirection: 'asc'
  };

  try {
    const savedCookieTheme = getCookie(COOKIE_THEME_KEY);
    const savedCookieDays = getCookie(COOKIE_NEW_DAYS_KEY);

    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};

    return {
      theme: savedCookieTheme || parsed.theme || defaults.theme,
      newWithinDays: savedCookieDays !== null && !isNaN(parseInt(savedCookieDays))
        ? parseInt(savedCookieDays)
        : (parsed.newWithinDays !== undefined ? parsed.newWithinDays : defaults.newWithinDays),
      showAnalyticsDeck: parsed.showAnalyticsDeck ?? defaults.showAnalyticsDeck,
      sortColumn: parsed.sortColumn || defaults.sortColumn,
      sortDirection: parsed.sortDirection || defaults.sortDirection
    };
  } catch {
    return defaults;
  }
}

export function saveCachedSettings(settings) {
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    if (settings.theme) setCookie(COOKIE_THEME_KEY, settings.theme, 365);
    if (settings.newWithinDays !== undefined) setCookie(COOKIE_NEW_DAYS_KEY, String(settings.newWithinDays), 365);
  } catch (e) {
    console.warn('Failed to save settings to localStorage:', e);
  }
}

// -------------------------------------------------------------
// 2. Filters Persistence (tabs, search, categories, mode, etc.)
// -------------------------------------------------------------
export function loadCachedFilters() {
  const defaults = {
    activeTab: 'all',
    searchQuery: '',
    categoryFilter: 'all',
    experienceFilter: 'all',
    selectedSkill: '',
    modeFilter: 'all',
    typeFilter: 'all',
    appearedFilter: 'all',
    deadlinePreset: 'all',
    deadlineStartDate: '',
    deadlineEndDate: '',
    hideApplied: false,
    onlyApplied: false,
    hidePassed: false,
    onlyPassed: false,
    hasEmailFilter: false
  };

  try {
    const raw = localStorage.getItem(STORAGE_FILTERS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export function saveCachedFilters(filters) {
  try {
    localStorage.setItem(STORAGE_FILTERS_KEY, JSON.stringify(filters));
  } catch (e) {
    console.warn('Failed to save filters to localStorage:', e);
  }
}

// -------------------------------------------------------------
// 3. Applied Progress Persistence — COOKIES ONLY, per browser
// -------------------------------------------------------------
// The database holds job listings only. A person's progress (which roles
// they applied to) never leaves their browser: it lives in first-party
// cookies, so every browser/profile keeps its own isolated record.
//
// Cookies are tiny (≈4 KB each) and ride along on every request, so the
// format is deliberately compact: each job URL is hashed (FNV-1a, 32-bit)
// to a fixed 7-char base36 token and tokens are packed back-to-back with no
// separators. ~550 applied roles fit per cookie; progress is sharded over
// up to APPLIED_COOKIE_SHARDS cookies (≈ 2,200 roles) which keeps request
// headers far below the limits that caused HTTP 431 errors before.
export const APPLIED_COOKIE_PREFIX = 'nr_p';
const APPLIED_COOKIE_SHARDS = 4;
const APPLIED_TOKEN_LEN = 7;
const APPLIED_SHARD_CHARS = 3850; // multiple of 7 below the ~4096 B cookie cap
const APPLIED_COOKIE_DAYS = 400;  // browsers cap cookie lifetime at 400 days

export function appliedToken(url) {
  const str = String(url || '').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36).padStart(APPLIED_TOKEN_LEN, '0');
}

function writeProgressCookie(name, value) {
  const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${value}; max-age=${APPLIED_COOKIE_DAYS * 86400}; path=/; SameSite=Lax${secure}`;
}

function readAppliedCookies() {
  const set = new Set();
  for (let i = 0; i < APPLIED_COOKIE_SHARDS; i++) {
    const raw = getCookie(APPLIED_COOKIE_PREFIX + i);
    if (!raw) continue;
    for (let j = 0; j + APPLIED_TOKEN_LEN <= raw.length; j += APPLIED_TOKEN_LEN) {
      const tok = raw.slice(j, j + APPLIED_TOKEN_LEN);
      if (/^[0-9a-z]{7}$/.test(tok)) set.add(tok);
    }
  }
  return set;
}

// One-time migration of progress stored by older builds (localStorage /
// JSON cookie keyed by URL) into the compact cookie format, then purge it.
function migrateLegacyApplied() {
  const urls = [];
  const collect = (raw) => {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([url, v]) => { if (v) urls.push(url); });
      }
    } catch {}
  };
  try {
    [STORAGE_APPLIED_KEY, LEGACY_COOKIE_APPLIED_KEY].forEach((k) => {
      const v = localStorage.getItem(k);
      if (v) collect(v);
      localStorage.removeItem(k);
    });
  } catch {}
  const legacyCookie = getCookie(LEGACY_COOKIE_APPLIED_KEY);
  if (legacyCookie) collect(legacyCookie);
  removeCookie(LEGACY_COOKIE_APPLIED_KEY);
  return urls.map(appliedToken);
}

/** @returns {Set<string>} applied tokens for this browser */
export function loadAppliedSet() {
  const set = readAppliedCookies();
  const migrated = migrateLegacyApplied();
  if (migrated.length) {
    migrated.forEach((t) => set.add(t));
    saveAppliedSet(set);
  }
  return set;
}

export function isApplied(set, url) {
  return set.has(appliedToken(url));
}

/**
 * Persists the set of applied tokens into sharded cookies.
 * Returns false when progress exceeds cookie capacity (entries past it are not stored).
 */
export function saveAppliedSet(set) {
  const packed = Array.from(set).filter((t) => t && t.length === APPLIED_TOKEN_LEN).join('');
  let fits = true;
  try {
    for (let i = 0; i < APPLIED_COOKIE_SHARDS; i++) {
      const chunk = packed.slice(i * APPLIED_SHARD_CHARS, (i + 1) * APPLIED_SHARD_CHARS);
      if (chunk) writeProgressCookie(APPLIED_COOKIE_PREFIX + i, chunk);
      else removeCookie(APPLIED_COOKIE_PREFIX + i);
    }
    fits = packed.length <= APPLIED_COOKIE_SHARDS * APPLIED_SHARD_CHARS;
  } catch (e) {
    console.warn('Failed to save applied progress cookies:', e);
    return false;
  }
  if (!fits) console.warn('Applied progress exceeds cookie capacity; newest entries were not stored.');
  return fits;
}

/** Builds the token set from a list of jobs carrying an `applied` flag. */
export function appliedSetFromJobs(jobs) {
  const set = new Set();
  (jobs || []).forEach((j) => { if (j && j.applied && j.live_url) set.add(appliedToken(j.live_url)); });
  return set;
}

// -------------------------------------------------------------
// 3b. Manual CSV import (explicit user action only)
// -------------------------------------------------------------
// Merges `applied=True` rows from a CSV the user chose into THIS browser's
// cookies. Never runs automatically, so a shared dataset can't leak one
// person's progress into everybody's browser.
export function importCsvAppliedToCookies(csvRecords) {
  const set = loadAppliedSet();
  let newlyAddedCount = 0;
  (csvRecords || []).forEach((item) => {
    if (!item || !item.live_url) return;
    if (String(item.applied).trim().toLowerCase() !== 'true') return;
    const tok = appliedToken(item.live_url);
    if (!set.has(tok)) { set.add(tok); newlyAddedCount++; }
  });
  if (newlyAddedCount) saveAppliedSet(set);
  return { appliedSet: set, newlyAddedCount, totalApplied: set.size };
}

// -------------------------------------------------------------
// 3c. Scroll Retention System
// -------------------------------------------------------------
// Saves and restores user's vertical scroll position across refreshes,
// filters, re-renders, and background sync operations.
export function loadCachedScrollPosition() {
  try {
    const sessionVal = sessionStorage.getItem(STORAGE_SCROLL_KEY);
    if (sessionVal !== null) {
      const pos = parseInt(sessionVal, 10);
      if (!isNaN(pos) && pos >= 0) return pos;
    }
    const localVal = localStorage.getItem(STORAGE_SCROLL_KEY);
    if (localVal !== null) {
      const pos = parseInt(localVal, 10);
      if (!isNaN(pos) && pos >= 0) return pos;
    }
  } catch {}
  return 0;
}

export function saveCachedScrollPosition(y) {
  try {
    if (typeof y !== 'number' || isNaN(y) || y < 0) return;
    const rounded = Math.round(y);
    sessionStorage.setItem(STORAGE_SCROLL_KEY, String(rounded));
    localStorage.setItem(STORAGE_SCROLL_KEY, String(rounded));
  } catch {}
}

export function clearCachedScrollPosition() {
  try {
    sessionStorage.removeItem(STORAGE_SCROLL_KEY);
    localStorage.removeItem(STORAGE_SCROLL_KEY);
  } catch {}
}

// -------------------------------------------------------------
// 4. Jobs Dataset Local-First Cache ("once fetched data - don't fetch twice")
// -------------------------------------------------------------
export function clearCachedJobsData() {
  try {
    localStorage.removeItem(STORAGE_DATA_KEY);
    localStorage.removeItem('job_analytics_data_v1'); // Cleanup obsolete v1 cache
  } catch {}
}

export function loadCachedJobsData(maxAgeMs = 3 * 60 * 1000) {
  try {
    // Cleanup any obsolete v1 cache immediately
    try { localStorage.removeItem('job_analytics_data_v1'); } catch {}

    const raw = localStorage.getItem(STORAGE_DATA_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.jobs) && parsed.jobs.length > 0) {
      const isStale = Boolean(parsed.timestamp && (Date.now() - parsed.timestamp > maxAgeMs));
      return { ...parsed, isStale }; // { jobs, timestamp, source, isStale }
    }
  } catch {}
  return null;
}

export function saveCachedJobsData(jobs, source = 'local') {
  try {
    // Progress lives only in cookies: drop the `applied` flag from the cache.
    const payload = {
      jobs: (jobs || []).map(({ applied, ...rest }) => rest),
      timestamp: Date.now(),
      source
    };
    localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('Failed to cache jobs data:', e);
  }
}

// -------------------------------------------------------------
// 5. Targeted JD Text Cache ("once fetched data - don't fetch twice")
// -------------------------------------------------------------
export function loadCachedJdText(path) {
  try {
    const raw = localStorage.getItem(STORAGE_JD_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw);
    return cache[path] || null;
  } catch {
    return null;
  }
}

export function saveCachedJdText(path, text) {
  try {
    const raw = localStorage.getItem(STORAGE_JD_KEY);
    const cache = raw ? JSON.parse(raw) : {};
    cache[path] = text;
    localStorage.setItem(STORAGE_JD_KEY, JSON.stringify(cache));
  } catch (e) {
    console.warn('Failed to cache JD text:', e);
  }
}

// -------------------------------------------------------------
// 6. Ostad Direct Apply Check Helper
// -------------------------------------------------------------
export function isOstadLink(url) {
  if (!url) return true;
  const lower = String(url).toLowerCase().trim();
  return (
    lower.includes('ostad.com') ||
    lower.includes('ostad.app') ||
    lower === 'n/a' ||
    lower === ''
  );
}

// -------------------------------------------------------------
// 7. Colorise Same Company: Deterministic Beautiful Color Palette
// -------------------------------------------------------------
const COMPANY_PALETTES = [
  {
    // 0. Orange
    lightBg: 'bg-orange-500/10',
    lightBorder: 'border-orange-500/30',
    lightText: 'text-orange-700',
    darkBg: 'bg-orange-500/15',
    darkBorder: 'border-orange-500/35',
    darkText: 'text-orange-400',
    dot: 'bg-orange-500'
  },
  {
    // 1. Indigo
    lightBg: 'bg-indigo-500/10',
    lightBorder: 'border-indigo-500/30',
    lightText: 'text-indigo-700',
    darkBg: 'bg-indigo-500/15',
    darkBorder: 'border-indigo-500/35',
    darkText: 'text-indigo-400',
    dot: 'bg-indigo-500'
  },
  {
    // 2. Emerald
    lightBg: 'bg-emerald-500/10',
    lightBorder: 'border-emerald-500/30',
    lightText: 'text-emerald-700',
    darkBg: 'bg-emerald-500/15',
    darkBorder: 'border-emerald-500/35',
    darkText: 'text-emerald-400',
    dot: 'bg-emerald-500'
  },
  {
    // 3. Purple
    lightBg: 'bg-purple-500/10',
    lightBorder: 'border-purple-500/30',
    lightText: 'text-purple-700',
    darkBg: 'bg-purple-500/15',
    darkBorder: 'border-purple-500/35',
    darkText: 'text-purple-400',
    dot: 'bg-purple-500'
  },
  {
    // 4. Rose
    lightBg: 'bg-rose-500/10',
    lightBorder: 'border-rose-500/30',
    lightText: 'text-rose-700',
    darkBg: 'bg-rose-500/15',
    darkBorder: 'border-rose-500/35',
    darkText: 'text-rose-400',
    dot: 'bg-rose-500'
  },
  {
    // 5. Blue
    lightBg: 'bg-blue-500/10',
    lightBorder: 'border-blue-500/30',
    lightText: 'text-blue-700',
    darkBg: 'bg-blue-500/15',
    darkBorder: 'border-blue-500/35',
    darkText: 'text-blue-400',
    dot: 'bg-blue-500'
  },
  {
    // 6. Amber
    lightBg: 'bg-amber-500/10',
    lightBorder: 'border-amber-500/30',
    lightText: 'text-amber-800',
    darkBg: 'bg-amber-500/15',
    darkBorder: 'border-amber-500/35',
    darkText: 'text-amber-400',
    dot: 'bg-amber-500'
  },
  {
    // 7. Teal
    lightBg: 'bg-teal-500/10',
    lightBorder: 'border-teal-500/30',
    lightText: 'text-teal-700',
    darkBg: 'bg-teal-500/15',
    darkBorder: 'border-teal-500/35',
    darkText: 'text-teal-400',
    dot: 'bg-teal-500'
  },
  {
    // 8. Fuchsia
    lightBg: 'bg-fuchsia-500/10',
    lightBorder: 'border-fuchsia-500/30',
    lightText: 'text-fuchsia-700',
    darkBg: 'bg-fuchsia-500/15',
    darkBorder: 'border-fuchsia-500/35',
    darkText: 'text-fuchsia-400',
    dot: 'bg-fuchsia-500'
  },
  {
    // 9. Cyan
    lightBg: 'bg-cyan-500/10',
    lightBorder: 'border-cyan-500/30',
    lightText: 'text-cyan-800',
    darkBg: 'bg-cyan-500/15',
    darkBorder: 'border-cyan-500/35',
    darkText: 'text-cyan-400',
    dot: 'bg-cyan-500'
  },
  {
    // 10. Lime
    lightBg: 'bg-lime-500/15',
    lightBorder: 'border-lime-500/35',
    lightText: 'text-lime-800',
    darkBg: 'bg-lime-500/15',
    darkBorder: 'border-lime-500/35',
    darkText: 'text-lime-400',
    dot: 'bg-lime-500'
  },
  {
    // 11. Violet
    lightBg: 'bg-violet-500/10',
    lightBorder: 'border-violet-500/30',
    lightText: 'text-violet-700',
    darkBg: 'bg-violet-500/15',
    darkBorder: 'border-violet-500/35',
    darkText: 'text-violet-400',
    dot: 'bg-violet-500'
  }
];

export function getCompanyTheme(name = '', isDark = false) {
  const clean = (name || '').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = clean.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % COMPANY_PALETTES.length;
  const p = COMPANY_PALETTES[index];

  return {
    badge: isDark
      ? `${p.darkBg} ${p.darkBorder} ${p.darkText}`
      : `${p.lightBg} ${p.lightBorder} ${p.lightText}`,
    avatarBorder: isDark ? p.darkBorder : p.lightBorder,
    dot: p.dot,
    text: isDark ? p.darkText : p.lightText
  };
}
