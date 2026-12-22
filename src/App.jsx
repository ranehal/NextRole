import React, { useState, useEffect, useMemo, useRef, useDeferredValue } from 'react';
import { createPortal } from 'react-dom';
import { parseSalary, compareSalary } from './salary';
import {
  Briefcase,
  CheckSquare,
  Square,
  Search,
  FileText,
  Building2,
  Calendar,
  Sparkles,
  RefreshCw,
  X,
  Copy,
  Check,
  TrendingUp,
  AlertCircle,
  ArrowUpRight,
  SlidersHorizontal,
  Flame,
  Hourglass,
  CalendarX,
  Archive,
  Globe,
  Mail,
  Send,
  Layers,
  Award,
  GraduationCap,
  Code2,
  CheckCircle2,
  Tag,
  Sun,
  Moon,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  ChevronUp,
  BarChart3,
  EyeOff,
  Filter,
  LogOut,
  ShieldCheck
} from 'lucide-react';
import {
  loadCachedSettings,
  saveCachedSettings,
  loadCachedFilters,
  saveCachedFilters,
  loadAppliedSet,
  saveAppliedSet,
  isApplied as isAppliedInSet,
  appliedToken,
  loadCachedJobsData,
  saveCachedJobsData,
  loadCachedJdText,
  saveCachedJdText,
  isOstadLink,
  getCompanyTheme,
  loadCachedScrollPosition,
  saveCachedScrollPosition
} from './cache';
import LandingGate from './landing/LandingGate.jsx';
import SignInGate from './SignInGate.jsx';
import { useAuth } from './auth.js';

// 3-Letter Month Formatter Helper (e.g., "9 September" -> "9 Sep", "4ঠা November" -> "4 Nov")
export function formatMonth3Ltr(str) {
  if (!str || str === 'N/A') return 'Ongoing';
  let clean = str.replace(/(\d+)\s*ঠা/g, '$1');
  const monthMap = [
    [/january/gi, 'Jan'],
    [/february/gi, 'Feb'],
    [/march/gi, 'Mar'],
    [/april/gi, 'Apr'],
    [/may/gi, 'May'],
    [/june/gi, 'Jun'],
    [/july/gi, 'Jul'],
    [/august/gi, 'Aug'],
    [/september/gi, 'Sep'],
    [/october/gi, 'Oct'],
    [/november/gi, 'Nov'],
    [/december/gi, 'Dec']
  ];
  for (const [pattern, rep] of monthMap) {
    clean = clean.replace(pattern, rep);
  }
  return clean.trim();
}

function toLocalIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Deadline filter presets → { start, end } local ISO dates relative to today.
export function deadlinePresetRange(preset, now = new Date()) {
  const y = now.getFullYear();
  const mo = now.getMonth();
  const day = now.getDate();
  const today = toLocalIso(now);
  const ahead = (n) => ({ start: today, end: toLocalIso(new Date(y, mo, day + n)) });
  switch (preset) {
    case 'today': return { start: today, end: today };
    case 'urgent_3d': return ahead(3);
    case 'week_7d': return ahead(7);
    case 'fortnight_14d': return ahead(14);
    case 'month_30d': return ahead(30);
    case 'this_month': return { start: toLocalIso(new Date(y, mo, 1)), end: toLocalIso(new Date(y, mo + 1, 0)) };
    case 'next_month': return { start: toLocalIso(new Date(y, mo + 1, 1)), end: toLocalIso(new Date(y, mo + 2, 0)) };
    default: return { start: '', end: '' };
  }
}

const MONTH_NUM = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12
};

// Deadlines are scraped without a year ("4ঠা November", "5 January"). Pick
// the year that puts the deadline closest after the date the post appeared,
// so a January deadline on a December post lands in the next year.
export function inferDeadlineIso(deadlineText, appearedRaw) {
  const m = String(deadlineText || '').match(/(\d{1,2})\s*(?:ঠা|ই|শে|লা|রা|তম|র্থ)?\s+([A-Za-z]+)/);
  if (!m) return '';
  const month = MONTH_NUM[m[2].toLowerCase()];
  const day = Number(m[1]);
  if (!month || day < 1 || day > 31) return '';
  const appeared = appearedRaw ? new Date(appearedRaw) : new Date();
  const ref = isNaN(appeared.getTime()) ? new Date() : appeared;
  let year = ref.getFullYear();
  // More than ~2 months before the posting date means it rolls into next year.
  if (new Date(year, month - 1, day) < new Date(year, ref.getMonth() - 2, ref.getDate())) year += 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const ROW_BATCH = 60;      // rows mounted per batch
const ROW_PITCH_PX = 82;   // approx. table row height, for scroll restore

// Cheap identity for a catalog snapshot, to skip re-rendering unchanged data.
function catalogSignature(rows) {
  return rows
    .map((j) => `${j.live_url}|${j.disappeared_datetime || ''}|${j.deadline || ''}|${j.salary || ''}|${j.title || ''}`)
    .join('\n');
}

// Company Monogram Helper
function getCompanyInitials(name = '') {
  const clean = name.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

// Company Monogram & Logo Thumbnail Component with 2x MORE ZOOM on Hover
function getCompanySearchUrl(company) {
  return `https://www.google.com/search?q=${encodeURIComponent(`"${company}" company Bangladesh`)}`;
}

// The enlarged logo card. Its size is fixed so it can be kept on screen.
const LOGO_POP = { width: 176, height: 212, gap: 10, edge: 8 };

function CompanyAvatar({ company, logo, size = 'sm', isDark = false }) {
  const [imgError, setImgError] = useState(false);
  const [pop, setPop] = useState(null);
  const anchorRef = useRef(null);
  const timerRef = useRef(0);
  const initials = getCompanyInitials(company);
  const theme = getCompanyTheme(company, isDark);
  const hasLogo = Boolean(logo) && !imgError;

  const isLg = size === 'lg';
  const sizeClasses = isLg
    ? 'size-12 text-xs rounded-xl font-extrabold shadow-xs'
    : 'size-9 text-[11px] rounded-xl font-bold';

  // Place the card above the logo, centred on it; drop below when there is
  // no room above, and never let it leave the viewport sideways.
  const openPop = () => {
    const el = anchorRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const { width, height, gap, edge } = LOGO_POP;
    const above = box.top - height - gap >= edge;
    const top = above ? box.top - height - gap : Math.min(box.bottom + gap, window.innerHeight - height - edge);
    const centre = box.left + box.width / 2;
    const left = Math.min(Math.max(centre - width / 2, edge), window.innerWidth - width - edge);
    setPop({ top, left, above, origin: centre - left });
  };

  const closePop = () => {
    clearTimeout(timerRef.current);
    setPop(null);
  };

  // The card is position: fixed, so it would drift off its logo if anything
  // scrolled. Any scroll, resize or press elsewhere closes it instead.
  useEffect(() => {
    if (!pop) return undefined;
    const onOutside = (event) => {
      if (!anchorRef.current?.contains(event.target)) closePop();
    };
    window.addEventListener('scroll', closePop, true);
    window.addEventListener('resize', closePop);
    window.addEventListener('pointerdown', onOutside);
    return () => {
      window.removeEventListener('scroll', closePop, true);
      window.removeEventListener('resize', closePop);
      window.removeEventListener('pointerdown', onOutside);
    };
  }, [pop]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  if (hasLogo) {
    return (
      <div
        ref={anchorRef}
        className="relative inline-flex items-center justify-center shrink-0 cursor-zoom-in"
        // Mouse: open after a short pause, so sweeping down the column does
        // not flash a card for every row. Touch has no hover: a tap toggles.
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          clearTimeout(timerRef.current);
          timerRef.current = setTimeout(openPop, 110);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') closePop();
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (pop) closePop();
          else openPop();
        }}
      >
        <div
          className={`${sizeClasses} p-1 overflow-hidden flex items-center justify-center transition-transform duration-200 ease-out hover:scale-105 ${
            isDark ? 'bg-[#1E1E21]' : 'bg-white'
          }`}
        >
          <img
            src={logo}
            alt={company || 'Company Logo'}
            className="w-full h-full object-contain object-center select-none pointer-events-none"
            loading="lazy"
            onError={() => setImgError(true)}
          />
        </div>
        {pop &&
          createPortal(
            <div
              className={`nr-logo-pop ${pop.above ? 'nr-logo-pop--above' : 'nr-logo-pop--below'}`}
              style={{ top: pop.top, left: pop.left, '--origin-x': `${pop.origin}px` }}
              role="tooltip"
            >
              <img src={logo} alt="" />
              <span>{company || 'Company'}</span>
            </div>,
            document.body
          )}
      </div>
    );
  }

  // No logo: there is nothing to enlarge, so the initials stay as they are.
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" title={company || 'Company'}>
      <div
        className={`${sizeClasses} shrink-0 flex items-center justify-center border font-mono font-bold tracking-wider select-none ${theme.badge}`}
      >
        <span>{initials}</span>
      </div>
    </div>
  );
}

// Loading skeleton drawn at the real table's geometry (same columns, row
// pitch and insets) so content resolves in place instead of jumping in.
// Bar widths vary row to row so it doesn't read as a repeated stamp.
const SKELETON_WIDTHS = [
  [72, 48, 60, 40], [55, 62, 45, 52], [80, 40, 70, 36],
  [48, 58, 52, 60], [66, 45, 64, 44], [58, 70, 40, 50]
];

function TableSkeleton({ isDark = false, rows = 6 }) {
  const bar = isDark ? 'bg-white/[0.07]' : 'bg-[#111113]/8';
  const barStrong = isDark ? 'bg-white/12' : 'bg-[#111113]/13';
  return (
    <div className="overflow-x-auto" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading live opportunities…</span>
      <table className="w-full text-left text-xs border-collapse" aria-hidden="true">
        <thead
          className={`${
            isDark ? 'bg-[#0F0F11] border-white/10 text-zinc-500' : 'bg-[#F0F0F3] border-[#DCDCE1] text-[#424245]/70'
          } border-b uppercase tracking-wider font-semibold text-[11px]`}
        >
          <tr>
            {['#', 'Role', 'Company', 'Skills', 'Mode', 'Salary', 'Email', 'Deadline', ''].map((h, i) => (
              <th key={i} className={`px-3 py-3 ${i === 8 ? 'text-right' : ''}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className={`divide-y ${isDark ? 'divide-white/5' : 'divide-[#E5E5EA]/60'}`}>
          {Array.from({ length: rows }).map((_, r) => {
            const [w1, w2, w3, w4] = SKELETON_WIDTHS[r % SKELETON_WIDTHS.length];
            return (
              <tr key={r} className="nr-skeleton-row h-[82px]" style={{ animationDelay: `${r * 90}ms` }}>
                <td className="px-3 w-14"><div className={`size-4 rounded-sm mx-auto ${bar}`} /></td>
                <td className="px-3 min-w-[190px]">
                  <div className={`h-3 rounded-full ${barStrong}`} style={{ width: `${w1}%` }} />
                  <div className={`h-2.5 rounded-full mt-2 ${bar}`} style={{ width: `${w2}%` }} />
                </td>
                <td className="px-3 min-w-[150px]">
                  <div className="flex items-center gap-2">
                    <div className={`size-7 rounded-lg flex-none ${bar}`} />
                    <div className={`h-2.5 rounded-full ${bar}`} style={{ width: `${w3}%` }} />
                  </div>
                </td>
                <td className="px-3 min-w-[210px]">
                  <div className="flex gap-1.5">
                    <div className={`h-5 w-14 rounded-md ${bar}`} />
                    <div className={`h-5 w-10 rounded-md ${bar}`} />
                    <div className={`h-5 w-12 rounded-md ${bar}`} />
                  </div>
                </td>
                <td className="px-3"><div className={`h-5 w-14 rounded-md ${bar}`} /></td>
                <td className="px-3"><div className={`h-2.5 w-10 rounded-full mx-auto ${bar}`} /></td>
                <td className="px-3"><div className={`size-4 rounded-sm mx-auto ${bar}`} /></td>
                <td className="px-3"><div className={`h-2.5 rounded-full ${bar}`} style={{ width: `${w4 + 20}%` }} /></td>
                <td className="px-3"><div className={`h-7 w-24 rounded-lg ml-auto ${bar}`} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function App() {
  // Load saved settings from local-first storage
  const initialSettings = useMemo(() => loadCachedSettings(), []);
  const initialFilters = useMemo(() => loadCachedFilters(), []);

  // Jobs dataset & loading states
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedTimelineDate, setSelectedTimelineDate] = useState(null);

  // Settings states: theme, newWithinDays, showAnalyticsDeck, sorting
  const [theme, setTheme] = useState(initialSettings.theme);
  const [newWithinDays, setNewWithinDays] = useState(initialSettings.newWithinDays);
  const [showAnalyticsDeck, setShowAnalyticsDeck] = useState(initialSettings.showAnalyticsDeck);
  const [sortColumn, setSortColumn] = useState(initialSettings.sortColumn);
  const [sortDirection, setSortDirection] = useState(initialSettings.sortDirection);

  // Filter states: activeTab, search, categories, experience, skill, modes, toggles
  const [activeTab, setActiveTab] = useState(initialFilters.activeTab);
  const [searchQuery, setSearchQuery] = useState(initialFilters.searchQuery);
  const [categoryFilter, setCategoryFilter] = useState(initialFilters.categoryFilter);
  const [experienceFilter, setExperienceFilter] = useState(initialFilters.experienceFilter);
  const [selectedSkill, setSelectedSkill] = useState(initialFilters.selectedSkill);
  const [modeFilter, setModeFilter] = useState(initialFilters.modeFilter);
  const [typeFilter, setTypeFilter] = useState(initialFilters.typeFilter);
  const [appearedFilter, setAppearedFilter] = useState(initialFilters.appearedFilter);
  // Preset ranges are relative to today, so recompute them on every load
  // instead of trusting dates saved on an earlier day. Only a custom range
  // keeps its stored dates.
  const initialDeadlinePreset = initialFilters.deadlinePreset || 'week_7d';
  const initialDeadlineRange = initialDeadlinePreset === 'custom'
    ? { start: initialFilters.deadlineStartDate || '', end: initialFilters.deadlineEndDate || '' }
    : deadlinePresetRange(initialDeadlinePreset);
  const [deadlinePreset, setDeadlinePreset] = useState(initialDeadlinePreset);
  const [deadlineStartDate, setDeadlineStartDate] = useState(initialDeadlineRange.start);
  const [deadlineEndDate, setDeadlineEndDate] = useState(initialDeadlineRange.end);
  const [hideApplied, setHideApplied] = useState(initialFilters.hideApplied || false);
  const [onlyApplied, setOnlyApplied] = useState(initialFilters.onlyApplied || false);
  const [hidePassed, setHidePassed] = useState(initialFilters.hidePassed || false);
  const [onlyPassed, setOnlyPassed] = useState(initialFilters.onlyPassed || false);
  const [hasEmailFilter, setHasEmailFilter] = useState(initialFilters.hasEmailFilter);

  // JD Drawer Modal state
  const [selectedJd, setSelectedJd] = useState(null);
  const [jdContent, setJdContent] = useState('');
  const [jdLoading, setJdLoading] = useState(false);
  const [copiedJd, setCopiedJd] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState('');

  // Landing page: shown at "/", skipped at "/#board". It lives in its own
  // layer above the dashboard, so nothing below needs to know about it.
  const [landingOpen, setLandingOpen] = useState(() => window.location.hash !== '#board');
  useEffect(() => {
    const sync = () => setLandingOpen(window.location.hash !== '#board');
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  // The board needs a Google sign-in; the landing page is open to everyone.
  const { user, clientId, error: authError, check: checkAuth, signIn, signOut } = useAuth();
  const pendingJobRef = useRef(null); // a landing page card clicked before signing in

  const isDark = theme === 'dark';

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const updateNewWithinDays = (days) => {
    const valid = Math.max(0, parseInt(days) || 0);
    setNewWithinDays(valid);
  };

  // -------------------------------------------------------------
  // Powerful Cache: Auto-save Settings & Filters on change
  // -------------------------------------------------------------
  useEffect(() => {
    saveCachedSettings({
      theme,
      newWithinDays,
      showAnalyticsDeck,
      sortColumn,
      sortDirection
    });
  }, [theme, newWithinDays, showAnalyticsDeck, sortColumn, sortDirection]);

  useEffect(() => {
    saveCachedFilters({
      activeTab,
      searchQuery,
      categoryFilter,
      experienceFilter,
      selectedSkill,
      modeFilter,
      typeFilter,
      appearedFilter,
      deadlinePreset,
      deadlineStartDate,
      deadlineEndDate,
      hideApplied,
      onlyApplied,
      hidePassed,
      onlyPassed,
      hasEmailFilter
    });
  }, [
    activeTab,
    searchQuery,
    categoryFilter,
    experienceFilter,
    selectedSkill,
    modeFilter,
    typeFilter,
    appearedFilter,
    deadlinePreset,
    deadlineStartDate,
    deadlineEndDate,
    hideApplied,
    onlyApplied,
    hidePassed,
    onlyPassed,
    hasEmailFilter
  ]);

  // -------------------------------------------------------------
  // Persistent Scroll Retention (preserves window scroll position
  // across page reloads, browser refreshes, filters & background sync)
  // -------------------------------------------------------------
  useEffect(() => {
    let timer = null;
    const handleScroll = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        saveCachedScrollPosition(window.scrollY);
      }, 80);
    };

    const handleBeforeUnload = () => {
      saveCachedScrollPosition(window.scrollY);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  const isScrollRestoredRef = useRef(false);
  useEffect(() => {
    if (jobs.length > 0 && !isScrollRestoredRef.current) {
      const savedScroll = loadCachedScrollPosition();
      if (savedScroll > 0) {
        requestAnimationFrame(() => {
          setTimeout(() => {
            window.scrollTo({ top: savedScroll, behavior: 'instant' });
            isScrollRestoredRef.current = true;
          }, 50);
        });
      } else {
        isScrollRestoredRef.current = true;
      }
    }
  }, [jobs.length]);

  // Dynamic system today reference date: normalized benchmarks (Local & UTC)
  const todayDate = useMemo(() => new Date(), []);
  const todayDateOnly = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);
  const todayLocalIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);
  const todayUtcIso = useMemo(() => {
    const d = new Date();
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }, []);

  // -------------------------------------------------------------
  // Deadline Date Range Preset & Filter Handlers
  // -------------------------------------------------------------
  const handleDeadlinePresetChange = (preset) => {
    setDeadlinePreset(preset);
    if (preset === 'custom') return; // keep current dates; the user edits them inline
    const { start, end } = deadlinePresetRange(preset);
    setDeadlineStartDate(start);
    setDeadlineEndDate(end);
  };

  const handleCustomDeadlineChange = (field, val) => {
    setDeadlinePreset('custom');
    if (field === 'start') {
      setDeadlineStartDate(val);
    } else {
      setDeadlineEndDate(val);
    }
  };

  const clearDeadlineFilter = () => {
    setDeadlinePreset('all');
    setDeadlineStartDate('');
    setDeadlineEndDate('');
  };

  // -------------------------------------------------------------
  // Data Hydration Helper — `applied` comes ONLY from this browser's cookies
  // -------------------------------------------------------------
  const hydrateJobItems = (rawData) => {
    const appliedSet = loadAppliedSet();
    const currentTime = Date.now();

    // Determine latest scrape date present across the dataset
    let latestAppearedDateIso = '';
    rawData.forEach((item) => {
      const raw = item.appeard_datetime || item.appeared_datetime;
      if (raw) {
        const iso = String(raw).slice(0, 10);
        if (iso > latestAppearedDateIso) latestAppearedDateIso = iso;
      }
    });

    const hydrated = rawData.map((item, index) => {
      // Progress is per-browser: any `applied` field in the dataset is ignored.
      const isApplied = isAppliedInSet(appliedSet, item.live_url);

      // Calculate deadline ISO if missing (supporting Bengali ordinals e.g. 4ঠা November)
      const deadlineIso =
        inferDeadlineIso(item.deadline, item.appeard_datetime || item.appeared_datetime) ||
        item.deadline_iso || '';

      // Deadline urgency & Delisted / Disappeared detection
      let deadlineDiffDays = null;
      let isPastDeadline = false;
      let isClosingToday = false;
      if (deadlineIso) {
        const parts = deadlineIso.split('-').map(Number);
        const dDate = new Date(parts[0], parts[1] - 1, parts[2]);
        const diffMs = dDate.getTime() - todayDateOnly.getTime();
        deadlineDiffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
        isPastDeadline = deadlineDiffDays < 0;
        isClosingToday = deadlineDiffDays === 0;
      }

      const isDelisted = Boolean(
        item.disappeared_datetime &&
        String(item.disappeared_datetime).trim() !== '' &&
        item.disappeared_datetime !== 'N/A'
      );
      // Calendar deadline expired OR delisted by employer
      const isDeadlinePassed = isPastDeadline || isDelisted;
      const isDeadlineSoon = !isDelisted && !isPastDeadline && deadlineDiffDays !== null && deadlineDiffDays >= 0 && deadlineDiffDays <= 3;

      const deadline_display = formatMonth3Ltr(item.deadline);

      // Appeared Date & Exact Days Old Calculation (supports both appeard_datetime and appeared_datetime)
      let daysOld = 0;
      let isAppearedToday = false;
      let appearedDateIso = '';
      const rawAppDateStr = item.appeard_datetime || item.appeared_datetime;
      if (rawAppDateStr) {
        try {
          const appDate = new Date(rawAppDateStr);
          const year = appDate.getFullYear();
          const month = String(appDate.getMonth() + 1).padStart(2, '0');
          const day = String(appDate.getDate()).padStart(2, '0');
          appearedDateIso = `${year}-${month}-${day}`;

          const diffMs = currentTime - appDate.getTime();
          const elapsedHours = diffMs / (1000 * 60 * 60);
          const appDateOnly = new Date(appDate.getFullYear(), appDate.getMonth(), appDate.getDate());
          const localCalDays = Math.round((todayDateOnly.getTime() - appDateOnly.getTime()) / (1000 * 60 * 60 * 24));

          // Robust check for "Appeared Today":
          // 1. Elapsed hours < 24 (discovered within the last 24 hours)
          // 2. Calendar day matches today locally (localCalDays <= 0)
          // 3. Calendar day matches today in UTC (appearedDateIso === todayUtcIso)
          // 4. Matches latest batch in dataset and < 36 hours old (timezone & midnight boundary resilient)
          if (
            elapsedHours < 24 ||
            localCalDays <= 0 ||
            appearedDateIso === todayLocalIso ||
            appearedDateIso === todayUtcIso ||
            (appearedDateIso === latestAppearedDateIso && elapsedHours < 36)
          ) {
            daysOld = 0;
            isAppearedToday = true;
          } else {
            daysOld = Math.max(1, Math.floor(elapsedHours / 24));
          }
        } catch {}
      }

      // Disappeared Date Calculation
      let disappearedDateIso = '';
      let isDisappearedToday = false;
      const rawDisDateStr = item.disappeared_datetime;
      if (rawDisDateStr && rawDisDateStr !== 'N/A' && String(rawDisDateStr).trim() !== '') {
        try {
          const disDate = new Date(rawDisDateStr);
          const year = disDate.getFullYear();
          const month = String(disDate.getMonth() + 1).padStart(2, '0');
          const day = String(disDate.getDate()).padStart(2, '0');
          disappearedDateIso = `${year}-${month}-${day}`;
          if (
            disappearedDateIso === todayLocalIso ||
            disappearedDateIso === todayUtcIso
          ) {
            isDisappearedToday = true;
          }
        } catch {}
      }

      // Clean direct apply URL
      const directApplyUrl = item.direct_apply_url && item.direct_apply_url !== 'N/A'
        ? item.direct_apply_url
        : item.live_url;

      // Clean email
      const email = item.email && item.email !== 'N/A' ? item.email.trim() : '';

      // Skills array
      const skillsList = item.skills
        ? item.skills.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      return {
        ...item,
        originalIndex: index + 1,
        applied: isApplied,
        deadline_iso: deadlineIso,
        deadlineDiffDays,
        deadline_display,
        isDelisted,
        isPastDeadline,
        isClosingToday,
        isDeadlineSoon,
        isDeadlinePassed,
        daysOld,
        isAppearedToday,
        appearedDateIso,
        disappearedDateIso,
        isDisappearedToday,
        direct_apply_url: directApplyUrl,
        email,
        skillsList,
        salaryInfo: parseSalary(item.salary),
        company_logo: item.company_logo || ''
      };
    });

    return hydrated;
  };

  // -------------------------------------------------------------
  // Data fetching. Supabase (/api/jobs) is the live catalog of core listing
  // fields; the static jobs.json shipped with each deploy carries the rich
  // taxonomy (category, skills, email, logo). Both load in parallel, live
  // values win, and the static file only fills in what Supabase lacks.
  // Progress (applied) lives in this browser's cookies and never leaves it.
  // -------------------------------------------------------------
  const dataSignatureRef = useRef('');

  const fetchJsonSafe = async (url) => {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    // An SPA rewrite can answer a missing file with index.html and a 200.
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
    return res.json();
  };

  const mergeCatalog = (liveRows, staticRows) => {
    if (!staticRows || staticRows.length === 0) return liveRows;
    const byUrl = new Map(staticRows.map((j) => [j.live_url, j]));
    return liveRows.map((row) => {
      const extra = byUrl.get(row.live_url);
      if (!extra) return row;
      const merged = { ...extra };
      for (const [k, v] of Object.entries(row)) {
        // Live lifecycle state always wins, even when empty (= still listed).
        if (v !== null && v !== undefined) merged[k] = v;
        else if (k === 'disappeared_datetime') merged[k] = '';
      }
      return merged;
    });
  };

  const fetchJobs = async ({ background = false } = {}) => {
    // 1. Local-first: render the cached catalog immediately.
    let hasRenderedFromCache = false;
    if (!background) {
      const cached = loadCachedJobsData();
      if (cached && cached.jobs.length > 0) {
        setJobs(hydrateJobItems(cached.jobs));
        dataSignatureRef.current = catalogSignature(cached.jobs);
        setLoading(false);
        hasRenderedFromCache = true;
        if (!cached.isStale) return; // fresh enough: skip the network
      }
    }
    if (!background && !hasRenderedFromCache) setLoading(true);
    setError(null);

    try {
      const liveP = fetchJsonSafe('/api/jobs').catch(() => null);
      const staticP = fetchJsonSafe('./jobs.json').catch(() => null);

      // Cold visit with nothing on screen: paint the static catalog as soon as
      // it arrives (it's a CDN file, much faster than the Supabase round-trip);
      // the live data reconciles below and re-renders only if it differs.
      if (!hasRenderedFromCache && !background) {
        staticP.then((rows) => {
          if (Array.isArray(rows) && rows.length > 0 && !dataSignatureRef.current) {
            dataSignatureRef.current = catalogSignature(rows);
            setJobs(hydrateJobItems(rows));
            setLoading(false);
          }
        });
      }

      const [liveValue, staticValue] = await Promise.all([liveP, staticP]);
      const liveRows = Array.isArray(liveValue?.data) ? liveValue.data : null;
      const staticRows = Array.isArray(staticValue) ? staticValue : null;

      let rawData = null;
      if (liveRows && liveRows.length > 0) rawData = mergeCatalog(liveRows, staticRows);
      else if (staticRows && staticRows.length > 0) rawData = staticRows;

      if (!rawData) {
        if (!hasRenderedFromCache && !background) {
          throw new Error('Could not load job listings. Please check your connection and reload.');
        }
        return;
      }

      // Skip the re-render (and the whole-table diff) when nothing changed.
      const signature = catalogSignature(rawData);
      saveCachedJobsData(rawData);
      if (signature === dataSignatureRef.current) return;
      dataSignatureRef.current = signature;
      setJobs(hydrateJobItems(rawData));
    } catch (err) {
      console.error(err);
      if (!hasRenderedFromCache && !background) setError(err.message);
    } finally {
      if (!background) setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
    // Background refresh every 5 minutes, only while the tab is visible.
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchJobs({ background: true });
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // -------------------------------------------------------------
  // Applied State Persistence (Strictly Browser Cache per Person)
  // -------------------------------------------------------------
  const persistJobsApplied = (nextJobs) => {
    // Start from what's stored so progress on roles missing from the current
    // dataset survives; then apply the visible rows' state on top.
    const next = loadAppliedSet();
    nextJobs.forEach((j) => {
      if (!j.live_url) return;
      const tok = appliedToken(j.live_url);
      if (j.applied) next.add(tok);
      else next.delete(tok);
    });
    saveAppliedSet(next);
  };

  // Toggle applied checkbox (cookie-only progress - zero network writes)
  const toggleApplied = (liveUrl) => {
    let nextState = false;
    setJobs((prev) => {
      const next = prev.map((j) => {
        if (j.live_url === liveUrl) {
          nextState = !j.applied;
          return { ...j, applied: nextState };
        }
        return j;
      });
      persistJobsApplied(next);
      return next;
    });

    setSelectedJd((prev) => {
      if (prev && prev.live_url === liveUrl) {
        return { ...prev, applied: nextState };
      }
      return prev;
    });
  };

  // Auto mark applied as true when clicking Direct Apply
  const markAsApplied = (liveUrl) => {
    setJobs((prev) => {
      const next = prev.map((j) => (j.live_url === liveUrl ? { ...j, applied: true } : j));
      persistJobsApplied(next);
      return next;
    });

    setSelectedJd((prev) => {
      if (prev && prev.live_url === liveUrl) {
        return { ...prev, applied: true };
      }
      return prev;
    });
  };

  // -------------------------------------------------------------
  // Open targeted JD with Powerful Local-First Text Caching
  // -------------------------------------------------------------
  const handleOpenJd = async (job) => {
    setSelectedJd(job);
    setJdLoading(true);
    setJdContent('');
    setCopiedJd(false);

    // Powerful Cache check: don't fetch same text twice!
    const cachedText = loadCachedJdText(job.local_txt_url);
    if (cachedText) {
      setJdContent(cachedText);
      setJdLoading(false);
      return;
    }

    try {
      const res = await fetch(`./${job.local_txt_url}`);
      if (res.ok) {
        let text = await res.text();
        text = text.replace(/এপ্লাই\s*করুন/g, '').trim();
        setJdContent(text);
        saveCachedJdText(job.local_txt_url, text);
      } else {
        setJdContent(`Targeted JD text not found at ${job.local_txt_url}.\nPlease visit live link: ${job.live_url}`);
      }
    } catch (e) {
      setJdContent(`Failed to read targeted JD text: ${e.message}\nLink: ${job.live_url}`);
    } finally {
      setJdLoading(false);
    }
  };

  const handleCopyJd = () => {
    if (jdContent) {
      navigator.clipboard.writeText(jdContent);
      setCopiedJd(true);
      setTimeout(() => setCopiedJd(false), 2000);
    }
  };

  const handleCopyEmail = (e, email) => {
    e.stopPropagation();
    if (email) {
      navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      setTimeout(() => setCopiedEmail(''), 2000);
    }
  };

  // Interactive column sorting handler
  const handleSort = (columnKey) => {
    if (sortColumn === columnKey) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(columnKey);
      setSortDirection('asc');
    }
  };

  // Analytics Stats and Aggregations (Real Daily Dynamics, Job Types & Posts Lifecycle)
  const stats = useMemo(() => {
    const total = jobs.length;
    const active = jobs.filter((j) => !j.disappeared_datetime).length;
    const applied = jobs.filter((j) => j.applied).length;
    const appliedRate = total > 0 ? Math.round((applied / total) * 100) : 0;
    
    const appearedTodayCount = jobs.filter((j) => j.isAppearedToday || j.daysOld === 0).length;
    const newRolesCount = jobs.filter((j) => j.isAppearedToday || j.daysOld <= newWithinDays).length;

    const deadlineSoon = jobs.filter((j) => j.isDeadlineSoon).length;
    // Strict calendar deadline expired count (elapsed past deadline)
    const deadlinePassed = jobs.filter((j) => j.isPastDeadline).length;
    // Delisted / removed by company before or on deadline
    const delistedCount = jobs.filter((j) => j.isDelisted).length;
    // Closing today (0 days remaining)
    const closingTodayCount = jobs.filter((j) => j.isClosingToday).length;
    // Total closed or delisted jobs
    const closedCount = jobs.filter((j) => j.isPastDeadline || j.isDelisted).length;

    const remote = jobs.filter((j) => j.remote_onsite === 'Remote').length;
    const onsite = jobs.filter((j) => j.remote_onsite === 'Onsite').length;
    const hybrid = jobs.filter((j) => j.remote_onsite === 'Hybrid').length;

    const withEmail = jobs.filter((j) => j.email).length;
    const withDirectApply = jobs.filter((j) => !isOstadLink(j.direct_apply_url)).length;

    // Daily Appeared vs Disappeared Dynamics Mapping
    const dailyDynamicsMap = {};
    jobs.forEach((j) => {
      if (j.appearedDateIso) {
        if (!dailyDynamicsMap[j.appearedDateIso]) {
          dailyDynamicsMap[j.appearedDateIso] = { date: j.appearedDateIso, appeared: 0, disappeared: 0 };
        }
        dailyDynamicsMap[j.appearedDateIso].appeared += 1;
      }
      if (j.disappearedDateIso) {
        if (!dailyDynamicsMap[j.disappearedDateIso]) {
          dailyDynamicsMap[j.disappearedDateIso] = { date: j.disappearedDateIso, appeared: 0, disappeared: 0 };
        }
        dailyDynamicsMap[j.disappearedDateIso].disappeared += 1;
      }
    });

    const maxDailyAppeared = Math.max(1, ...Object.values(dailyDynamicsMap).map((d) => d.appeared));
    const maxDailyDisappeared = Math.max(1, ...Object.values(dailyDynamicsMap).map((d) => d.disappeared));
    const maxDailyFlux = Math.max(maxDailyAppeared, maxDailyDisappeared);

    const dailyTimeline = Object.values(dailyDynamicsMap)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => {
        const net = d.appeared - d.disappeared;
        let label = d.date;
        try {
          const parts = d.date.split('-');
          const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
          label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        } catch {}
        return {
          ...d,
          label,
          net,
          appearedHeightPct: Math.max(12, Math.round((d.appeared / maxDailyFlux) * 100)),
          disappearedHeightPct: Math.max(12, Math.round((d.disappeared / maxDailyFlux) * 100)),
          isToday: d.date === todayLocalIso || d.date === todayUtcIso
        };
      });

    const disappearedTodayCount = jobs.filter((j) => j.isDisappearedToday).length;
    const netToday = appearedTodayCount - disappearedTodayCount;

    // Categories breakdown
    const categoryCounts = {};
    jobs.forEach((j) => {
      const cat = j.category || 'Other';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });
    const categoriesSorted = Object.entries(categoryCounts)
      .sort((a, b) => b[1] - a[1]);

    // Job Types / Employment Type breakdown
    const employmentTypeCounts = {
      'Full Time': 0,
      'Part Time': 0,
      'Contractual': 0,
      'Internship': 0
    };
    jobs.forEach((j) => {
      const emp = j.employment_type || 'Full Time';
      let matched = false;
      for (const k of Object.keys(employmentTypeCounts)) {
        if (emp.toLowerCase().includes(k.toLowerCase())) {
          employmentTypeCounts[k] = (employmentTypeCounts[k] || 0) + 1;
          matched = true;
          break;
        }
      }
      if (!matched) {
        employmentTypeCounts[emp] = (employmentTypeCounts[emp] || 0) + 1;
      }
    });

    const workModeCounts = {
      Remote: remote,
      Onsite: onsite,
      Hybrid: hybrid
    };

    // Experience breakdown
    const experienceCounts = {
      'Internship / Trainee': 0,
      'Entry / Junior': 0,
      'Mid Level': 0,
      'Senior Level': 0
    };
    jobs.forEach((j) => {
      const exp = j.experience_level || 'Mid Level';
      experienceCounts[exp] = (experienceCounts[exp] || 0) + 1;
    });

    // Top Skills breakdown
    const skillCounts = {};
    jobs.forEach((j) => {
      j.skillsList.forEach((s) => {
        skillCounts[s] = (skillCounts[s] || 0) + 1;
      });
    });
    const topSkills = Object.entries(skillCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16);

    return {
      total,
      active,
      applied,
      appliedRate,
      newRolesCount,
      appearedTodayCount,
      disappearedTodayCount,
      netToday,
      deadlineSoon,
      deadlinePassed,
      delistedCount,
      closingTodayCount,
      closedCount,
      remote,
      onsite,
      hybrid,
      withEmail,
      withDirectApply,
      dailyTimeline,
      employmentTypeCounts,
      workModeCounts,
      categoriesSorted,
      experienceCounts,
      topSkills
    };
  }, [jobs, newWithinDays]);

  // Unique lists for filter dropdowns
  const availableCategories = useMemo(() => {
    const set = new Set();
    jobs.forEach((j) => {
      if (j.category) set.add(j.category);
    });
    return Array.from(set).sort();
  }, [jobs]);

  const availableExperiences = useMemo(() => {
    return ['Internship / Trainee', 'Entry / Junior', 'Mid Level', 'Senior Level'];
  }, []);

  // Dynamically group appeared dates present in dataset
  const availableAppearedDates = useMemo(() => {
    const counts = {};
    jobs.forEach((j) => {
      if (j.appearedDateIso) {
        counts[j.appearedDateIso] = (counts[j.appearedDateIso] || 0) + 1;
      }
    });
    return Object.entries(counts).sort((a, b) => b[0].localeCompare(a[0]));
  }, [jobs]);

  // Filtered and Sorted Jobs
  // Typing stays responsive: the 900-row filter runs at lower priority.
  const deferredSearch = useDeferredValue(searchQuery);
  const searchTerm = deferredSearch.trim().toLowerCase();

  const filteredJobs = useMemo(() => {
    return jobs
      .filter((job) => {
        // Tab Filter
        if (activeTab === 'today' && !job.isAppearedToday && job.daysOld !== 0) return false;
        if (activeTab === 'new_roles' && !job.isAppearedToday && job.daysOld > newWithinDays) return false;
        if (activeTab === 'deadline_soon' && !job.isDeadlineSoon) return false;
        if ((activeTab === 'deadline_passed' || activeTab === 'closed') && !job.isDeadlinePassed) return false;
        if (activeTab === 'applied' && !job.applied) return false;

        // Quick Toggles: Hide / Only Applied & Hide / Only Passed (Closed)
        if (hideApplied && job.applied) return false;
        if (onlyApplied && !job.applied) return false;
        if (hidePassed && job.isDeadlinePassed) return false;
        if (onlyPassed && !job.isDeadlinePassed) return false;

        // Appeared Date Filter (dynamic)
        if (appearedFilter === 'today' && !job.isAppearedToday && job.daysOld !== 0) return false;
        if (appearedFilter !== 'all' && appearedFilter !== 'today' && job.appearedDateIso !== appearedFilter) return false;

        // Search Query
        if (searchTerm) {
          const q = searchTerm;
          const match =
            job.title?.toLowerCase().includes(q) ||
            job.company?.toLowerCase().includes(q) ||
            job.category?.toLowerCase().includes(q) ||
            job.experience_level?.toLowerCase().includes(q) ||
            job.skills?.toLowerCase().includes(q) ||
            job.email?.toLowerCase().includes(q) ||
            job.salary?.toLowerCase().includes(q) ||
            job.deadline?.toLowerCase().includes(q) ||
            job.remote_onsite?.toLowerCase().includes(q) ||
            job.employment_type?.toLowerCase().includes(q);
          if (!match) return false;
        }

        // Category Filter
        if (categoryFilter !== 'all' && job.category !== categoryFilter) return false;

        // Experience Filter
        if (experienceFilter !== 'all' && job.experience_level !== experienceFilter) return false;

        // Selected Skill Filter
        if (selectedSkill && !job.skillsList.some((s) => s.toLowerCase() === selectedSkill.toLowerCase())) {
          return false;
        }

        // Email filter
        if (hasEmailFilter && !job.email) return false;

        // Secondary Filters
        if (modeFilter !== 'all' && job.remote_onsite !== modeFilter) return false;
        if (typeFilter !== 'all' && !job.employment_type?.toLowerCase().includes(typeFilter.toLowerCase())) return false;

        // Daily Timeline Click Filter
        if (selectedTimelineDate && job.appearedDateIso !== selectedTimelineDate && job.disappearedDateIso !== selectedTimelineDate) return false;

        // Deadline Date Range Filtering
        if (deadlineStartDate && (!job.deadline_iso || job.deadline_iso < deadlineStartDate)) return false;
        if (deadlineEndDate && (!job.deadline_iso || job.deadline_iso > deadlineEndDate)) return false;

        return true;
      })
      .sort((a, b) => {
        let result = 0;
        if (sortColumn === 'index') {
          result = (a.originalIndex || 0) - (b.originalIndex || 0);
        } else if (sortColumn === 'applied') {
          const aVal = a.applied ? 1 : 0;
          const bVal = b.applied ? 1 : 0;
          result = aVal - bVal;
        } else if (sortColumn === 'title') {
          result = (a.title || '').localeCompare(b.title || '');
        } else if (sortColumn === 'company') {
          result = (a.company || '').localeCompare(b.company || '');
        } else if (sortColumn === 'skills') {
          result = (a.skillsList?.length || 0) - (b.skillsList?.length || 0);
        } else if (sortColumn === 'mode') {
          result = (a.remote_onsite || '').localeCompare(b.remote_onsite || '');
        } else if (sortColumn === 'salary') {
          // Unstated / qualitative salaries stay below real amounts in both directions.
          const rank = (s) => (s.kind === 'amount' ? 0 : s.kind === 'text' ? 1 : 2);
          const ra = rank(a.salaryInfo);
          const rb = rank(b.salaryInfo);
          if (ra !== rb) return ra - rb;
          result = compareSalary(a.salaryInfo, b.salaryInfo);
        } else if (sortColumn === 'email') {
          const aHasEmail = a.email ? 1 : 0;
          const bHasEmail = b.email ? 1 : 0;
          if (aHasEmail !== bHasEmail) {
            result = aHasEmail - bHasEmail;
          } else {
            result = (a.email || '').localeCompare(b.email || '');
          }
        } else if (sortColumn === 'deadline') {
          const aDate = a.deadline_iso || '9999-99-99';
          const bDate = b.deadline_iso || '9999-99-99';
          result = aDate.localeCompare(bDate);
        } else if (sortColumn === 'appeared') {
          const aDate = a.appeard_datetime || a.appeared_datetime || '';
          const bDate = b.appeard_datetime || b.appeared_datetime || '';
          result = aDate.localeCompare(bDate);
        }

        return sortDirection === 'asc' ? result : -result;
      });
  }, [
    jobs,
    activeTab,
    newWithinDays,
    hideApplied,
    onlyApplied,
    hidePassed,
    onlyPassed,
    appearedFilter,
    searchTerm,
    categoryFilter,
    experienceFilter,
    selectedSkill,
    hasEmailFilter,
    modeFilter,
    typeFilter,
    selectedTimelineDate,
    deadlineStartDate,
    deadlineEndDate,
    sortColumn,
    sortDirection
  ]);

  // -------------------------------------------------------------
  // Incremental rendering: each row is heavy (logo zoom, badges, actions),
  // so mount the first batch immediately and extend it as the user nears
  // the bottom, instead of mounting every row up front.
  // -------------------------------------------------------------
  const [renderLimit, setRenderLimit] = useState(() =>
    Math.max(ROW_BATCH, Math.ceil(loadCachedScrollPosition() / ROW_PITCH_PX) + 10)
  );
  const loadMoreRef = useRef(null);
  const filterKey = [
    activeTab, newWithinDays, hideApplied, onlyApplied, hidePassed, onlyPassed, appearedFilter,
    searchTerm, categoryFilter, experienceFilter, selectedSkill, hasEmailFilter, modeFilter,
    typeFilter, selectedTimelineDate, deadlineStartDate, deadlineEndDate, sortColumn, sortDirection
  ].join('\u0001');
  const firstFilterKeyRef = useRef(filterKey);
  useEffect(() => {
    // A new filter/sort starts from the first batch (but not on first mount,
    // where the limit was sized to restore the saved scroll position).
    if (firstFilterKeyRef.current === filterKey) return;
    firstFilterKeyRef.current = null;
    setRenderLimit(ROW_BATCH);
  }, [filterKey]);

  const hasMoreRows = filteredJobs.length > renderLimit;
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMoreRows) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setRenderLimit((n) => n + ROW_BATCH);
      },
      { rootMargin: '1200px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMoreRows, renderLimit]);
  const visibleJobs = hasMoreRows ? filteredJobs.slice(0, renderLimit) : filteredJobs;

  // Reusable Sort Header Renderer for all table columns
  const renderSortHeader = (key, label, className = '') => {
    const isActive = sortColumn === key;
    return (
      <th
        key={key}
        role="columnheader"
        aria-sort={isActive ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
        onClick={() => handleSort(key)}
        className={`px-3 py-3 cursor-pointer select-none group transition-colors ${
          isActive ? 'text-brand-500 font-bold' : isDark ? 'hover:text-white' : 'hover:text-[#111113]'
        } ${className}`}
        title={`Sort by ${label} (${isActive && sortDirection === 'asc' ? 'Ascending' : 'Descending'})`}
      >
        <div className={`flex items-center gap-1.5 ${className.includes('text-center') ? 'justify-center' : ''}`}>
          <span>{label}</span>
          <span className="inline-flex items-center">
            {isActive ? (
              sortDirection === 'asc' ? (
                <ArrowUp className="size-3 text-brand-500" />
              ) : (
                <ArrowDown className="size-3 text-brand-500" />
              )
            ) : (
              <ArrowUpDown className="size-3 opacity-30 group-hover:opacity-80 transition-opacity" />
            )}
          </span>
        </div>
      </th>
    );
  };

  // Leaving the landing page, optionally straight into a job, category or tab.
  const enterBoard = (action) => {
    if (action?.category) setCategoryFilter(action.category);
    if (action?.tab) {
      setActiveTab(action.tab);
      setAppearedFilter(action.tab === 'today' ? 'today' : 'all');
    }
    if (action?.job) {
      if (user) handleOpenJd(action.job);
      else pendingJobRef.current = action.job;
    }
    if (window.location.hash !== '#board') window.location.hash = 'board';
    setLandingOpen(false);
  };

  const handleCredential = async (credential) => {
    if (!(await signIn(credential))) return;
    fetchJobs({ background: true }); // the live catalog is only served once signed in
    if (pendingJobRef.current) handleOpenJd(pendingJobRef.current);
    pendingJobRef.current = null;
  };

  const handleSignOut = async () => {
    if (await signOut()) setSelectedJd(null);
  };

  const openLanding = () => {
    pendingJobRef.current = null;
    window.history.pushState(null, '', window.location.pathname + window.location.search);
    setLandingOpen(true);
  };

  return (
    <>
    <LandingGate
      open={landingOpen}
      onFail={() => setLandingOpen(false)}
      jobs={jobs}
      stats={stats}
      loading={loading}
      isDark={isDark}
      onToggleTheme={toggleTheme}
      onEnter={enterBoard}
    />
    {!user && (
      <SignInGate
        active={!landingOpen}
        isDark={isDark}
        clientId={clientId}
        error={authError}
        onCredential={handleCredential}
        onRetry={checkAuth}
        onBack={openLanding}
      />
    )}
    <div
      inert={landingOpen || !user}
      className={`min-h-screen ${
        isDark ? 'bg-[#0B0B0C] text-zinc-100' : 'bg-[#F5F5F7] text-[#111113]'
      } font-sans selection:bg-brand-500 selection:text-white antialiased relative overflow-x-hidden transition-colors duration-200`}
    >
      {/* Main Container matching selector #root > div > div.relative.z-10.max-w-[1440px].mx-auto... */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
        
        {/* Top Header Section */}
        <header className="space-y-3">
          {/* Top Pill Nav */}
          {/* One row from 1400px up (the width at which six tabs fit beside the
              brand and buttons); below that the tabs drop to their own
              scrollable row, so nothing ever has to wrap. */}
          <div
            className={`rounded-[26px] min-[1400px]:rounded-full ${
              isDark ? 'bg-[#111113] border-white/10' : 'bg-[#ECECF0] border-[#DCDCE1] shadow-xs'
            } border px-3 sm:px-5 py-2.5 shadow-xl flex flex-wrap min-[1400px]:flex-nowrap items-center justify-between gap-x-4 gap-y-2.5 transition-colors duration-200`}
          >
            {/* Brand / Logo */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={openLanding}
                title="Back to the landing page"
                aria-label="Back to the landing page"
                className="size-9 rounded-full bg-linear-to-tr from-[#FF6B00] to-[#FFA34D] p-0.5 shadow-md shadow-orange-500/25 flex items-center justify-center shrink-0 transition-transform duration-200 hover:scale-105 active:scale-95"
              >
                <div
                  className={`size-full ${
                    isDark ? 'bg-[#0B0B0C]' : 'bg-[#F5F5F7]'
                  } rounded-full flex items-center justify-center`}
                >
                  <Briefcase className="size-4 text-brand-500" />
                </div>
              </button>
              <div className="flex items-center gap-2">
                <span
                  className={`text-base font-black tracking-tight ${
                    isDark ? 'text-white' : 'text-[#111113]'
                  } flex items-center gap-2`}
                >
                  NextRole
                  <span className="hidden sm:inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-mono bg-orange-500/15 text-[#D95300] dark:text-orange-400 border border-orange-500/25 font-bold">
                    Analytics SOTA
                  </span>
                </span>
                <span
                  className={`inline-flex max-md:hidden min-[1400px]:hidden whitespace-nowrap items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${
                    isDark
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                  title="Powerful Local-First Cache + Live Supabase Sync active"
                >
                  <ShieldCheck className="size-3 text-emerald-500" /> Local First · Cloud Synced
                </span>
              </div>
            </div>

            {/* Segmented Pill Tabs */}
            <nav
              aria-label="Role views"
              className="order-last min-[1400px]:order-none w-full min-[1400px]:w-auto min-[1400px]:flex-1 min-w-0 flex min-[1400px]:justify-center"
            >
              <div
                className={`flex items-center gap-1 p-1 w-full min-[1400px]:w-auto max-w-full overflow-x-auto no-scrollbar rounded-full border text-xs font-medium transition-colors ${
                  isDark ? 'bg-[#0B0B0C] border-white/10' : 'bg-[#E3E3E8] border-[#D2D2D7]'
                }`}
              >
              {[
                { id: 'all', label: 'All Roles', count: stats.total },
                {
                  id: 'today',
                  label: '✨ Appeared Today',
                  count: stats.appearedTodayCount,
                  dot: 'bg-emerald-500'
                },
                {
                  id: 'new_roles',
                  label: `New (≤${newWithinDays}d)`,
                  count: stats.newRolesCount,
                  dot: 'bg-orange-500'
                },
                { id: 'deadline_soon', label: 'Closing Soon', count: stats.deadlineSoon, dot: 'bg-amber-500' },
                { id: 'deadline_passed', label: stats.deadlinePassed > 0 ? `Passed (${stats.deadlinePassed})` : 'Closed / Delisted', count: stats.closedCount, dot: 'bg-rose-500' },
                { id: 'applied', label: 'Applied', count: stats.applied }
              ].map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={(event) => {
                      // keep the chosen tab in view when the strip is scrolled
                      event.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
                      setActiveTab(tab.id);
                      if (tab.id === 'today') {
                        setAppearedFilter('today');
                      } else {
                        setAppearedFilter('all');
                      }
                    }}
                    className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full transition-all flex items-center gap-1.5 ${
                      isActive
                        ? isDark
                          ? 'bg-white text-black font-bold shadow-md'
                          : 'bg-[#111113] text-white font-bold shadow-xs'
                        : isDark
                        ? 'text-zinc-400 hover:text-white hover:bg-white/5'
                        : 'text-[#424245] hover:text-[#111113] hover:bg-[#E8E8ED]'
                    }`}
                  >
                    {tab.dot && <span className={`size-1.5 rounded-full ${tab.dot}`} />}
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                          isActive
                            ? isDark
                              ? 'bg-black/15 text-black font-bold'
                              : 'bg-white/20 text-white font-bold'
                            : isDark
                            ? 'bg-white/10 text-zinc-300'
                            : 'bg-[#D2D2D7] text-[#111113] font-semibold'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
              </div>
            </nav>

            {/* Right Action Icons: Analytics Toggle, Theme Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Analytics Insights Toggle in Header */}
              <button
                onClick={() => setShowAnalyticsDeck((prev) => !prev)}
                className={`whitespace-nowrap px-3 py-1.5 rounded-full border text-xs font-semibold transition flex items-center gap-1.5 ${
                  showAnalyticsDeck
                    ? 'bg-brand-500 text-white border-brand-500'
                    : isDark
                    ? 'bg-[#1E1E21] hover:bg-[#2C2C30] text-zinc-300 border-white/10'
                    : 'bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#111113] border-[#DCDCE1]'
                }`}
                title="Toggle deep charts, funnel velocity & skills analytics"
              >
                <BarChart3 className="size-3.5 text-brand-500 group-hover:scale-110 transition" />
                <span className="hidden sm:inline">Analytics</span>
                {showAnalyticsDeck ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
              </button>

              {/* Theme Toggle (Offwhite / Dark) */}
              <button
                onClick={toggleTheme}
                className={`p-2 rounded-full border transition flex items-center justify-center ${
                  isDark
                    ? 'bg-[#1E1E21] hover:bg-[#2C2C30] text-amber-400 border-white/10'
                    : 'bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#111113] border-[#DCDCE1]'
                }`}
                title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                aria-label="Toggle Theme"
              >
                {isDark ? <Sun className="size-4 text-amber-400" /> : <Moon className="size-4 text-[#111113]" />}
              </button>

              {/* Signed-in account: click to sign out */}
              {user && (
                <button
                  onClick={handleSignOut}
                  className={`p-1 pr-2.5 rounded-full border transition flex items-center gap-1.5 ${
                    isDark
                      ? 'bg-[#1E1E21] hover:bg-[#2C2C30] text-zinc-300 border-white/10'
                      : 'bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#111113] border-[#DCDCE1]'
                  }`}
                  title={`Signed in as ${user.email}. Click to sign out.`}
                  aria-label={`Sign out ${user.email}`}
                >
                  {user.picture ? (
                    <img src={user.picture} alt="" referrerPolicy="no-referrer" className="size-6 rounded-full" />
                  ) : (
                    <span className="size-6 rounded-full bg-brand-500 text-white text-xs font-bold grid place-items-center">
                      {user.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <LogOut className="size-3.5" aria-hidden="true" />
                </button>
              )}

            </div>
          </div>

          {/* Executive Metric KPI Strip in Header */}
          <div
            className={`rounded-2xl ${
              isDark ? 'bg-[#111113] border-white/10' : 'bg-[#ECECF0] border-[#DCDCE1]'
            } border px-4 py-2.5 min-w-0 text-xs transition-colors`}
          >
            <div className="nr-scroll-fade flex items-center gap-3 sm:gap-4 pr-7 font-medium whitespace-nowrap overflow-x-auto no-scrollbar [&>*]:shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('all');
                  setAppearedFilter('all');
                }}
                className="flex items-center gap-1.5 font-bold hover:text-brand-500 transition cursor-pointer"
                title="Click to view all opportunities"
              >
                <Briefcase className="size-3.5 text-brand-500" />
                <span>{stats.total} Opportunities</span>
              </button>
              <span className="opacity-30">|</span>
              <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <TrendingUp className="size-3.5" />
                <span>{stats.active} Active</span>
              </span>
              <span className="opacity-30">|</span>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('today');
                  setAppearedFilter('today');
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setExperienceFilter('all');
                  setSelectedSkill('');
                  setHasEmailFilter(false);
                  setModeFilter('all');
                  setTypeFilter('all');
                }}
                className="flex items-center gap-1.5 text-[#5E5E63] dark:text-zinc-400 hover:text-brand-500 transition cursor-pointer group"
                title="Click to view all jobs discovered today"
              >
                <Sparkles className="size-3.5 text-orange-500 group-hover:scale-110 transition-transform" />
                <span className="font-bold text-[#D95300] dark:text-orange-400">
                  {stats.appearedTodayCount} Appeared Today
                </span>
                <span className="text-[10px] opacity-70">({stats.newRolesCount} ≤{newWithinDays}d)</span>
              </button>
              <span className="opacity-30">|</span>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('deadline_soon');
                  setAppearedFilter('all');
                }}
                className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 hover:text-brand-500 transition cursor-pointer"
                title="Click to view roles closing soon"
              >
                <Hourglass className="size-3.5" />
                <span>{stats.deadlineSoon} Closing Soon</span>
              </button>
              <span className="opacity-30">|</span>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('deadline_passed');
                  setAppearedFilter('all');
                }}
                className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 hover:text-brand-500 transition cursor-pointer"
                title={`${stats.deadlinePassed} deadlines expired, ${stats.delistedCount} delisted early`}
              >
                <CalendarX className="size-3.5" />
                <span>{stats.closedCount} Closed ({stats.deadlinePassed} Expired · {stats.delistedCount} Delisted)</span>
              </button>
              <span className="opacity-30">|</span>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('applied');
                  setAppearedFilter('all');
                }}
                className="flex items-center gap-1.5 text-brand-500 font-semibold hover:underline transition cursor-pointer"
                title="Click to view applied roles"
              >
                <CheckCircle2 className="size-3.5" />
                <span>{stats.applied} Applied ({stats.appliedRate}%)</span>
              </button>
              <span className="opacity-30">|</span>
              <button
                type="button"
                onClick={() => setHasEmailFilter((prev) => !prev)}
                className={`flex items-center gap-1.5 ${
                  hasEmailFilter ? 'text-brand-500 font-bold' : 'text-sky-600 dark:text-sky-400'
                } hover:underline transition cursor-pointer`}
                title="Click to toggle HR email filter"
              >
                <Mail className="size-3.5" />
                <span>{stats.withEmail} Direct Emails</span>
              </button>
            </div>
          </div>
        </header>

        {/* Collapsible Full Analytics Insights Deck */}
        {showAnalyticsDeck && (
          <div className="space-y-5 animate-in fade-in slide-in-from-top-4 duration-300">
            {/* Top Analytics Row: Daily Job Velocity Timeline & Posts Lifecycle */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Card 1: Daily Job Dynamics (Appeared vs Disappeared) */}
              <div
                className={`lg:col-span-8 rounded-[24px] ${
                  isDark ? 'bg-[#19191C] border-white/10' : 'bg-[#FFFFFF] border-[#E5E5EA] shadow-xs'
                } border p-6 flex flex-col justify-between transition-colors`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <TrendingUp className="size-5 text-brand-500" />
                      <h3 className={`text-base font-bold tracking-tight ${isDark ? 'text-white' : 'text-[#111113]'}`}>
                        Daily Job Velocity: Appeared vs Disappeared
                      </h3>
                    </div>
                    <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}`}>
                      Track real daily job appearance and disappearance flux. Click any date pillar to filter.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Legend */}
                    <div className={`flex items-center gap-3 text-xs px-3 py-1.5 rounded-full border ${
                      isDark ? 'bg-[#222226] border-white/10 text-zinc-300' : 'bg-[#F5F5F7] border-[#DCDCE1] text-[#424245]'
                    }`}>
                      <span className="flex items-center gap-1.5 font-medium">
                        <span className="size-2.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50" />
                        Appeared (+{stats.appearedTodayCount} today)
                      </span>
                      <span className="flex items-center gap-1.5 font-medium">
                        <span className="size-2.5 rounded-full bg-rose-500 shadow-xs shadow-rose-500/50" />
                        Disappeared (-{stats.disappearedTodayCount} today)
                      </span>
                    </div>

                    {selectedTimelineDate && (
                      <button
                        onClick={() => setSelectedTimelineDate(null)}
                        className="text-xs px-2.5 py-1 rounded-full bg-orange-500 text-white font-semibold flex items-center gap-1 hover:bg-orange-600 transition cursor-pointer"
                        title="Clear date filter"
                      >
                        <span>Date: {selectedTimelineDate}</span>
                        <X className="size-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Vertical Pill Bar Chart (Interactive Daily Flux Timeline) */}
                <div className="relative pt-6 pb-2">
                  <div
                    className={`flex items-end justify-between gap-2 h-48 px-2 overflow-x-auto pb-2 border-b ${
                      isDark ? 'border-white/10' : 'border-[#E5E5EA]'
                    }`}
                  >
                    {stats.dailyTimeline.map((item) => {
                      const isSelected = selectedTimelineDate === item.date;
                      return (
                        <div
                          key={item.date}
                          onClick={() => setSelectedTimelineDate(isSelected ? null : item.date)}
                          className={`flex-1 min-w-[54px] sm:min-w-[62px] flex flex-col items-center gap-2 group h-full justify-end cursor-pointer p-1.5 rounded-2xl transition-all ${
                            isSelected
                              ? 'bg-orange-500/15 ring-2 ring-[#FF6B00]'
                              : isDark
                              ? 'hover:bg-white/5'
                              : 'hover:bg-stone-200/60'
                          }`}
                          title={`Click to filter jobs for ${item.label} (${item.date})\n+${item.appeared} Appeared\n-${item.disappeared} Disappeared\nNet: ${item.net >= 0 ? '+' : ''}${item.net}`}
                        >
                          {/* Net Delta Badge */}
                          <span
                            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${
                              item.net > 0
                                ? 'text-emerald-500 bg-emerald-500/10'
                                : item.net < 0
                                ? 'text-rose-500 bg-rose-500/10'
                                : isDark
                                ? 'text-zinc-500 bg-zinc-800'
                                : 'text-stone-500 bg-stone-200'
                            }`}
                          >
                            {item.net >= 0 ? `+${item.net}` : item.net}
                          </span>

                          {/* Dual Paired Pillars: Appeared (Emerald) & Disappeared (Rose) */}
                          <div className="flex items-end gap-1 h-32 w-full justify-center">
                            {/* Appeared Bar */}
                            <div
                              className="w-2.5 sm:w-3 rounded-t-full bg-linear-to-t from-emerald-600 to-emerald-400 shadow-xs transition-all duration-300 group-hover:brightness-125"
                              style={{ height: `${item.appeared > 0 ? item.appearedHeightPct : 0}%` }}
                              title={`+${item.appeared} appeared`}
                            />
                            {/* Disappeared Bar */}
                            <div
                              className="w-2.5 sm:w-3 rounded-t-full bg-linear-to-t from-rose-600 to-rose-400 shadow-xs transition-all duration-300 group-hover:brightness-125"
                              style={{ height: `${item.disappeared > 0 ? item.disappearedHeightPct : 0}%` }}
                              title={`-${item.disappeared} disappeared`}
                            />
                          </div>

                          {/* Date Label */}
                          <span
                            className={`text-[10px] font-medium tracking-tight whitespace-nowrap transition ${
                              isSelected
                                ? 'text-brand-500 font-bold'
                                : item.isToday
                                ? isDark
                                  ? 'text-white font-bold'
                                  : 'text-stone-900 font-bold'
                                : isDark
                                ? 'text-zinc-400 group-hover:text-zinc-200'
                                : 'text-[#5E5E63] group-hover:text-[#111113]'
                            }`}
                          >
                            {item.label}
                            {item.isToday && <span className="text-emerald-500 ml-0.5">●</span>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Timeline Summary Metrics */}
                <div className={`mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs ${
                  isDark ? 'border-white/5 text-zinc-400' : 'border-[#E5E5EA] text-[#5E5E63]'
                }`}>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="flex items-center gap-1 font-mono">
                      <span className="font-semibold text-emerald-500">+{stats.appearedTodayCount}</span> appeared today
                    </span>
                    <span className="opacity-30">|</span>
                    <span className="flex items-center gap-1 font-mono">
                      <span className="font-semibold text-rose-500">-{stats.disappearedTodayCount}</span> disappeared today
                    </span>
                    <span className="opacity-30">|</span>
                    <span className="flex items-center gap-1 font-mono">
                      <span className={`font-bold ${stats.netToday >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {stats.netToday >= 0 ? `+${stats.netToday}` : stats.netToday}
                      </span> net velocity
                    </span>
                  </div>

                  <span className="text-[11px] font-medium">
                    {selectedTimelineDate ? `Filtering on ${selectedTimelineDate}` : 'Showing all timeline dates'}
                  </span>
                </div>
              </div>

              {/* Card 2: Posts Lifecycle & Realtime Cloud Sync */}
              <div
                className={`lg:col-span-4 rounded-[24px] ${
                  isDark ? 'bg-[#19191C] border-white/10' : 'bg-[#FFFFFF] border-[#E5E5EA] shadow-xs'
                } border p-6 flex flex-col justify-between transition-colors`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-semibold ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'} uppercase tracking-wider`}>
                      Posts Lifecycle
                    </span>
                    <span className="text-xs text-emerald-500 flex items-center gap-1.5 font-mono font-bold">
                      <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                      Live Sync Ready
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between mt-3">
                    <div>
                      <span className={`text-4xl font-black ${isDark ? 'text-white' : 'text-[#111113]'} tracking-tight`}>
                        {stats.total}
                      </span>
                      <span className={`text-xs ml-2 ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}`}>
                        Total Posts Tracked
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-xs font-semibold">
                      <TrendingUp className="size-3" /> {stats.active} Active
                    </span>
                  </div>
                </div>

                {/* Posts Breakdown Grid */}
                <div className="grid grid-cols-2 gap-2.5 my-4">
                  <div
                    className={`p-3 rounded-2xl ${
                      isDark ? 'bg-[#222226] border-white/5' : 'bg-[#F5F5F7] border-[#E5E5EA]'
                    } border`}
                  >
                    <span className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'} font-medium`}>
                      Direct Portals
                    </span>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-lg font-bold text-brand-500">{stats.withDirectApply}</span>
                      <span className="text-[10px] text-orange-600 font-bold bg-orange-500/10 px-1.5 py-0.5 rounded-full">
                        Verified
                      </span>
                    </div>
                  </div>

                  <div
                    className={`p-3 rounded-2xl ${
                      isDark ? 'bg-[#222226] border-white/5' : 'bg-[#F5F5F7] border-[#E5E5EA]'
                    } border`}
                  >
                    <span className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'} font-medium`}>
                      Delisted / Archived
                    </span>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-lg font-bold text-rose-500">{stats.delistedCount}</span>
                      <span className="text-[10px] text-rose-600 font-bold bg-rose-500/10 px-1.5 py-0.5 rounded-full">
                        Historical
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Analytics Row: 4 Specialized Cards (Job Types, Categories, Experience, Skills) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Card 3: Job Types & Work Modes */}
              <div
                className={`rounded-[24px] ${
                  isDark ? 'bg-[#19191C] border-white/10' : 'bg-[#FFFFFF] border-[#E5E5EA] shadow-xs'
                } border p-5 flex flex-col justify-between transition-colors`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Briefcase className="size-4 text-brand-500" />
                      <h4 className={`text-sm font-bold tracking-tight ${isDark ? 'text-white' : 'text-[#111113]'}`}>
                        Job Types & Modes
                      </h4>
                    </div>
                    {(typeFilter !== 'all' || modeFilter !== 'all') && (
                      <button
                        onClick={() => {
                          setTypeFilter('all');
                          setModeFilter('all');
                        }}
                        className={`text-[11px] ${isDark ? 'text-zinc-400 hover:text-white' : 'text-[#5E5E63] hover:text-[#111113]'} underline cursor-pointer`}
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Employment Types List */}
                  <div className="space-y-1.5 my-2">
                    <span className={`text-[10px] uppercase font-bold tracking-wider ${isDark ? 'text-zinc-500' : 'text-stone-500'}`}>
                      Employment Type
                    </span>
                    {Object.entries(stats.employmentTypeCounts).map(([type, count]) => {
                      const pct = Math.round((count / (stats.total || 1)) * 100);
                      const isSelected = typeFilter.toLowerCase() === type.toLowerCase();
                      return (
                        <button
                          key={type}
                          onClick={() => setTypeFilter(isSelected ? 'all' : type)}
                          className={`w-full p-2 rounded-xl border transition-all flex flex-col gap-1 text-left cursor-pointer ${
                            isSelected
                              ? 'bg-orange-500/15 border-orange-500 text-orange-600 font-bold'
                              : isDark
                              ? 'bg-[#222226] border-white/5 hover:border-white/20 text-zinc-300'
                              : 'bg-[#F5F5F7] border-[#E5E5EA] hover:border-stone-400 text-[#424245]'
                          }`}
                          title={`Click to filter by ${type}`}
                        >
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span className={isSelected ? (isDark ? 'text-white font-bold' : 'text-[#111113] font-bold') : ''}>
                              {type}
                            </span>
                            <div className="flex items-center gap-1.5 font-mono">
                              <span>{count}</span>
                              <span className={`text-[10px] px-1 py-0.2 rounded-full ${
                                isSelected ? 'bg-brand-500 text-white' : isDark ? 'bg-white/10' : 'bg-[#E3E3E8]'
                              }`}>
                                {pct}%
                              </span>
                            </div>
                          </div>
                          <div className={`w-full h-1 rounded-full overflow-hidden ${isDark ? 'bg-white/5' : 'bg-[#E3E3E8]'}`}>
                            <div
                              className={`h-full rounded-full ${isSelected ? 'bg-brand-500' : isDark ? 'bg-zinc-600' : 'bg-stone-500'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Work Mode Toggle Pills */}
                <div className={`mt-3 pt-2.5 border-t ${isDark ? 'border-white/5' : 'border-[#E5E5EA]'}`}>
                  <span className={`text-[10px] uppercase font-bold tracking-wider block mb-2 ${isDark ? 'text-zinc-500' : 'text-stone-500'}`}>
                    Work Mode
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {Object.entries(stats.workModeCounts).map(([mode, count]) => {
                      const isSelected = modeFilter === mode;
                      return (
                        <button
                          key={mode}
                          onClick={() => setModeFilter(isSelected ? 'all' : mode)}
                          className={`p-1.5 rounded-lg border text-center transition cursor-pointer ${
                            isSelected
                              ? 'bg-brand-500 text-white border-brand-500 font-bold'
                              : isDark
                              ? 'bg-[#222226] border-white/5 hover:border-white/20 text-zinc-300'
                              : 'bg-[#F5F5F7] border-[#E5E5EA] hover:border-stone-400 text-[#424245]'
                          }`}
                          title={`Click to filter by ${mode}`}
                        >
                          <div className="text-[11px] font-semibold">{mode}</div>
                          <div className="text-[10px] font-mono opacity-80">{count}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Card 4: Role Categories */}
              <div
                className={`rounded-[24px] ${
                  isDark ? 'bg-[#19191C] border-white/10' : 'bg-[#FFFFFF] border-[#E5E5EA] shadow-xs'
                } border p-5 flex flex-col justify-between transition-colors`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Layers className="size-4 text-brand-500" />
                      <h4 className={`text-sm font-bold tracking-tight ${isDark ? 'text-white' : 'text-[#111113]'}`}>
                        Role Categories
                      </h4>
                    </div>
                    {categoryFilter !== 'all' && (
                      <button
                        onClick={() => setCategoryFilter('all')}
                        className={`text-[11px] ${isDark ? 'text-zinc-400 hover:text-white' : 'text-[#5E5E63] hover:text-[#111113]'} underline cursor-pointer`}
                      >
                        Reset Filter
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5 my-2 max-h-64 overflow-y-auto pr-1">
                    {stats.categoriesSorted.map(([cat, count]) => {
                      const pct = Math.round((count / (stats.total || 1)) * 100);
                      const isSelected = categoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          onClick={() => setCategoryFilter(isSelected ? 'all' : cat)}
                          className={`w-full p-2 rounded-xl border transition-all flex flex-col gap-1 text-left cursor-pointer ${
                            isSelected
                              ? 'bg-orange-500/15 border-orange-500 text-orange-600 font-bold'
                              : isDark
                              ? 'bg-[#222226] border-white/5 hover:border-white/20 text-zinc-300'
                              : 'bg-[#F5F5F7] border-[#E5E5EA] hover:border-stone-400 text-[#424245]'
                          }`}
                          title={`Click to filter by ${cat}`}
                        >
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span className={`font-semibold ${isSelected ? (isDark ? 'text-white' : 'text-[#111113]') : ''}`}>
                              {cat}
                            </span>
                            <div className="flex items-center gap-1.5 font-mono">
                              <span>{count} roles</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                  isSelected
                                    ? 'bg-brand-500 text-white font-bold'
                                    : isDark
                                    ? 'bg-white/10 text-zinc-300'
                                    : 'bg-[#E3E3E8] text-[#111113]'
                                }`}
                              >
                                {pct}%
                              </span>
                            </div>
                          </div>
                          <div className={`w-full h-1 rounded-full overflow-hidden ${isDark ? 'bg-white/5' : 'bg-[#E3E3E8]'}`}>
                            <div
                              className={`h-full rounded-full ${isSelected ? 'bg-brand-500' : isDark ? 'bg-zinc-600' : 'bg-stone-500'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={`mt-3 pt-2.5 border-t text-xs flex items-center justify-between ${
                  isDark ? 'border-white/5 text-zinc-400' : 'border-[#E5E5EA] text-[#5E5E63]'
                }`}>
                  <span>{stats.categoriesSorted.length} Categories</span>
                  <span className="font-mono text-brand-500 font-semibold">100% SOTA Verified</span>
                </div>
              </div>

              {/* Card 5: Experience Levels */}
              <div
                className={`rounded-[24px] ${
                  isDark ? 'bg-[#19191C] border-white/10' : 'bg-[#FFFFFF] border-[#E5E5EA] shadow-xs'
                } border p-5 flex flex-col justify-between transition-colors`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="size-4 text-purple-400" />
                      <h4 className={`text-sm font-bold tracking-tight ${isDark ? 'text-white' : 'text-[#111113]'}`}>
                        Experience Level
                      </h4>
                    </div>
                    {experienceFilter !== 'all' && (
                      <button
                        onClick={() => setExperienceFilter('all')}
                        className={`text-[11px] ${isDark ? 'text-zinc-400 hover:text-white' : 'text-[#5E5E63] hover:text-[#111113]'} underline cursor-pointer`}
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {Object.entries(stats.experienceCounts).map(([exp, count]) => {
                      const isSelected = experienceFilter === exp;
                      const pct = Math.round((count / (stats.total || 1)) * 100);
                      return (
                        <button
                          key={exp}
                          onClick={() => setExperienceFilter(isSelected ? 'all' : exp)}
                          className={`w-full p-2.5 rounded-xl border transition text-left flex flex-col gap-1 cursor-pointer ${
                            isSelected
                              ? isDark
                                ? 'bg-white/15 border-white text-white font-bold'
                                : 'bg-[#111113] border-[#111113] text-white font-bold'
                              : isDark
                              ? 'bg-[#222226] border-white/5 hover:border-white/15'
                              : 'bg-[#F5F5F7] border-[#E5E5EA] hover:border-stone-400'
                          }`}
                          title={`Click to filter by ${exp}`}
                        >
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span>{exp}</span>
                            <span className="font-mono">{count} ({pct}%)</span>
                          </div>
                          <div className={`w-full h-1 rounded-full overflow-hidden ${isDark ? 'bg-white/5' : 'bg-[#E3E3E8]'}`}>
                            <div
                              className={`h-full rounded-full ${isSelected ? 'bg-purple-500' : isDark ? 'bg-zinc-600' : 'bg-stone-500'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className={`p-2.5 mt-3 rounded-xl ${
                    isDark ? 'bg-[#222226] border-white/5' : 'bg-[#F5F5F7] border-[#E5E5EA]'
                  } border flex items-center justify-between text-xs`}
                >
                  <span className={isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}>Direct HR Emails:</span>
                  <span className="text-sky-600 font-bold font-mono">{stats.withEmail} roles</span>
                </div>
              </div>

              {/* Card 6: In-Demand Skills Leaderboard */}
              <div
                className={`rounded-[24px] ${
                  isDark ? 'bg-[#19191C] border-white/10' : 'bg-[#FFFFFF] border-[#E5E5EA] shadow-xs'
                } border p-5 flex flex-col justify-between transition-colors`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Code2 className="size-4 text-orange-500" />
                      <h4 className={`text-sm font-bold tracking-tight ${isDark ? 'text-white' : 'text-[#111113]'}`}>
                        In-Demand Skills
                      </h4>
                    </div>
                    {selectedSkill && (
                      <button
                        onClick={() => setSelectedSkill('')}
                        className="text-[11px] text-orange-500 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        Clear: {selectedSkill} <X className="size-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pr-1">
                    {stats.topSkills.map(([skill, count]) => {
                      const isSelected = selectedSkill.toLowerCase() === skill.toLowerCase();
                      return (
                        <button
                          key={skill}
                          onClick={() => setSelectedSkill(isSelected ? '' : skill)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-all flex items-center gap-1.5 cursor-pointer ${
                            isSelected
                              ? 'bg-brand-500 text-white font-bold border-brand-500 shadow-xs'
                              : isDark
                              ? 'bg-[#222226] border-white/10 text-zinc-300 hover:text-white'
                              : 'bg-[#F5F5F7] border-[#DCDCE1] text-[#424245] hover:text-[#111113] hover:bg-[#E8E8ED]'
                          }`}
                          title={`Click to filter by skill: ${skill}`}
                        >
                          <span>{skill}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                              isSelected
                                ? 'bg-black/20 text-white font-bold'
                                : isDark
                                ? 'bg-white/10 text-zinc-400'
                                : 'bg-[#E3E3E8] text-[#111113]'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className={`mt-3 pt-2.5 border-t ${
                    isDark ? 'border-white/5 text-zinc-400' : 'border-[#E5E5EA] text-[#5E5E63]'
                  } flex items-center justify-between text-xs`}
                >
                  <span>Filter: {selectedSkill ? `"${selectedSkill}"` : 'None'}</span>
                  <span className="text-brand-500 font-semibold">Realtime Verified</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filter & Control Bar */}
        <div
          className={`rounded-[22px] ${
            isDark ? 'bg-[#19191C] border-white/10' : 'bg-[#FFFFFF] border-[#E5E5EA] shadow-xs'
          } border p-3 sm:p-3.5 shadow-xl grid grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(200px,1fr)_auto_auto] gap-2 items-center transition-colors`}
        >
          {/* The toolbar is one grid; CSS `order` decides which row each group
              lands in, so no space is left empty:
                1280px and up   search | quick toggles | new-if
                                the six filters
                                active-filter chips
                narrower        search | new-if
                                the filters (2, 4 or 6 across)
                                quick toggles
                                active-filter chips */}
            {/* Search Input with quick clear */}
            <div className="relative min-w-0">
              <Search
                className={`absolute left-4 top-1/2 -translate-y-1/2 size-4 ${
                  isDark ? 'text-zinc-400' : 'text-[#75757A]'
                }`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, skills, email, company, salary..."
                className={`w-full h-9 pl-11 pr-10 rounded-full border text-xs focus:outline-hidden focus:border-brand-500 transition ${
                  isDark
                    ? 'bg-[#222226] border-white/10 text-white placeholder-zinc-500'
                    : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113] placeholder-[#75757A] focus:bg-white'
                }`}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className={`absolute right-3.5 top-1/2 -translate-y-1/2 ${
                    isDark ? 'text-zinc-400 hover:text-white' : 'text-[#75757A] hover:text-[#111113]'
                  }`}
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

              {/* Custom Days Stepper */}
              <div
                className={`flex items-center justify-center gap-1 h-9 px-3 min-w-0 whitespace-nowrap xl:order-3 rounded-full border text-xs font-semibold ${
                  isDark ? 'bg-[#222226] border-white/10 text-zinc-300' : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                }`}
                title="Set custom number of days to consider a role 'New'"
              >
                <Sparkles className="size-3 text-brand-500" />
                {/* "New if ≤ 1 days"; shortened to "New ≤ 1 d" where the row is tight */}
                <span className="text-[11px]">
                  New<span className="max-sm:hidden xl:max-[1399px]:hidden"> if</span> ≤
                </span>
                <div className="flex items-center gap-1 font-mono">
                  <button
                    onClick={() => updateNewWithinDays(newWithinDays - 1)}
                    className={` rounded flex items-center justify-center font-bold text-xs ${
                      isDark ? 'hover:bg-white/10' : 'hover:bg-[#E0E0E5]'
                    }`}
                    title="Decrease days"
                  >
                    -
                  </button>
                  <span className="w-5 text-center font-bold text-brand-500">{newWithinDays}</span>
                  <button
                    onClick={() => updateNewWithinDays(newWithinDays + 1)}
                    className={` rounded flex items-center justify-center font-bold text-xs ${
                      isDark ? 'hover:bg-white/10' : 'hover:bg-[#E0E0E5]'
                    }`}
                    title="Increase days"
                  >
                    +
                  </button>
                </div>
                <span className="text-[11px] text-[#75757A]">
                  d<span className="max-sm:hidden xl:max-[1399px]:hidden">ays</span>
                </span>
              </div>

              {/* The filters: 2 columns on phones, 4 on tablets, 6 on desktop */}
              <div className="col-span-full xl:order-4 grid grid-cols-2 md:grid-cols-4 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto] gap-2 items-center">
              {/* Appeared Date Filter Dropdown */}
              <select
                value={appearedFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setAppearedFilter(val);
                  if (val === 'today') {
                    if (activeTab !== 'today' && activeTab !== 'all' && activeTab !== 'new_roles') {
                      setActiveTab('all');
                    }
                  } else if (val !== 'all') {
                    if (activeTab === 'deadline_passed' || activeTab === 'closed' || activeTab === 'applied') {
                      setActiveTab('all');
                    }
                  }
                }}
                className={`h-9 w-full min-w-0 px-3 rounded-full border text-xs font-semibold focus:outline-hidden focus:border-brand-500 transition cursor-pointer ${
                  appearedFilter !== 'all'
                    ? 'border-brand-500 text-[#D95300] bg-orange-500/10'
                    : isDark
                    ? 'bg-[#222226] border-white/10 text-white'
                    : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                }`}
                title="Filter by job appearance date"
              >
                <option value="all">📅 All Dates ({stats.total})</option>
                <option value="today">✨ Appeared Today ({stats.appearedTodayCount})</option>
                {availableAppearedDates.map(([isoDate, count]) => {
                  const parts = isoDate.split('-');
                  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                  const monthName = monthNames[parseInt(parts[1], 10) - 1] || parts[1];
                  const isTodayBatch = isoDate === todayLocalIso || isoDate === todayUtcIso || (availableAppearedDates[0] && isoDate === availableAppearedDates[0][0] && count === stats.appearedTodayCount);
                  const label = `${parts[2]} ${monthName}${isTodayBatch ? ' · Today' : ''}`;
                  return (
                    <option key={isoDate} value={isoDate}>
                      📆 Appeared {label} ({count})
                    </option>
                  );
                })}
              </select>

              {/* Deadline Date Range Filter (Presets + From/To Pickers).
                  `order-last` places the pair after the other filters. */}
              <div className="contents">
                {/* Preset Dropdown */}
                <select
                  value={deadlinePreset}
                  onChange={(e) => handleDeadlinePresetChange(e.target.value)}
                  className={`order-last col-span-2 xl:col-span-1 h-9 w-full min-w-0 px-3 rounded-full border text-xs font-semibold focus:outline-hidden focus:border-brand-500 transition cursor-pointer ${
                    deadlineStartDate || deadlineEndDate
                      ? 'border-brand-500 text-[#D95300] bg-orange-500/10'
                      : isDark
                      ? 'bg-[#222226] border-white/10 text-white'
                      : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                  }`}
                  title="Filter roles by application deadline presets or custom range"
                >
                  <option value="all">⏳ All Deadlines</option>
                  <option value="today">⚡ Closing Today</option>
                  <option value="urgent_3d">🚨 Next 3 Days (≤3d)</option>
                  <option value="week_7d">📆 Next 7 Days (1 Wk)</option>
                  <option value="fortnight_14d">📅 Next 14 Days (2 Wks)</option>
                  <option value="month_30d">🗓️ Next 30 Days (1 Mo)</option>
                  <option value="this_month">📅 This Month</option>
                  <option value="next_month">📅 Next Month</option>
                  <option value="custom">🎯 Custom Range...</option>
                </select>

                {/* Inline Date Range Picker */}
                <div
                  className={`order-last col-span-2 xl:col-span-1 flex items-center justify-between gap-1 h-9 px-3 min-w-0 whitespace-nowrap rounded-full border text-xs transition ${
                    deadlineStartDate || deadlineEndDate
                      ? 'border-brand-500 bg-orange-500/10 text-[#D95300]'
                      : isDark
                      ? 'bg-[#222226] border-white/10 text-zinc-300'
                      : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                  }`}
                  title="Custom deadline range: select Start Date and/or End Date"
                >
                  <Calendar className={`size-3.5 ${deadlineStartDate || deadlineEndDate ? 'text-brand-500' : 'opacity-60'}`} />
                  <span className={`hidden sm:inline text-[10px] uppercase font-bold ${isDark ? 'text-zinc-400' : 'text-stone-500'}`}>From</span>
                  <input
                    type="date"
                    value={deadlineStartDate}
                    onChange={(e) => handleCustomDeadlineChange('start', e.target.value)}
                    className={`min-w-0 bg-transparent text-xs font-mono focus:outline-hidden cursor-pointer ${
                      isDark ? 'text-white' : 'text-[#111113]'
                    }`}
                    title="Deadline range start date"
                  />
                  <span className={`text-[10px] font-bold ${isDark ? 'text-zinc-500' : 'text-stone-400'}`}>→</span>
                  <span className={`hidden sm:inline text-[10px] uppercase font-bold ${isDark ? 'text-zinc-400' : 'text-stone-500'}`}>To</span>
                  <input
                    type="date"
                    value={deadlineEndDate}
                    onChange={(e) => handleCustomDeadlineChange('end', e.target.value)}
                    className={`min-w-0 bg-transparent text-xs font-mono focus:outline-hidden cursor-pointer ${
                      isDark ? 'text-white' : 'text-[#111113]'
                    }`}
                    title="Deadline range end date"
                  />
                  {(deadlineStartDate || deadlineEndDate) && (
                    <button
                      type="button"
                      onClick={clearDeadlineFilter}
                      className="ml-0.5 text-rose-500 hover:text-rose-600 p-0.5 rounded-full hover:bg-rose-500/10 transition cursor-pointer"
                      title="Clear deadline date range"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Category Dropdown */}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={`h-9 w-full min-w-0 px-3 rounded-full border text-xs font-medium focus:outline-hidden focus:border-brand-500 transition cursor-pointer ${
                  isDark ? 'bg-[#222226] border-white/10 text-white' : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                }`}
              >
                <option value="all">📂 All Categories</option>
                {availableCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              {/* Experience Dropdown */}
              <select
                value={experienceFilter}
                onChange={(e) => setExperienceFilter(e.target.value)}
                className={`h-9 w-full min-w-0 px-3 rounded-full border text-xs font-medium focus:outline-hidden focus:border-brand-500 transition cursor-pointer ${
                  isDark ? 'bg-[#222226] border-white/10 text-white' : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                }`}
              >
                <option value="all">🎓 All Experience</option>
                {availableExperiences.map((e) => (
                  <option key={e} value={e}>{e}</option>
                ))}
              </select>

              {/* Work Mode Dropdown */}
              <select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
                className={`h-9 w-full min-w-0 px-3 rounded-full border text-xs font-medium focus:outline-hidden focus:border-brand-500 transition cursor-pointer ${
                  isDark ? 'bg-[#222226] border-white/10 text-white' : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                }`}
              >
                <option value="all">🌐 All Modes</option>
                <option value="Remote">🌐 Remote</option>
                <option value="Onsite">🏢 Onsite</option>
                <option value="Hybrid">⚡ Hybrid</option>
              </select>
            </div>

          {/* Quick Action Toggles: Hide Applied, Hide Passed, Has HR Email */}
          <div className="contents">
            <div className="col-span-full xl:col-span-1 xl:order-2 nr-scroll-fade-phone flex items-center gap-2 min-w-0 max-w-full pr-7 sm:pr-0 overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible [&>*]:shrink-0 [&>*]:whitespace-nowrap">
              <span
                className={`text-[11px] font-semibold ${
                  isDark ? 'text-zinc-400' : 'text-[#75757A]'
                } flex xl:hidden items-center gap-1`}
              >
                <Filter className="size-3 text-brand-500" /> Quick Toggles:
              </span>

              {/* Hide Applied Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  setHideApplied((prev) => {
                    const next = !prev;
                    if (next) setOnlyApplied(false);
                    return next;
                  });
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer ${
                  hideApplied
                    ? 'bg-brand-500 text-white border-brand-500'
                    : isDark
                    ? 'bg-[#222226] text-zinc-300 border-white/10 hover:text-white'
                    : 'bg-[#F5F5F7] text-[#424245] border-[#E0E0E5] hover:text-[#111113]'
                }`}
                title="Toggle to hide roles you already marked as Applied"
              >
                {hideApplied ? <CheckSquare className="size-3.5" /> : <EyeOff className="size-3.5 opacity-60" />}
                <span>Hide Applied ({stats.applied})</span>
              </button>

              {/* Invert Filter: Only Applied Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  setOnlyApplied((prev) => {
                    const next = !prev;
                    if (next) setHideApplied(false);
                    return next;
                  });
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer ${
                  onlyApplied
                    ? 'bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-500/20'
                    : isDark
                    ? 'bg-[#222226] text-zinc-300 border-white/10 hover:text-white'
                    : 'bg-[#F5F5F7] text-[#424245] border-[#E0E0E5] hover:text-[#111113]'
                }`}
                title="Invert filter: Show ONLY roles you marked as Applied"
              >
                {onlyApplied ? <CheckSquare className="size-3.5" /> : <CheckCircle2 className="size-3.5 opacity-60" />}
                <span>Only Applied ({stats.applied})</span>
              </button>

              {/* Hide Passed / Expired Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  setHidePassed((prev) => {
                    const next = !prev;
                    if (next) setOnlyPassed(false);
                    return next;
                  });
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer ${
                  hidePassed
                    ? 'bg-rose-600 text-white border-rose-600'
                    : isDark
                    ? 'bg-[#222226] text-zinc-300 border-white/10 hover:text-white'
                    : 'bg-[#F5F5F7] text-[#424245] border-[#E0E0E5] hover:text-[#111113]'
                }`}
                title="Toggle to hide expired or delisted roles"
              >
                {hidePassed ? <CheckSquare className="size-3.5" /> : <CalendarX className="size-3.5 opacity-60" />}
                <span>Hide Closed ({stats.closedCount})</span>
              </button>

              {/* Invert Filter: Only Closed / Expired Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  setOnlyPassed((prev) => {
                    const next = !prev;
                    if (next) setHidePassed(false);
                    return next;
                  });
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer ${
                  onlyPassed
                    ? 'bg-rose-700 text-white border-rose-700 ring-2 ring-rose-500/20'
                    : isDark
                    ? 'bg-[#222226] text-zinc-300 border-white/10 hover:text-white'
                    : 'bg-[#F5F5F7] text-[#424245] border-[#E0E0E5] hover:text-[#111113]'
                }`}
                title="Invert filter of Hide Closed: Show ONLY closed (expired or delisted) roles"
              >
                {onlyPassed ? <CheckSquare className="size-3.5" /> : <Archive className="size-3.5 opacity-60" />}
                <span>Only Closed ({stats.closedCount})</span>
              </button>

              {/* Has Direct Email Toggle Button */}
              <button
                type="button"
                onClick={() => setHasEmailFilter((prev) => !prev)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition flex items-center gap-1.5 ${
                  hasEmailFilter
                    ? 'bg-sky-600 text-white border-sky-600'
                    : isDark
                    ? 'bg-[#222226] text-zinc-300 border-white/10 hover:text-white'
                    : 'bg-[#F5F5F7] text-[#424245] border-[#E0E0E5] hover:text-[#111113]'
                }`}
                title="Filter only jobs with contact email"
              >
                <Mail className="size-3.5" />
                <span>Direct HR Email ({stats.withEmail})</span>
              </button>
            </div>

            {/* Active Filters Summary Chips */}
            {(categoryFilter !== 'all' ||
              experienceFilter !== 'all' ||
              selectedSkill ||
              hasEmailFilter ||
              modeFilter !== 'all' ||
              typeFilter !== 'all' ||
              appearedFilter !== 'all' ||
              selectedTimelineDate ||
              deadlineStartDate ||
              deadlineEndDate ||
              hideApplied ||
              onlyApplied ||
              hidePassed ||
              onlyPassed ||
              searchQuery) && (
              <div className="col-span-full xl:order-5 flex flex-wrap items-center gap-1.5 text-xs">
                {onlyPassed && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
                    <Archive className="size-3" />
                    Only Closed ({filteredJobs.length}/{stats.closedCount})
                    <button
                      type="button"
                      onClick={() => setOnlyPassed(false)}
                      className="ml-0.5 hover:text-rose-500 cursor-pointer"
                      title="Clear only closed filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {onlyApplied && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                    <CheckCircle2 className="size-3" />
                    Only Applied ({filteredJobs.length}/{stats.applied})
                    <button
                      type="button"
                      onClick={() => setOnlyApplied(false)}
                      className="ml-0.5 hover:text-rose-500 cursor-pointer"
                      title="Clear only applied filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {selectedTimelineDate && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    <Calendar className="size-3" />
                    Timeline Date: {selectedTimelineDate}
                    <button
                      type="button"
                      onClick={() => setSelectedTimelineDate(null)}
                      className="ml-0.5 hover:text-rose-500 cursor-pointer"
                      title="Clear timeline date filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {(deadlineStartDate || deadlineEndDate) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                    <Calendar className="size-3" />
                    Deadline: {deadlineStartDate ? deadlineStartDate : '...'} → {deadlineEndDate ? deadlineEndDate : '...'} ({filteredJobs.length} roles)
                    <button
                      type="button"
                      onClick={clearDeadlineFilter}
                      className="ml-0.5 hover:text-rose-500 cursor-pointer"
                      title="Clear deadline date range filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {typeFilter !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30">
                    <Briefcase className="size-3" />
                    Type: {typeFilter}
                    <button
                      type="button"
                      onClick={() => setTypeFilter('all')}
                      className="ml-0.5 hover:text-rose-500 cursor-pointer"
                      title="Clear job type filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {modeFilter !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                    <Globe className="size-3" />
                    Mode: {modeFilter}
                    <button
                      type="button"
                      onClick={() => setModeFilter('all')}
                      className="ml-0.5 hover:text-rose-500 cursor-pointer"
                      title="Clear work mode filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {appearedFilter !== 'all' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-500/15 text-[#D95300] dark:text-orange-400 border border-orange-500/30">
                    <Sparkles className="size-3" />
                    {appearedFilter === 'today' ? `Appeared Today (${filteredJobs.length}/${stats.appearedTodayCount})` : `Date: ${appearedFilter}`}
                    <button
                      type="button"
                      onClick={() => setAppearedFilter('all')}
                      className="ml-0.5 hover:text-rose-500 cursor-pointer"
                      title="Clear date filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                <button
                  onClick={() => {
                    setCategoryFilter('all');
                    setExperienceFilter('all');
                    setSelectedSkill('');
                    setHasEmailFilter(false);
                    setModeFilter('all');
                    setTypeFilter('all');
                    setAppearedFilter('all');
                    setSelectedTimelineDate(null);
                    clearDeadlineFilter();
                    setHideApplied(false);
                    setOnlyApplied(false);
                    setHidePassed(false);
                    setOnlyPassed(false);
                    setSearchQuery('');
                  }}
                  className="text-[11px] text-rose-500 hover:underline font-semibold cursor-pointer"
                >
                  Reset all
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Data Table with STRIPE COLOR FOR READABILITY & All-Column Sorting */}
        <section
          className={`rounded-[24px] ${
            isDark ? 'bg-[#19191C] border-white/10' : 'bg-[#FFFFFF] border-[#E5E5EA] shadow-xs'
          } border overflow-hidden shadow-2xl transition-colors`}
        >
          {/* Table Header Controls */}
          <div
            className={`px-5 py-3 border-b ${
              isDark ? 'border-white/10' : 'border-[#E5E5EA]'
            } flex flex-wrap items-center justify-between gap-x-4 gap-y-2`}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
              <h3 className={`text-sm font-bold tracking-tight ${isDark ? 'text-white' : 'text-[#111113]'}`}>
                Opportunities & Direct Applications
              </h3>
              <span
                className={`whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold ${
                  isDark ? 'bg-white/10 text-zinc-300' : 'bg-[#F5F5F7] text-[#424245]'
                }`}
              >
                {filteredJobs.length} of {stats.total} roles shown
              </span>
            </div>
            {/* Phones show roles as cards with no header row, so sorting lives here */}
            <div className="md:hidden w-full flex items-center gap-2">
              <label htmlFor="nr-sort" className={`text-[11px] font-semibold whitespace-nowrap ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}`}>
                Sort by
              </label>
              <select
                id="nr-sort"
                value={sortColumn}
                onChange={(e) => setSortColumn(e.target.value)}
                className={`h-10 flex-1 min-w-0 px-3 rounded-full border text-sm font-semibold focus:outline-hidden focus:border-brand-500 ${
                  isDark ? 'bg-[#222226] border-white/10 text-white' : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                }`}
              >
                <option value="deadline">Deadline</option>
                <option value="index">Listing number</option>
                <option value="title">Role</option>
                <option value="company">Company</option>
                <option value="skills">Skills</option>
                <option value="mode">Work mode</option>
                <option value="salary">Salary</option>
                <option value="email">Email</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                aria-label={sortDirection === 'asc' ? 'Sorted ascending. Switch to descending.' : 'Sorted descending. Switch to ascending.'}
                className={`size-10 shrink-0 rounded-full border flex items-center justify-center ${
                  isDark ? 'bg-[#222226] border-white/10 text-white' : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#111113]'
                }`}
              >
                {sortDirection === 'asc' ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />}
              </button>
            </div>
            <div className={`hidden lg:flex items-center gap-4 text-xs ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}`}>
              <span className="flex items-center gap-1.5 font-medium whitespace-nowrap">
                <span className="size-2 rounded-full bg-brand-500" /> Striped rows · Colorized company badges · Hover a logo to enlarge · Saved in Local Cache
              </span>
            </div>
          </div>

          {/* Active Filter Helper Banner when Appeared Today is Selected */}
          {(activeTab === 'today' || appearedFilter === 'today') && (
            <div
              className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs transition-colors ${
                isDark ? 'bg-orange-500/10 border-orange-500/20 text-orange-200' : 'bg-orange-50 border-orange-200 text-orange-950'
              }`}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="size-3.5 text-brand-500 shrink-0" />
                <span className="font-semibold">
                  Showing {filteredJobs.length} of {stats.appearedTodayCount} roles discovered today
                </span>
                {filteredJobs.length < stats.appearedTodayCount && (
                  <span className="text-[11px] opacity-75">
                    ({stats.appearedTodayCount - filteredJobs.length} hidden by active filters or search)
                  </span>
                )}
              </div>
              {filteredJobs.length < stats.appearedTodayCount && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                    setExperienceFilter('all');
                    setSelectedSkill('');
                    setHasEmailFilter(false);
                    setModeFilter('all');
                    setTypeFilter('all');
                  }}
                  className="font-bold text-brand-500 hover:underline cursor-pointer text-xs"
                >
                  Clear other filters to show all {stats.appearedTodayCount}
                </button>
              )}
            </div>
          )}

          {loading ? (
            <TableSkeleton isDark={isDark} />
          ) : error ? (
            <div className="py-16 text-center space-y-3 px-4">
              <AlertCircle className="size-8 text-rose-400 mx-auto" />
              <p className="text-sm text-rose-500">{error}</p>
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="py-20 text-center space-y-3 px-4">
              <div className="size-12 rounded-full bg-orange-500/10 text-orange-600 border border-orange-500/20 flex items-center justify-center mx-auto">
                <Calendar className="size-6" />
              </div>
              <p className={`text-base font-bold ${isDark ? 'text-white' : 'text-[#111113]'}`}>
                {activeTab === 'today' || appearedFilter === 'today'
                  ? stats.appearedTodayCount > 0
                    ? `${stats.appearedTodayCount} roles discovered today, but current filters are hiding them`
                    : 'No roles found appearing today'
                  : activeTab === 'new_roles'
                  ? `No roles found within ≤${newWithinDays} day(s)`
                  : 'No jobs match your selected filters'}
              </p>
              <p className={`text-xs max-w-md mx-auto leading-relaxed ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}`}>
                {activeTab === 'today' || appearedFilter === 'today'
                  ? stats.appearedTodayCount > 0
                    ? `Click below to reset active category, experience, or search filters and view all ${stats.appearedTodayCount} roles that appeared today.`
                    : `Increase the "New if ≤" threshold or switch to All Dates to view all roles.`
                  : 'Try switching tabs or clearing filters above to view active opportunities.'}
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                {(activeTab === 'today' || appearedFilter === 'today') && stats.appearedTodayCount > 0 ? (
                  <button
                    onClick={() => {
                      setActiveTab('today');
                      setAppearedFilter('today');
                      setSearchQuery('');
                      setCategoryFilter('all');
                      setExperienceFilter('all');
                      setSelectedSkill('');
                      setHasEmailFilter(false);
                      setModeFilter('all');
                      setTypeFilter('all');
                      setHideApplied(false);
                      setOnlyApplied(false);
                      setHidePassed(false);
                      setOnlyPassed(false);
                    }}
                    className="px-4 py-2 rounded-full bg-brand-500 hover:bg-[#E55F00] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    View All {stats.appearedTodayCount} Roles Discovered Today
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      updateNewWithinDays(1);
                      setActiveTab('new_roles');
                      setAppearedFilter('all');
                    }}
                    className="px-4 py-2 rounded-full bg-brand-500 hover:bg-[#E55F00] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    View Roles ≤1 day ({stats.newRolesCount})
                  </button>
                )}
                <button
                  onClick={() => {
                    setActiveTab('all');
                    setAppearedFilter('all');
                    setHideApplied(false);
                    setOnlyApplied(false);
                    setHidePassed(false);
                    setOnlyPassed(false);
                    setCategoryFilter('all');
                    setExperienceFilter('all');
                    setSelectedSkill('');
                    setHasEmailFilter(false);
                    setSearchQuery('');
                  }}
                  className={`px-4 py-2 rounded-full border text-xs font-medium transition cursor-pointer ${
                    isDark ? 'border-white/10 hover:bg-white/5 text-zinc-300' : 'border-[#E0E0E5] hover:bg-[#F5F5F7] text-[#111113]'
                  }`}
                >
                  View All Roles
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              {/* Explicit ARIA roles: on phones these rows are restyled as cards,
                  and Safari drops table semantics once `display` changes. */}
              <table role="table" aria-label="Job listings" className="nr-jobs w-full text-left text-xs border-collapse">
                {/* Table Header with ALL-COLUMN SORTING */}
                <thead
                  role="rowgroup"
                  className={`${
                    isDark ? 'bg-[#0F0F11] border-white/10 text-zinc-400' : 'bg-[#F0F0F3] border-[#DCDCE1] text-[#424245]'
                  } border-b uppercase tracking-wider font-semibold text-[11px]`}
                >
                  <tr role="row">
                    {renderSortHeader('index', '# · Done', 'w-14 min-w-[56px] text-center')}
                    {renderSortHeader('title', 'Role & Categorisation', 'min-w-[190px]')}
                    {renderSortHeader('company', 'Company', 'min-w-[150px]')}
                    {renderSortHeader('skills', 'Skills (All Shown)', 'min-w-[210px]')}
                    {renderSortHeader('mode', 'Mode', 'w-24 min-w-[90px]')}
                    {renderSortHeader('salary', 'Salary', 'w-[84px] min-w-[76px] text-center')}
                    {renderSortHeader('email', 'Email', 'w-24 min-w-[85px] text-center')}
                    {renderSortHeader('deadline', 'Deadline', 'w-[105px] min-w-[95px]')}
                    <th role="columnheader" className="px-3 py-3 text-right w-[145px] min-w-[140px]">Actions</th>
                  </tr>
                </thead>
                <tbody role="rowgroup" className={`divide-y ${isDark ? 'divide-white/5' : 'divide-[#E5E5EA]/60'}`}>
                  {visibleJobs.map((job, rowIdx) => {
                    const isNewBadge = job.isAppearedToday || job.daysOld <= newWithinDays;
                    const isStriped = rowIdx % 2 === 1;
                    const companyTheme = getCompanyTheme(job.company, isDark);
                    const isOstad = isOstadLink(job.direct_apply_url);

                    return (
                      <tr
                        key={job.live_url}
                        role="row"
                        className={`min-h-[82px] transition-colors group relative ${
                          job.applied
                            ? isDark
                              ? 'bg-orange-500/12 hover:bg-orange-500/20 border-l-4 border-l-brand-500'
                              : 'bg-orange-500/10 hover:bg-orange-500/15 border-l-4 border-l-brand-500'
                            : isStriped
                            ? isDark
                              ? 'bg-[#1A1A1D] hover:bg-[#242428]'
                              : 'bg-[#F5F5F7] hover:bg-[#E8E8ED]'
                            : isDark
                            ? 'bg-[#0F0F11] hover:bg-[#1E1E21]'
                            : 'bg-[#FFFFFF] hover:bg-[#F0F0F3]'
                        }`}
                      >
                        {/* Column 1: Combined Numbering & Applied Checkbox */}
                        <td role="cell" className="nr-c-done px-2.5 py-3 text-center align-middle w-14 min-w-[56px]">
                          <div className="flex flex-col items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                toggleApplied(job.live_url);
                              }}
                              className={`inline-flex items-center justify-center p-1 rounded-lg transition cursor-pointer ${
                                isDark ? 'hover:bg-white/10' : 'hover:bg-[#ECECF0]'
                              }`}
                              title={job.applied ? 'Mark as Unapplied' : 'Mark as Applied'}
                              role="checkbox"
                              aria-checked={Boolean(job.applied)}
                              aria-label={`Applied to ${job.title} at ${job.company || 'Confidential'}`}
                            >
                              {job.applied ? (
                                <CheckSquare className=" text-brand-500" />
                              ) : (
                                <Square
                                  className={` ${
                                    isDark ? 'text-zinc-600 group-hover:text-zinc-400' : 'text-stone-400 group-hover:text-[#111113]'
                                  } transition`}
                                />
                              )}
                            </button>
                            <span className={`font-mono text-[10px] font-bold ${isDark ? 'text-zinc-500' : 'text-[#75757A]'}`}>
                              #{job.originalIndex}
                            </span>
                          </div>
                        </td>

                        {/* Column 2: Job Title & Categorisation (MULTI-ROW) */}
                        <td role="cell" className="nr-c-role px-3 py-3 align-middle min-w-[190px]">
                          <div className="flex flex-col justify-center gap-1.5 py-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                onClick={() => handleOpenJd(job)}
                                className={`text-left font-semibold text-xs leading-snug wrap-break-word ${
                                  isDark ? 'text-white hover:text-brand-500' : 'text-[#111113] hover:text-brand-500'
                                } transition`}
                                title={job.title}
                              >
                                {job.title}
                              </button>
                              {isNewBadge && (
                                <span
                                  className={`px-1.5 py-0.2 rounded-full text-[8px] font-bold border shrink-0 ${
                                    job.isAppearedToday || job.daysOld === 0
                                      ? 'bg-orange-500/20 text-[#D95300] dark:text-orange-300 border-orange-500/40 font-mono'
                                      : 'bg-orange-500/15 text-[#D95300] dark:text-orange-400 border-orange-500/25 font-mono'
                                  }`}
                                  title={`Discovered ${job.isAppearedToday || job.daysOld === 0 ? 'today' : `${job.daysOld} day(s) ago`}${job.appearedDateIso ? ` (${job.appearedDateIso})` : ''}`}
                                >
                                  {job.isAppearedToday || job.daysOld === 0 ? '✨ Today' : `${job.daysOld}d`}
                                </span>
                              )}
                            </div>

                            {/* Category & Experience Badges */}
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-medium border ${
                                  isDark
                                    ? 'bg-[#222226] text-orange-300 border-orange-500/20'
                                    : 'bg-[#F5F5F7] text-[#424245] border-[#E0E0E5]'
                                }`}
                              >
                                {job.category || 'Engineering'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-medium border ${
                                  isDark
                                    ? 'bg-[#222226] text-purple-300 border-purple-500/20'
                                    : 'bg-purple-50 text-purple-700 border-purple-200'
                                }`}
                              >
                                {job.experience_level || 'Mid Level'}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Column 3: Company (COLORISED SAME COMPANY + 2X HOVER ZOOM) */}
                        <td role="cell" className="nr-c-company px-3 py-3 min-w-[150px] align-middle overflow-visible relative">
                          <div className="flex items-start sm:items-center gap-2.5 overflow-visible">
                            <CompanyAvatar company={job.company} logo={job.company_logo} size="sm" isDark={isDark} />
                            <div className="flex flex-col gap-1 overflow-visible">
                              <button
                                onClick={() => setSearchQuery(job.company)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold transition-all duration-200 text-left cursor-pointer group/comp hover:scale-[1.03] ${companyTheme.badge}`}
                                title={`Filter all jobs from ${job.company}`}
                              >
                                <span className={`size-1.5 rounded-full shrink-0 ${companyTheme.dot}`} />
                                <span className="truncate max-w-[140px]">{job.company || 'Confidential'}</span>
                              </button>
                              {job.company && job.company !== 'Confidential' && (
                                <a
                                  href={getCompanySearchUrl(job.company)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={`inline-flex items-center gap-1 w-fit px-1.5 py-0.5 rounded-md border text-[10px] font-semibold transition ${
                                    isDark
                                      ? 'border-white/10 hover:bg-white/10 text-zinc-400 hover:text-white'
                                      : 'border-[#DCDCE1] hover:bg-[#ECECF0] text-[#5E5E63]'
                                  }`}
                                  title={`Search the web for ${job.company}`}
                                >
                                  <Building2 className="size-2.5" />
                                  Search company
                                </a>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Column 4: Skills (MULTI-ROW with wrap) */}
                        <td role="cell" data-label="Skills" className="nr-c-skills px-3 py-3 min-w-[210px] align-middle">
                          <div className="flex flex-wrap items-center gap-1 py-1" title={job.skillsList.join(', ')}>
                            {job.skillsList.map((s, sIdx) => {
                              const isSelected = selectedSkill.toLowerCase() === s.toLowerCase();
                              return (
                                <button
                                  key={sIdx}
                                  onClick={() => setSelectedSkill(isSelected ? '' : s)}
                                  className={`px-2 py-0.5 rounded text-[9.5px] font-medium transition shrink-0 ${
                                    isSelected
                                      ? 'bg-brand-500 text-white font-bold'
                                      : isDark
                                      ? 'bg-white/5 hover:bg-white/15 text-zinc-300 border border-white/5 hover:border-white/20'
                                      : 'bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#424245] border border-[#E0E0E5] hover:border-stone-400'
                                  }`}
                                  title={`Filter by skill: ${s}`}
                                >
                                  {s}
                                </button>
                              );
                            })}
                            {job.skillsList.length === 0 && (
                              <span className={`text-[10px] italic ${isDark ? 'text-zinc-600' : 'text-[#75757A]'}`}>
                                General
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Column 5: Mode & Type */}
                        <td role="cell" data-label="Mode" className="nr-c-mode px-3 py-3 whitespace-nowrap align-middle w-24 min-w-[90px]">
                          <div className="space-y-0.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full font-medium text-[9px] ${
                                job.remote_onsite === 'Remote'
                                  ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                  : job.remote_onsite === 'Hybrid'
                                  ? 'bg-purple-500/10 text-purple-600 border border-purple-500/20'
                                  : 'bg-sky-500/10 text-sky-600 border border-sky-500/20'
                              }`}
                            >
                              {job.remote_onsite}
                            </span>
                            <div className={`text-[9px] ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}`}>
                              {job.employment_type}
                            </div>
                          </div>
                        </td>

                        {/* Column 6: Compact Salary Column */}
                        <td role="cell" data-label="Salary" data-empty={job.salaryInfo.kind === 'none'} className="nr-c-salary px-2 py-3 text-center whitespace-nowrap w-[84px] min-w-[76px] align-middle">
                          {(() => {
                            const sal = job.salaryInfo;
                            const compact = sal.label;
                            const isUnstated = sal.kind === 'none';
                            const isNegotiable = sal.kind === 'text';
                            return (
                              <span
                                className={`inline-block font-mono text-[9.5px] font-semibold px-1.5 py-0.5 rounded border transition-colors ${
                                  isUnstated
                                    ? isDark
                                      ? 'text-zinc-600 border-transparent font-sans'
                                      : 'text-stone-400 border-transparent font-sans'
                                    : isNegotiable
                                    ? isDark
                                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/20 text-[8.5px]'
                                      : 'bg-amber-50 text-amber-700 border-amber-200 text-[8.5px]'
                                    : isDark
                                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                                title={
                                  sal.kind === 'amount' && sal.currency !== 'BDT'
                                    ? `${job.salary}\n≈ ৳${sal.monthlyBdt.toLocaleString()} / month`
                                    : job.salary || 'Not specified'
                                }
                              >
                                {compact}
                              </span>
                            );
                          })()}
                        </td>

                        {/* Column 7: Compact Contact Email Column */}
                        <td role="cell" data-label="Email" data-empty={!job.email} className="nr-c-email px-2.5 py-3 whitespace-nowrap text-center align-middle w-24 min-w-[85px]">
                          {job.email ? (
                            <div className="inline-flex items-center justify-center gap-1">
                              <a
                                href={`mailto:${job.email}`}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-medium transition ${
                                  isDark
                                    ? 'bg-sky-500/10 border-sky-500/20 text-sky-300 hover:bg-sky-500/20'
                                    : 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
                                }`}
                                title={`Send email to: ${job.email}`}
                              >
                                <Mail className="size-2.5 text-sky-500 shrink-0" />
                                <span className="max-w-[55px] truncate">{job.email.split('@')[0]}</span>
                              </a>
                              <button
                                onClick={(e) => handleCopyEmail(e, job.email)}
                                className={`p-0.5 rounded-full border transition ${
                                  isDark
                                    ? 'border-white/10 hover:bg-white/10 text-zinc-400 hover:text-white'
                                    : 'border-[#DCDCE1] hover:bg-[#ECECF0] text-[#5E5E63]'
                                }`}
                                title={`Copy ${job.email}`}
                              >
                                {copiedEmail === job.email ? (
                                  <Check className="size-2.5 text-brand-500" />
                                ) : (
                                  <Copy className="size-2.5 opacity-70" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className={`text-xs font-mono ${isDark ? 'text-zinc-600' : 'text-stone-400'}`}>—</span>
                          )}
                        </td>

                        {/* Column 8: Deadline & Status */}
                        <td role="cell" data-label="Deadline" className="nr-c-deadline px-3 py-3 whitespace-nowrap align-middle w-[105px] min-w-[95px]">
                          <div className="space-y-0.5">
                            <div
                              className={`flex items-center gap-1 font-medium text-[10.5px] ${
                                isDark ? 'text-zinc-200' : 'text-[#111113]'
                              }`}
                            >
                              <Calendar className={`size-3 ${isDark ? 'text-zinc-400' : 'text-[#75757A]'} shrink-0`} />
                              <span className="font-mono">{job.deadline_display || formatMonth3Ltr(job.deadline)}</span>
                            </div>
                            {job.isDelisted ? (
                              <span
                                className="inline-flex items-center gap-1 text-[8.5px] font-bold text-rose-500 bg-rose-500/10 border border-rose-500/20 px-1.5 py-0.2 rounded-full"
                                title={`Delisted from board at: ${job.disappeared_datetime}`}
                              >
                                <CalendarX className="size-2.5" /> Delisted Early
                              </span>
                            ) : job.isPastDeadline ? (
                              <span className="inline-flex items-center gap-1 text-[8.5px] font-bold text-rose-500 bg-rose-500/10 border border-rose-500/20 px-1.5 py-0.2 rounded-full">
                                <CalendarX className="size-2.5" /> Deadline Passed
                              </span>
                            ) : job.isClosingToday ? (
                              <span className="inline-flex items-center gap-1 text-[8.5px] font-bold text-rose-600 bg-rose-600/10 border border-rose-600/20 px-1.5 py-0.2 rounded-full">
                                <Hourglass className="size-2.5" /> Closes Today
                              </span>
                            ) : job.isDeadlineSoon ? (
                              <span className="inline-flex items-center gap-1 text-[8.5px] font-bold text-amber-500 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.2 rounded-full">
                                <Hourglass className="size-2.5" /> Soon ({job.deadlineDiffDays}d)
                              </span>
                            ) : (
                              <span className={`text-[8.5px] ${isDark ? 'text-zinc-500' : 'text-[#75757A]'}`}>Active</span>
                            )}
                          </div>
                        </td>

                        {/* Column 9: Actions (Direct Apply / Email Apply / Ostad Apply) */}
                        <td role="cell" className="nr-c-actions px-3 py-3 text-right whitespace-nowrap align-middle w-[150px] min-w-[145px]">
                          <div className="flex flex-col items-end justify-center gap-1.5">
                            {/* Row 1: Primary Action + Targeted JD */}
                            <div className="flex items-center gap-1 justify-end">
                              {job.direct_apply_url && job.direct_apply_url.startsWith('mailto:') ? (
                                /* Direct Email Application */
                                <a
                                  href={job.direct_apply_url}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    markAsApplied(job.live_url);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-600 hover:bg-sky-500 text-white transition text-[10px] font-bold shadow-sky-500/20 active:scale-95"
                                  title={`Send application email to: ${job.email || job.direct_apply_url.replace('mailto:', '')} (Auto-marks as Applied)`}
                                >
                                  <Mail className="size-2.5 text-white" />
                                  Email Apply
                                </a>
                              ) : !isOstad ? (
                                /* External Web Direct Apply */
                                <a
                                  href={job.direct_apply_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    markAsApplied(job.live_url);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-500 hover:bg-[#E55F00] text-white transition text-[10px] font-bold shadow-orange-500/20 active:scale-95"
                                  title={`Direct application link: ${job.direct_apply_url} (Auto-marks as Applied)`}
                                >
                                  Direct Apply
                                  <ArrowUpRight className="size-2.5 text-white" />
                                </a>
                              ) : job.email ? (
                                /* Ostad role with detected contact email */
                                <a
                                  href={`mailto:${job.email}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    markAsApplied(job.live_url);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-600 hover:bg-sky-500 text-white transition text-[10px] font-bold shadow-sky-500/20 active:scale-95"
                                  title={`Email application to ${job.email} (Auto-marks as Applied)`}
                                >
                                  <Mail className="size-2.5 text-white" />
                                  Email Apply
                                </a>
                              ) : (
                                /* Native Ostad Apply + Quick Search */
                                <div className="inline-flex items-center gap-1">
                                  <a
                                    href={job.live_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      markAsApplied(job.live_url);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-500 hover:bg-[#E55F00] text-white transition text-[10px] font-bold shadow-orange-500/20 active:scale-95"
                                    title="Open the original posting to apply"
                                  >
                                    Apply
                                    <ArrowUpRight className="size-2.5 text-white" />
                                  </a>
                                  <a
                                    href={`https://www.google.com/search?q=${encodeURIComponent(
                                      `${job.title} ${job.company}`
                                    )}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`p-1 rounded-full border transition ${
                                      isDark
                                        ? 'border-white/10 hover:bg-white/10 text-zinc-400 hover:text-white'
                                        : 'border-[#DCDCE1] hover:bg-[#ECECF0] text-[#5E5E63]'
                                    }`}
                                    title={`Search Google for "${job.title} ${job.company}"`}
                                  >
                                    <Search className="size-2.5" />
                                  </a>
                                </div>
                              )}

                              {/* Targeted JD Button */}
                              <button
                                onClick={() => handleOpenJd(job)}
                                className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-full border transition text-[10px] font-semibold ${
                                  isDark
                                    ? 'bg-white/5 hover:bg-white/10 text-zinc-200 border-white/10'
                                    : 'bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#424245] border-[#E0E0E5]'
                                }`}
                                title="Read targeted English JD (Cached locally)"
                              >
                                <FileText className="size-2.5 text-brand-500" />
                                JD
                              </button>

                              {/* Original portal link button REMOVED per user request */}
                            </div>

                            {/* Row 2: Secondary Action (Direct Email if present, or secondary Auto Search if primary was Direct Apply) */}
                            {job.email ? (
                              <a
                                href={`mailto:${job.email}`}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-medium border transition ${
                                  isDark
                                    ? 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border-sky-500/20'
                                    : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200'
                                }`}
                                title={`Direct email to: ${job.email}`}
                              >
                                <Mail className="size-2 text-sky-500" />
                                <span>Direct Email</span>
                              </a>
                            ) : !isOstad ? (
                              <a
                                href={`https://www.google.com/search?q=${encodeURIComponent(
                                  `${job.title} ${job.company}`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-medium border transition ${
                                  isDark
                                    ? 'bg-[#1E1E21] hover:bg-[#28282C] text-zinc-300 hover:text-white border-white/10 hover:border-brand-500/40'
                                    : 'bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#424245] hover:text-[#111113] border-[#E0E0E5] hover:border-brand-500/50'
                                }`}
                                title={`Auto-search online for: "${job.title} ${job.company}"`}
                              >
                                <Search className="size-2 text-brand-500" />
                                <span>Auto Search</span>
                              </a>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {hasMoreRows && (
                    <tr ref={loadMoreRef} aria-hidden="true" className="nr-more">
                      <td colSpan={9} className={`py-4 text-center text-[11px] ${isDark ? 'text-zinc-500' : 'text-[#75757A]'}`}>
                        Showing {visibleJobs.length} of {filteredJobs.length} — loading more…
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Slide-over Targeted JD Drawer */}
      {selectedJd && (
        <div
          onClick={() => setSelectedJd(null)}
          className="fixed inset-0 z-50 flex justify-end bg-black/80 transition-opacity cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl cursor-default ${
              isDark ? 'bg-[#19191C] text-white border-white/10' : 'bg-[#FFFFFF] text-[#111113] border-[#E5E5EA]'
            } border-l h-full flex flex-col shadow-2xl transition-colors`}
          >
            {/* Drawer Header */}
            <div className={`p-6 border-b ${isDark ? 'border-white/10' : 'border-[#E5E5EA]'} flex items-start justify-between gap-4`}>
              <div className="flex items-start gap-3">
                <CompanyAvatar company={selectedJd.company} logo={selectedJd.company_logo} size="lg" isDark={isDark} />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        selectedJd.remote_onsite === 'Remote'
                          ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                          : 'bg-sky-500/10 text-sky-600 border border-sky-500/20'
                      }`}
                    >
                      {selectedJd.remote_onsite}
                    </span>
                    <span className={`text-xs ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'} font-medium`}>
                      · {selectedJd.category}
                    </span>
                    <span className="text-xs text-purple-500 font-medium">· {selectedJd.experience_level}</span>
                    <span className={`text-xs ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}`}>
                      · Deadline: {selectedJd.deadline_display || formatMonth3Ltr(selectedJd.deadline)}
                    </span>
                  </div>
                  <h3 className={`text-xl font-bold mt-1.5 leading-snug ${isDark ? 'text-white' : 'text-[#111113]'}`}>
                    {selectedJd.title}
                  </h3>
                  <div className={`flex flex-wrap items-center gap-3 mt-1.5 text-xs ${isDark ? 'text-zinc-400' : 'text-[#424245]'}`}>
                    {/* Colorized company tag */}
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-bold ${
                        getCompanyTheme(selectedJd.company, isDark).badge
                      }`}
                    >
                      <span className={`size-1.5 rounded-full ${getCompanyTheme(selectedJd.company, isDark).dot}`} />
                      {selectedJd.company}
                    </span>
                    {selectedJd.company && selectedJd.company !== 'Confidential' && (
                      <a
                        href={getCompanySearchUrl(selectedJd.company)}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold transition ${
                          isDark
                            ? 'border-white/10 hover:bg-white/10 text-zinc-300 hover:text-white'
                            : 'border-[#DCDCE1] hover:bg-[#ECECF0] text-[#424245]'
                        }`}
                        title={`Search the web for ${selectedJd.company}`}
                      >
                        <Search className="size-3" />
                        Search company
                      </a>
                    )}
                    {selectedJd.salary && selectedJd.salary !== 'Not specified' && (
                      <span className="font-mono">💰 {selectedJd.salary}</span>
                    )}
                    {selectedJd.email && (
                      <span className="flex items-center gap-1 text-sky-500">
                        <Mail className="size-3.5" />
                        <a href={`mailto:${selectedJd.email}`} className="hover:underline">
                          {selectedJd.email}
                        </a>
                      </span>
                    )}
                  </div>

                  {/* Skills tags in drawer */}
                  {selectedJd.skillsList && selectedJd.skillsList.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-3">
                      {selectedJd.skillsList.map((s, idx) => (
                        <span
                          key={idx}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                            isDark
                              ? 'bg-white/5 border-white/10 text-zinc-300'
                              : 'bg-[#F5F5F7] border-[#E0E0E5] text-[#424245]'
                          }`}
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={() => setSelectedJd(null)}
                className={`p-2 rounded-full border transition shrink-0 ${
                  isDark
                    ? 'bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10 border-white/10'
                    : 'bg-[#F5F5F7] text-[#5E5E63] hover:text-[#111113] hover:bg-[#E8E8ED] border-[#E0E0E5]'
                }`}
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Quick Action Bar inside Drawer */}
            <div
              className={`px-6 py-3.5 ${
                isDark ? 'bg-[#0F0F11] border-white/10' : 'bg-[#ECECF0] border-[#DCDCE1]'
              } border-b flex flex-wrap items-center justify-between gap-2`}
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleApplied(selectedJd.live_url);
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                    selectedJd.applied
                      ? 'bg-brand-500 text-white shadow-lg shadow-orange-500/20 font-bold'
                      : isDark
                      ? 'bg-white/10 hover:bg-white/15 text-white border border-white/10'
                      : 'bg-white hover:bg-[#F5F5F7] text-[#111113] border border-[#DCDCE1]'
                  }`}
                >
                  {selectedJd.applied ? <CheckSquare className="size-4" /> : <Square className="size-4" />}
                  {selectedJd.applied ? 'Applied' : 'Mark as Applied'}
                </button>

                {selectedJd.email && (
                  <a
                    href={`mailto:${selectedJd.email}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium bg-sky-500/10 text-sky-600 border border-sky-500/30 hover:bg-sky-500/20 transition"
                  >
                    <Send className="size-3.5" />
                    Mail HR
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyJd}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border transition ${
                    isDark
                      ? 'bg-white/5 hover:bg-white/10 text-zinc-200 border-white/10'
                      : 'bg-white hover:bg-[#F5F5F7] text-[#424245] border-[#DCDCE1]'
                  }`}
                  title="Copy English JD text"
                >
                  {copiedJd ? <Check className="size-3.5 text-brand-500" /> : <Copy className="size-3.5" />}
                  {copiedJd ? 'Copied' : 'Copy JD'}
                </button>

                {/* Action Buttons: Email Apply / Direct Apply / Ostad Apply */}
                {selectedJd.direct_apply_url && selectedJd.direct_apply_url.startsWith('mailto:') ? (
                  <a
                    href={selectedJd.direct_apply_url}
                    onClick={(e) => {
                      e.stopPropagation();
                      markAsApplied(selectedJd.live_url);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white transition shadow-md shadow-sky-500/20 active:scale-95"
                    title={`Send application email to: ${selectedJd.email || selectedJd.direct_apply_url.replace('mailto:', '')}`}
                  >
                    <Mail className="size-3.5" />
                    Email Apply
                  </a>
                ) : !isOstadLink(selectedJd.direct_apply_url) ? (
                  <a
                    href={selectedJd.direct_apply_url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => {
                      e.stopPropagation();
                      markAsApplied(selectedJd.live_url);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-brand-500 text-white hover:bg-[#E55F00] transition shadow-md shadow-orange-500/20 active:scale-95"
                    title="Open direct apply and mark role as Applied"
                  >
                    Direct Apply
                    <ArrowUpRight className="size-3.5" />
                  </a>
                ) : selectedJd.email ? (
                  <a
                    href={`mailto:${selectedJd.email}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      markAsApplied(selectedJd.live_url);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white transition shadow-md shadow-sky-500/20 active:scale-95"
                    title={`Send application email to ${selectedJd.email}`}
                  >
                    <Mail className="size-3.5" />
                    Email Apply
                  </a>
                ) : (
                  <div className="inline-flex items-center gap-2">
                    <a
                      href={selectedJd.live_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => {
                        e.stopPropagation();
                        markAsApplied(selectedJd.live_url);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-brand-500 text-white hover:bg-[#E55F00] transition shadow-md shadow-orange-500/20 active:scale-95"
                      title="Open the original posting to apply"
                    >
                      Apply
                      <ArrowUpRight className="size-3.5" />
                    </a>
                    <a
                      href={`https://www.google.com/search?q=${encodeURIComponent(
                        `${selectedJd.title} ${selectedJd.company}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`p-2 rounded-full border transition ${
                        isDark
                          ? 'border-white/10 hover:bg-white/10 text-zinc-400 hover:text-white'
                          : 'border-[#DCDCE1] hover:bg-[#ECECF0] text-[#5E5E63]'
                      }`}
                      title="Auto search web for role and company"
                    >
                      <Search className="size-3.5" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Drawer Body (Clean English Targeted JD - Cached locally) */}
            <div
              className={`flex-1 overflow-y-auto p-6 font-mono text-xs leading-relaxed whitespace-pre-wrap ${
                isDark
                  ? 'text-zinc-200 selection:bg-brand-500 selection:text-white'
                  : 'text-[#111113] bg-[#F5F5F7] selection:bg-orange-200 selection:text-[#111113]'
              }`}
            >
              {jdLoading ? (
                <div className="py-24 text-center space-y-2">
                  <RefreshCw className="size-6 text-brand-500 animate-spin mx-auto" />
                  <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-[#5E5E63]'}`}>
                    Loading targeted English JD...
                  </p>
                </div>
              ) : (
                jdContent || 'No description text cached yet.'
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer
        className={`border-t ${
          isDark ? 'border-white/5 text-zinc-600' : 'border-[#E5E5EA] text-[#75757A]'
        } py-6 text-center text-xs transition-colors`}
      >
        <p
          lang="bn"
          className={`text-sm font-semibold tracking-wide ${isDark ? 'text-zinc-300' : 'text-[#2C2C2E]'}`}
          style={{ fontFamily: "'Hind Siliguri', 'Noto Sans Bengali', 'Nirmala UI', system-ui, sans-serif" }}
        >
          <a href="https://ranehal.cv" target="_blank" rel="noopener" className="hover:underline underline-offset-4">
            ভালোবাসা অবিরাম - NEHAL <span className="nr-heart" aria-label="love">💖</span>
          </a>
        </p>
      </footer>
    </div>
    </>
  );
}
