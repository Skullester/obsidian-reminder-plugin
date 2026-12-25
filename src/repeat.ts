export type Unit = 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
export interface Repeat {
	every: number;
	unit: Unit;
}
export interface Nag {
	interval: Repeat;
	/** За сколько календарных дней до срока начинать. */
	days: number;
}

const NAMED: Record<string, Repeat> = {
	daily: { every: 1, unit: 'day' },
	weekly: { every: 1, unit: 'week' },
	monthly: { every: 1, unit: 'month' },
	yearly: { every: 1, unit: 'year' },
};
const SHORT: Record<string, Unit> = {
	m: 'minute',
	h: 'hour',
	d: 'day',
	w: 'week',
	mo: 'month',
	y: 'year',
};
const SHORT_RE = /^(\d+)\s*(mo|m|h|d|w|y)$/i;
const MAX_EVERY = 100_000;

/** null: значения нет. 'bad': значение есть, но не читается. */
export function parseRepeat(value: unknown): Repeat | null | 'bad' {
	if (value === null || value === undefined) return null;
	if (typeof value !== 'string') return 'bad';
	const text = value.trim().toLowerCase();
	if (text === '') return null;
	const named = Object.prototype.hasOwnProperty.call(NAMED, text)
		? NAMED[text]
		: undefined;
	if (named) return named;
	const match = SHORT_RE.exec(text);
	const unit = SHORT[match?.[2]?.toLowerCase() ?? ''];
	const every = Number(match?.[1]);
	if (!match || !unit || every < 1 || every > MAX_EVERY) return 'bad';
	return { every, unit };
}

function addMonths(start: number, months: number): number {
	const d = new Date(start);
	const day = d.getDate();
	d.setDate(1);
	d.setMonth(d.getMonth() + months);
	const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
	d.setDate(Math.min(day, last));
	return d.getTime();
}

/** n-е срабатывание (n = 0 — само начальное время, n < 0 — в прошлое). */
export function occurrence(start: number, r: Repeat, n: number): number {
	const k = n * r.every;
	switch (r.unit) {
		case 'minute':
			return start + k * 60_000;
		case 'hour':
			return start + k * 3_600_000;
		case 'day':
		case 'week': {
			const d = new Date(start);
			d.setDate(d.getDate() + k * (r.unit === 'week' ? 7 : 1));
			return d.getTime();
		}
		case 'month':
			return addMonths(start, k);
		case 'year':
			return addMonths(start, k * 12);
	}
}

const APPROX_MS: Record<Unit, number> = {
	minute: 60_000,
	hour: 3_600_000,
	day: 86_400_000,
	week: 604_800_000,
	month: 2_629_800_000,
	year: 31_557_600_000,
};

/** Последнее срабатывание не позже `now`, либо null, если начало ещё впереди. */
export function lastOccurrence(
	start: number,
	r: Repeat,
	now: number,
): number | null {
	if (start > now) return null;
	let n = Math.floor((now - start) / (APPROX_MS[r.unit] * r.every));
	while (occurrence(start, r, n + 1) <= now) n++;
	while (n > 0 && occurrence(start, r, n) > now) n--;
	return occurrence(start, r, n);
}

/** Ближайшее срабатывание не раньше `now` (само начало, если оно ещё впереди). */
export function nextOccurrence(start: number, r: Repeat, now: number): number {
	if (start >= now) return start;
	let n = Math.floor((now - start) / (APPROX_MS[r.unit] * r.every));
	while (occurrence(start, r, n) < now) n++;
	while (n > 0 && occurrence(start, r, n - 1) >= now) n--;
	return occurrence(start, r, n);
}

/** Последний наг для срока `target`, не позже `now` и не позже самого срока. */
export function lastNag(target: number, nag: Nag, now: number): number | null {
	// Начало окна: target минус `days` календарных дней в локальном времени.
	const start = occurrence(target, { every: nag.days, unit: 'day' }, -1);
	return lastOccurrence(start, nag.interval, Math.min(now, target));
}

const UNIT_SUFFIX: Record<Unit, string> = {
	minute: 'm',
	hour: 'h',
	day: 'd',
	week: 'w',
	month: 'mo',
	year: 'y',
};

/** Интервал в том же виде, в каком его вводят: `2h`, `1d`, `1mo`. */
export function formatRepeat(r: Repeat): string {
	return `${r.every}${UNIT_SUFFIX[r.unit]}`;
}