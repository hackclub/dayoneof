// One-off: points YouTube thumbnails at i.ytimg.com while archive.hackclub.com is down.
// Only rows with a blank or archive thumbnail change; old values are saved to backups/ first.
//
//   node --env-file=.env scripts/backfill_yt_thumbs.js            # print what would change
//   node --env-file=.env scripts/backfill_yt_thumbs.js --apply    # write it

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tablesFor, SUBMISSION_NOT_DELETED, F } from '../src/lib/server/schema.js';

const API = 'https://api.airtable.com/v0';
const ARCHIVE_PREFIX = 'https://archive.hackclub.com/';
const BATCH_SIZE = 10;

/** @type {'dev' | 'prod'} */
const appEnv = process.env.APP_ENV?.trim().toLowerCase() === 'prod' ? 'prod' : 'dev';
const apply = process.argv.includes('--apply');

/**
 * Mirrors config.js: NAME_DEV / NAME_PROD wins, unsuffixed name is the shared fallback.
 * @param {string} name
 */
function envVar(name) {
	const value = process.env[`${name}_${appEnv.toUpperCase()}`] || process.env[name];
	if (!value) throw new Error(`missing required env var: ${name} (APP_ENV=${appEnv})`);
	return value;
}

const token = envVar('AIRTABLE_TOKEN');
const baseId = envVar('AIRTABLE_BASE_ID');
const table = tablesFor(appEnv).submissions;
const tableUrl = `${API}/${baseId}/${encodeURIComponent(table)}`;
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

/** @param {string} videoId */
const ytThumb = (videoId) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

/** @returns {Promise<{ id: string, fields: Record<string, any> }[]>} */
async function youtubeRows() {
	const filterByFormula = `AND(${SUBMISSION_NOT_DELETED}, {${F.submissions.platform}} = 'youtube', {${F.submissions.videoId}} != BLANK())`;
	const rows = [];
	let offset;
	do {
		const params = new URLSearchParams({ pageSize: '100', filterByFormula });
		for (const field of [F.submissions.videoId, F.submissions.thumbnailUrl]) params.append('fields[]', field);
		if (offset) params.set('offset', offset);
		const res = await fetch(`${tableUrl}?${params}`, { headers });
		if (!res.ok) throw new Error(`airtable GET ${table} failed: ${res.status} ${await res.text()}`);
		const page = await res.json();
		rows.push(...page.records);
		offset = page.offset;
	} while (offset);
	return rows;
}

const rows = await youtubeRows();
const targets = rows.filter((r) => {
	const thumb = String(r.fields[F.submissions.thumbnailUrl] ?? '');
	return !thumb || thumb.startsWith(ARCHIVE_PREFIX);
});
console.log(`${targets.length} of ${rows.length} youtube rows to backfill (APP_ENV=${appEnv}, table ${table})`);
for (const r of targets.slice(0, 5)) {
	console.log(`  ${r.id}: ${r.fields[F.submissions.thumbnailUrl] ?? '(blank)'} -> ${ytThumb(r.fields[F.submissions.videoId])}`);
}

if (!apply) {
	console.log('dry run, pass --apply to write');
	process.exit(0);
}

const logDir = process.env.BACKUP_DIR || 'backups';
const stamp = new Date().toISOString().slice(2, 10);
const backupPath = join(logDir, `yt_thumbs_${appEnv}_${stamp}.json`);
mkdirSync(logDir, { recursive: true });
writeFileSync(
	backupPath,
	JSON.stringify(targets.map((r) => ({ id: r.id, [F.submissions.thumbnailUrl]: r.fields[F.submissions.thumbnailUrl] ?? '' })), null, '\t')
);
console.log(`old values saved to ${backupPath}`);

let updated = 0;
for (let i = 0; i < targets.length; i += BATCH_SIZE) {
	const records = targets.slice(i, i + BATCH_SIZE).map((r) => ({
		id: r.id,
		fields: { [F.submissions.thumbnailUrl]: ytThumb(r.fields[F.submissions.videoId]) }
	}));
	const res = await fetch(tableUrl, { method: 'PATCH', headers, body: JSON.stringify({ records }) });
	if (res.status === 429) {
		await new Promise((resolve) => setTimeout(resolve, 30_000));
		i -= BATCH_SIZE;
		continue;
	}
	if (!res.ok) throw new Error(`airtable PATCH ${table} failed: ${res.status} ${await res.text()}`);
	updated += records.length;
}
console.log(`done, ${updated} rows updated`);
