import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(customParseFormat);
dayjs.extend(relativeTime);

export const INDIA_DATE_FORMAT = 'DD MMM YYYY';
export const INDIA_TIME_FORMAT = 'hh:mm A';
export const INDIA_DATE_TIME_FORMAT = 'DD MMM YYYY · hh:mm A';
export const INDIA_MONTH_FORMAT = 'MMM YYYY';

const ACCEPTED_DATE_FORMATS = [
  INDIA_DATE_FORMAT,
  'D-MMM-YYYY',
  'DD MMM YYYY',
  'D MMM YYYY',
  'DD-MMM-YY',
  'D-MMM-YY',
  'DD MMM YY',
  'D MMM YY',
  'DD/MM/YYYY',
  'D/M/YYYY',
  'YYYY-MM-DD',
];

const MONTH_MAP: Record<string, string> = {
  jan: 'Jan',
  feb: 'Feb',
  mar: 'Mar',
  apr: 'Apr',
  may: 'May',
  jun: 'Jun',
  jul: 'Jul',
  aug: 'Aug',
  sep: 'Sep',
  oct: 'Oct',
  nov: 'Nov',
  dec: 'Dec',
};

function canonicalizeDateString(value: string): string {
  const compact = value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

  const parts = compact.split('-');
  if (parts.length !== 3) {
    return compact;
  }

  const [day, month, year] = parts;
  const normalizedMonth = MONTH_MAP[month.toLowerCase()] ?? month;
  return `${day}-${normalizedMonth}-${year}`;
}

export function normalizeIndianDate(value: string | Date | number): string {
  const parsed = (() => {
    if (value instanceof Date || typeof value === 'number') {
      return dayjs(value);
    }

    const canonicalValue = canonicalizeDateString(value);
    const strictParsed = dayjs(canonicalValue, ACCEPTED_DATE_FORMATS, true);
    if (strictParsed.isValid()) {
      return strictParsed;
    }

    const looseParsed = dayjs(canonicalValue, ACCEPTED_DATE_FORMATS, false);
    if (looseParsed.isValid()) {
      return looseParsed;
    }

    return dayjs(value);
  })();

  if (!parsed.isValid()) {
    return String(value);
  }

  return parsed.format(INDIA_DATE_FORMAT);
}

export function normalizeEpochMs(value: number | string | Date): number {
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return NaN;
    // Unix timestamps in seconds (10 digits) are below 1e12; convert to ms.
    return value > 0 && value < 1e12 ? value * 1000 : value;
  }
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const numeric = Number(trimmed);
    return numeric > 0 && numeric < 1e12 ? numeric * 1000 : numeric;
  }
  return dayjs(trimmed).valueOf();
}

export function toLocalDayjs(value: number | string | Date): dayjs.Dayjs {
  return dayjs(normalizeEpochMs(value));
}

export function formatLocalDate(value: number | string | Date): string {
  const parsed = toLocalDayjs(value);
  return parsed.isValid() ? parsed.format(INDIA_DATE_FORMAT) : String(value);
}

export function formatLocalDateTime(value: number | string | Date): string {
  const parsed = toLocalDayjs(value);
  return parsed.isValid() ? parsed.format(INDIA_DATE_TIME_FORMAT) : String(value);
}

export function mergeDateWithExistingTime(selectedDate: Date, baseTimestamp: number): number {
  const nextDate = dayjs(selectedDate);
  const baseDateTime = toLocalDayjs(baseTimestamp);

  return nextDate
    .hour(baseDateTime.hour())
    .minute(baseDateTime.minute())
    .second(baseDateTime.second())
    .millisecond(baseDateTime.millisecond())
    .valueOf();
}

export { dayjs };
