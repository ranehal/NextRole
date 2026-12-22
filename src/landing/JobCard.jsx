import React, { useState } from 'react';
import { cleanSalary, modeOf, isIgnoredLogo } from './data';

// Poster palettes. Each card is a flat colour field with one piece of simple
// geometry behind the type, in the spirit of the reference's art posters.
const PALETTES = [
  { bg: '#1c6a4a', ink: '#f0fff6', art: 'rings' },
  { bg: '#d8302c', ink: '#fff6f2', art: 'sun' },
  { bg: '#f6c21c', ink: '#1b1500', art: 'stripe' },
  { bg: '#f4a58e', ink: '#2c0f08', art: 'blob' },
  { bg: '#111113', ink: '#f6f6f7', art: 'grid' },
  { bg: '#1f48ee', ink: '#f2f5ff', art: 'blob' },
  { bg: '#e9e7e1', ink: '#121212', art: 'rings' },
  { bg: '#f2681f', ink: '#fff8f2', art: 'sun' },
  { bg: '#b8a5f4', ink: '#170b3b', art: 'grid' },
  { bg: '#3c9a4b', ink: '#f4fff4', art: 'stripe' }
];

export function paletteAt(index) {
  return PALETTES[((index % PALETTES.length) + PALETTES.length) % PALETTES.length];
}

export function initialsOf(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'NR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** A company's logo, or its initials when there is no logo or it fails to load. */
export function Logo({ name, src, className = '' }) {
  const [failed, setFailed] = useState(false);
  const showImage = src && !failed && !isIgnoredLogo(src);
  return (
    <span className={`nl-logo ${showImage ? 'nl-logo--img' : ''} ${className}`} aria-hidden="true">
      {showImage ? (
        <img src={src} alt="" loading="lazy" decoding="async" draggable="false" onError={() => setFailed(true)} />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

function deadlineLabel(job) {
  if (job.isClosingToday) return 'Closes today';
  if (typeof job.deadlineDiffDays === 'number' && job.deadlineDiffDays > 0 && job.deadlineDiffDays <= 14) {
    return `${job.deadlineDiffDays}d left`;
  }
  return job.deadline_display && job.deadline_display !== 'Ongoing' ? job.deadline_display : 'Open';
}

/**
 * One job as a poster. `index` picks the colour; `job` may be null while the
 * dataset loads, in which case the card shows a quiet skeleton.
 *
 * Text inside is sized in container units (cqw), so the same card reads
 * correctly at any width without a transform.
 */
export default function JobCard({ job, index = 0, onOpen, focusable = false, className = '' }) {
  const palette = paletteAt(index);
  const style = { '--c-bg': palette.bg, '--c-ink': palette.ink };

  if (!job) {
    return (
      <div className={`nl-card nl-card--${palette.art} nl-card--empty ${className}`} style={style} aria-hidden="true">
        <span className="nl-card__art" />
        <span className="nl-card__top">
          <span className="nl-logo" />
        </span>
        <span className="nl-card__title">
          <i />
          <i />
        </span>
        <span className="nl-card__foot">
          <i />
        </span>
      </div>
    );
  }

  const mode = modeOf(job);
  const salary = cleanSalary(job.salary);
  const detail = salary || job.employment_type || job.experience_level || '';

  return (
    <button
      type="button"
      className={`nl-card nl-card--${palette.art} ${className}`}
      style={style}
      tabIndex={focusable ? 0 : -1}
      onClick={onOpen ? () => onOpen(job) : undefined}
      aria-label={`${job.title} at ${job.company}. Open details.`}
    >
      <span className="nl-card__art" aria-hidden="true" />
      <span className="nl-card__top">
        <Logo name={job.company} src={job.company_logo} />
        {mode && <span className="nl-card__mode">{mode}</span>}
      </span>
      <span className="nl-card__title">{job.title}</span>
      <span className="nl-card__foot">
        <span className="nl-card__co">{job.company}</span>
        <span className="nl-card__meta">
          {detail && <span>{detail}</span>}
          <span>{deadlineLabel(job)}</span>
        </span>
      </span>
    </button>
  );
}
