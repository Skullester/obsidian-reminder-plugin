import { parseRepeat } from './repeat.ts';
// Settings types, defaults and checks. No Obsidian imports, so this file runs under `node --test`.

export type Source =
	| { kind: 'single'; property: string }
	| { kind: 'pair'; dayProperty: string; timeProperty: string };

export interface Settings {
	version: 1;
	scope: 'vault' | 'folders';
	folders: string[];
	sources: Source[];
	/** Интервал повтора после срока; '' = выключено. */
	repeat: string;
	/** Интервал напоминаний до срока; '' = выключено. */
	nag: string;
	/** За сколько дней до срока начинаются напоминания. */
	nagDays: number;
	defaultTime: string;
	nagProperty: string;
}

export const DEFAULT_SETTINGS: Settings = {
	version: 1,
	scope: 'vault',
	folders: [],
	sources: [{ kind: 'single', property: 'reminder' }],
	repeat: '',
	nag: '',
	nagDays: 7,
	defaultTime: '09:00',
	nagProperty: 'remind-every',
};

/** Identifies a source. Two sources with the same key are duplicates. */
export function sourceKey(source: Source): string {
	return source.kind === 'single'
		? `single:${source.property.trim().toLowerCase()}`
		: `pair:${source.dayProperty.trim().toLowerCase()}+${source.timeProperty.trim().toLowerCase()}`;
}

/** Returns the message to show under an invalid source, or null when it is fine. */
export function validateSource(
	candidate: Source,
	existing: Source[],
): string | null {
	const names =
		candidate.kind === 'single'
			? [candidate.property]
			: [candidate.dayProperty, candidate.timeProperty];
	if (names.some((name) => name.trim() === '')) {
		return 'Enter a property name.';
	}
	if (
		candidate.kind === 'pair' &&
		candidate.dayProperty.trim().toLowerCase() ===
		candidate.timeProperty.trim().toLowerCase()
	) {
		return 'The day and the time need different properties.';
	}
	const key = sourceKey(candidate);
	if (existing.some((source) => sourceKey(source) === key)) {
		return 'This property is already in the list.';
	}
	return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readSource(value: unknown): Source | null {
	if (!isRecord(value)) return null;
	if (value.kind === 'single' && typeof value.property === 'string') {
		return { kind: 'single', property: value.property.trim() };
	}
	if (
		value.kind === 'pair' &&
		typeof value.dayProperty === 'string' &&
		typeof value.timeProperty === 'string'
	) {
		return {
			kind: 'pair',
			dayProperty: value.dayProperty.trim(),
			timeProperty: value.timeProperty.trim(),
		};
	}
	return null;
}

/**
 * Turns whatever `loadData()` returned into valid settings. `data.json` can be
 * synced or edited by hand, so nothing in it is trusted: a bad scope falls back
 * to the whole vault and an invalid source is dropped.
 */
export function readSettings(data: unknown): Settings {
	const settings: Settings = {
		...DEFAULT_SETTINGS,
		folders: [],
		sources: [...DEFAULT_SETTINGS.sources],
	};
	if (!isRecord(data)) return settings;

	if (data.scope === 'vault' || data.scope === 'folders') {
		settings.scope = data.scope;
	}
	for (const key of ['repeat', 'nag'] as const) {
		const value = data[key];
		if (typeof value === 'string' && parseRepeat(value) !== 'bad') {
			settings[key] = value.trim();
		}
	}
	if (typeof data.nagDays === 'number' && Number.isInteger(data.nagDays) && data.nagDays >= 1 && data.nagDays <= 365) {
		settings.nagDays = data.nagDays;
	}

	if (typeof data.nagProperty === 'string') {
		settings.nagProperty = data.nagProperty.trim();
	}

	if (Array.isArray(data.folders)) {
		for (const folder of data.folders) {
			if (typeof folder !== 'string') continue;
			const path = folder === '/' ? '/' : folder.replace(/\/+$/, '');
			if (path !== '' && !settings.folders.includes(path)) {
				settings.folders.push(path);
			}
		}
	}

	// An empty list is a valid choice (nothing fires), so only a missing list gets the default.
	if (Array.isArray(data.sources)) {
		settings.sources = [];
		for (const value of data.sources) {
			const source = readSource(value);
			if (source && validateSource(source, settings.sources) === null) {
				settings.sources.push(source);
			}
		}
	}

	if (typeof data.defaultTime === 'string' &&
		validateDefaultTime(data.defaultTime) === null) {
		settings.defaultTime = data.defaultTime.trim();
	}

	return settings;
}
/** Сообщение для неверного интервала; null, если значение пустое или верное. */
export function validateInterval(text: string): string | null {
	return parseRepeat(text) === 'bad'
		? 'Use daily, weekly, monthly, yearly, or 30m, 2h, 3d, 2w, 1mo, 1y.'
		: null;
}

const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export function parseClock(
	text: string,
): { hour: number; minute: number } | null {
	const match = CLOCK.exec(text.trim());
	return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

/** Сообщение для неверного времени; null, если значение пустое или верное. */
export function validateDefaultTime(text: string): string | null {
	return text.trim() === '' || parseClock(text) !== null
		? null
		: 'Use the 24-hour format, for example 09:00.';
}