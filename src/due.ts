import {
	lastNag,
	lastOccurrence,
	nextOccurrence,
	type Nag,
	type Repeat,
} from './repeat.ts';

// Picks what fires on one tick. No Obsidian imports, so this file runs under `node --test`.

/** A reminder fired this long after its time is labelled as missed. */
export const LATE_AFTER_MS = 5 * 60 * 1000;

/** More late reminders than this in one tick become a single summary. */
export const SUMMARY_ABOVE = 5;

export interface Dueable {
	file: { path: string };
	dueAt: number;
	repeat?: Repeat;
	nag?: Nag;
	/** Для нага: срок, к которому он относится. */
	target?: number;
}

export interface DueResult<T> {
	onTime: T[];
	late: T[];
	summary: T[];
}

/**
 * The whole firing rule: a reminder fires when it is due after the last check
 * and at or before now. Anything at or before the last check has been handled,
 * so nothing else needs to remember what fired.
 */
export function selectDue<T extends Dueable>(
	reminders: T[],
	lastCheck: number,
	now: number,
): DueResult<T> {
	const seen = new Set<string>();
	const due: T[] = [];
	for (const item of reminders) {
	const main = item.repeat
		? lastOccurrence(item.dueAt, item.repeat, now)
		: item.dueAt;
	const mainFires = main !== null && main > lastCheck && main <= now;

	let reminder: T | null = null;
	if (mainFires) {
		reminder = main === item.dueAt ? item : { ...item, dueAt: main };
	} else if (item.nag) {
		const target = item.repeat
			? nextOccurrence(item.dueAt, item.repeat, now)
			: item.dueAt;
		const tick = lastNag(target, item.nag, now);
		if (tick !== null && tick > lastCheck && tick <= now) {
			reminder = { ...item, dueAt: tick, target };
		}
	}
	if (!reminder) continue;

	// Two sources on one note giving the same minute fire once.
	const key = `${reminder.file.path}\n${reminder.dueAt}`;
	if (seen.has(key)) continue;
	seen.add(key);
	due.push(reminder);
	}
	due.sort((a, b) => a.dueAt - b.dueAt);

	const onTime = due.filter((r) => now - r.dueAt <= LATE_AFTER_MS);
	const late = due.filter((r) => now - r.dueAt > LATE_AFTER_MS);
	return late.length > SUMMARY_ABOVE
		? { onTime, late: [], summary: late }
		: { onTime, late, summary: [] };
}
