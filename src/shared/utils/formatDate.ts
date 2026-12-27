import { DISPLAY_LOCALE, DISPLAY_TIME_ZONE, MISSING_VALUE } from './displayFormat';

type DisplayDate = string | Date | null | undefined;

const DATE_FORMATTER = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  timeZone: DISPLAY_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const DATETIME_FORMATTER = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  timeZone: DISPLAY_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const DATETIME_SECONDS_FORMATTER = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  timeZone: DISPLAY_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const UTC_LOCAL_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?$/;

const RELATIVE_FORMATTER = new Intl.RelativeTimeFormat(DISPLAY_LOCALE, { numeric: 'auto' });

function parseDisplayDate(value: NonNullable<DisplayDate>): Date {
  // The Backend serializes UTC LocalDateTime without a zone and Instant with a zone.
  return new Date(typeof value === 'string' && UTC_LOCAL_TIMESTAMP.test(value) ? `${value}Z` : value);
}

function formatDisplayDate(date: DisplayDate, formatter: Intl.DateTimeFormat): string {
  if (date == null) return MISSING_VALUE;
  const value = parseDisplayDate(date);
  if (Number.isNaN(value.getTime())) return MISSING_VALUE;
  if (typeof date === 'string' && DATE_ONLY.test(date)) {
    return value.toISOString().startsWith(date) ? DATE_FORMATTER.format(value) : MISSING_VALUE;
  }
  return formatter.format(value);
}

export function formatDate(date: DisplayDate): string {
  return formatDisplayDate(date, DATE_FORMATTER);
}

export function formatDateTime(date: DisplayDate): string {
  return formatDisplayDate(date, DATETIME_FORMATTER);
}

export function formatDateTimeSeconds(date: DisplayDate): string {
  return formatDisplayDate(date, DATETIME_SECONDS_FORMATTER);
}

export function formatRelativeTime(date: DisplayDate): string {
  if (date == null) return MISSING_VALUE;
  const now = Date.now();
  const target = parseDisplayDate(date).getTime();
  if (Number.isNaN(target)) return MISSING_VALUE;
  const diffMs = target - now;
  const diffSeconds = Math.round(diffMs / 1000);
  const diffMinutes = Math.round(diffSeconds / 60);
  const diffHours = Math.round(diffMinutes / 60);
  const diffDays = Math.round(diffHours / 24);

  if (Math.abs(diffSeconds) < 60) return RELATIVE_FORMATTER.format(diffSeconds, 'second');
  if (Math.abs(diffMinutes) < 60) return RELATIVE_FORMATTER.format(diffMinutes, 'minute');
  if (Math.abs(diffHours) < 24) return RELATIVE_FORMATTER.format(diffHours, 'hour');
  return RELATIVE_FORMATTER.format(diffDays, 'day');
}

export function toISODateString(date: Date): string {
  return date.toISOString().split('T')[0];
}
