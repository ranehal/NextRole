// Turns the board's job list into the fixed "slots" the landing page shows.
//
// Every scene has a fixed number of cards (the animations are built for that
// count), so each list here always has the same length. A slot is `null`
// until the dataset arrives; cards render a skeleton for null.

export const SLOTS = {
  hero: 7,
  featured: 5,
  story: 6,
  zoom: 15,
  minis: 3,
  companies: 32,
  names: 18
};

// Stock placeholder pictures that some listings carry instead of a real logo.
//
// How this list was made: every logo file in the dataset was sized, and a
// picture counts as a placeholder when the *identical file* (same byte count)
// is attached to unrelated companies. A shared file name alone proves nothing:
// seventeen companies have a "Capture.PNG" and all seventeen are different.
//
// Matched against the file name, because every upload of the same picture
// gets a new timestamped URL. Add a name here to hide another one; the
// company then shows its initials. The landing page only: the board is
// untouched.
const IGNORED_LOGO_FILES = [
  'office-bag-icon-silhouette', // briefcase silhouette, 3 companies
  'handbag.jpg', // 2 companies
  'images (7).jfif', // 5 companies
  'job bag.jpeg', // same picture as the next entry
  'whatsapp image 2025-11-04 at 11.54.41 am.jpeg'
];

export function isIgnoredLogo(url) {
  if (!url) return false;
  let file = String(url).split('/').pop();
  try {
    file = decodeURIComponent(file); // "images%20(7).jfif" -> "images (7).jfif"
  } catch {
    /* not valid percent-encoding: compare it as it is */
  }
  file = file.toLowerCase();
  return IGNORED_LOGO_FILES.some((name) => file.includes(name));
}

/** The logo to show on the landing page, or '' when there is none worth showing. */
export function logoOf(url) {
  return url && !isIgnoredLogo(url) ? url : '';
}

const UNSPECIFIED = /^(not specified|n\/a|na|-|)$/i;

export function cleanSalary(salary) {
  const text = String(salary || '').trim();
  return UNSPECIFIED.test(text) ? '' : text;
}

export function modeOf(job) {
  const raw = String(job?.remote_onsite || '').toLowerCase();
  if (raw.includes('remote')) return 'Remote';
  if (raw.includes('hybrid')) return 'Hybrid';
  if (raw.includes('site')) return 'On-site';
  return job?.remote_onsite || '';
}

function score(job) {
  let s = 0;
  if (logoOf(job.company_logo)) s += 3;
  if (cleanSalary(job.salary)) s += 2;
  if ((job.daysOld ?? 99) <= 3) s += 2;
  const len = (job.title || '').length;
  if (len >= 8 && len <= 34) s += 1;
  return s;
}

/** Best jobs first, but no company twice until every company has appeared. */
function rank(jobs) {
  const sorted = jobs
    .map((job, i) => ({ job, i, s: score(job) }))
    .sort((a, b) => b.s - a.s || (a.job.daysOld ?? 99) - (b.job.daysOld ?? 99) || a.i - b.i)
    .map((x) => x.job);

  const seen = new Set();
  const first = [];
  const rest = [];
  sorted.forEach((job) => {
    const key = (job.company || '').toLowerCase();
    if (seen.has(key)) rest.push(job);
    else {
      seen.add(key);
      first.push(job);
    }
  });
  return first.concat(rest);
}

// One seed per page load: a new visit gets a new selection, but re-renders
// within a visit (data refreshing in the background) keep the same cards.
const VISIT_SEED = Math.floor(Math.random() * 2 ** 32);

/** Small deterministic random generator (mulberry32). */
function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Shuffles the best `top` entries among themselves and leaves the rest in
 * ranked order: variety from visit to visit, without ever promoting a weak
 * card over a strong one.
 */
function shuffleTop(list, top, seed) {
  const random = randomFrom(seed);
  const head = list.slice(0, top);
  for (let i = head.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [head[i], head[j]] = [head[j], head[i]];
  }
  return head.concat(list.slice(top));
}

function fill(list, count, start = 0) {
  return Array.from({ length: count }, (_, i) => (list.length ? list[(start + i) % list.length] : null));
}

export function buildLandingData(jobs = [], stats = {}) {
  // Everything shown is drawn from roles that are open right now. Only if
  // there are too few of those does it fall back to the whole list.
  const live = jobs.filter((j) => !j.isDeadlinePassed);
  const open = live.length >= SLOTS.zoom ? live : jobs;
  const pool = shuffleTop(rank(open), 48, VISIT_SEED);

  const closing = pool.filter((j) => j.isDeadlineSoon);
  const remote = pool.filter((j) => modeOf(j) === 'Remote');
  const onsite = pool.filter((j) => modeOf(j) !== 'Remote');

  // Companies with an open role, most roles first; ones with a logo lead
  // the avatar wave.
  const byCompany = new Map();
  open.forEach((j) => {
    if (!j.company) return;
    const entry = byCompany.get(j.company) || { name: j.company, logo: '', count: 0 };
    entry.count += 1;
    if (!entry.logo) entry.logo = logoOf(j.company_logo);
    byCompany.set(j.company, entry);
  });
  const companies = Array.from(byCompany.values()).sort((a, b) => b.count - a.count);
  const withLogo = shuffleTop(
    companies.filter((c) => c.logo),
    SLOTS.companies,
    VISIT_SEED + 1
  );

  const categoryCounts = new Map();
  jobs.forEach((j) => {
    if (j.category) categoryCounts.set(j.category, (categoryCounts.get(j.category) || 0) + 1);
  });
  const categories = Array.from(categoryCounts, ([name, count]) => ({ name, count })).sort(
    (a, b) => b.count - a.count
  );

  // New roles per day, for the last ten days on which anything appeared.
  const perDay = new Map();
  jobs.forEach((j) => {
    if (j.appearedDateIso) perDay.set(j.appearedDateIso, (perDay.get(j.appearedDateIso) || 0) + 1);
  });
  const daily = Array.from(perDay, ([date, count]) => ({ date, count }))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(-10);

  return {
    loaded: jobs.length > 0,
    hero: fill(pool, SLOTS.hero),
    featured: fill(closing.length >= 3 ? closing : pool, SLOTS.featured, closing.length >= 3 ? 0 : 2),
    storyRemote: fill(remote.length ? remote : pool, SLOTS.story, 1),
    storyOnsite: fill(onsite.length ? onsite : pool, SLOTS.story, 1),
    zoom: fill(pool, SLOTS.zoom, SLOTS.hero),
    minis: fill(pool, SLOTS.minis, 3),
    companyTiles: fill(withLogo.length >= 8 ? withLogo : companies, SLOTS.companies),
    companyNames: fill(companies, SLOTS.names),
    categories,
    daily,
    numbers: {
      live: live.length,
      total: jobs.length,
      companies: byCompany.size,
      closingSoon: stats.deadlineSoon ?? closing.length,
      today: stats.appearedTodayCount ?? 0,
      remote: stats.remote ?? remote.length
    }
  };
}
