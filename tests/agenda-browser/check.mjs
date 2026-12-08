import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, readdir, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url));
if ((await readdir(root)).some((x) => /^\.env($|\.)/.test(x) && x !== '.env.example'))
	throw Error('Use a clean checkout without environment files.');
const events = [
	{ id: 'future-a', topic: 'Design Sprint', date: '2099-01-21T18:15:00', venue: 'Studio A' },
	{ id: 'future-b', topic: 'Build Night', date: '2099-01-24T08:00:00', venue: 'Studio B' },
	{ id: 'old', topic: 'Retrospective', date: '2000-01-01T10:00:00', venue: 'Studio C' }
];
let failFeed = false,
	queries = 0,
	memberReads = 0;
const mock = createServer((req, res) => {
	const u = new URL(req.url, 'http://localhost');
	res.setHeader('content-type', 'application/json');
	if (u.pathname === '/rest/v1/events') {
		if (
			u.searchParams.get('public') !== 'eq.true' ||
			u.searchParams.get('select') !== 'id,topic,date,venue'
		) {
			res.statusCode = 400;
			return res.end(JSON.stringify({ message: 'Unexpected query' }));
		}
		queries++;
		res.statusCode = failFeed ? 503 : 200;
		return res.end(JSON.stringify(failFeed ? { message: 'Synthetic outage' } : events));
	}
	if (u.pathname === '/rest/v1/member') memberReads++;
	if (u.pathname === '/rest/v1/app_usage') {
		res.statusCode = 201;
		return res.end('[]');
	}
	res.statusCode = 404;
	res.end('[]');
});
const listen = async (server) => {
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	return server.address().port;
};
const mockPort = await listen(mock);
const reserve = createServer();
const port = await listen(reserve);
reserve.close();
await once(reserve, 'close');
const origin = 'http://127.0.0.1:' + port;
const baseEnv = Object.fromEntries(
	Object.entries(process.env).filter(([key]) =>
		/^(PATH|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|HOME|USERPROFILE|TEMP|TMP|TMPDIR|LOCALAPPDATA|APPDATA|CI)$/i.test(
			key
		)
	)
);
const env = {
	...baseEnv,
	PUBLIC_SUPABASE_URL: 'http://127.0.0.1:' + mockPort,
	PUBLIC_SUPABASE_ANON_KEY: 'test-fixture-key',
	GROQ_API_KEY: 'test-fixture',
	BREVO_API_KEY: 'test-fixture',
	CRYPTO_KEY: 'test-fixture',
	PUBLIC_CHAPTER_NAME: 'Chapter fixture',
	PUBLIC_CHAPTER_INSTITUTION: 'Synthetic chapter',
	PUBLIC_CHAPTER_URL: origin
};
for (const k of ['EMAIL', 'TWITTER', 'LINKEDIN', 'INSTAGRAM', 'GITHUB'])
	env['PUBLIC_CHAPTER_' + k] = '';
let browser, app;
let log = '';
function run(args) {
	const p = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), ...args], {
		cwd: root,
		env,
		windowsHide: true,
		stdio: ['ignore', 'pipe', 'pipe']
	});
	for (const pipe of [p.stdout, p.stderr]) pipe.on('data', (x) => (log = (log + x).slice(-9000)));
	return p;
}
try {
	const build = run(['build']);
	assert.equal((await once(build, 'exit'))[0], 0, 'Production build failed: ' + log);
	console.log('PASS production SvelteKit/Netlify build');
	log = '';
	app = run(['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort']);
	let ok = false;
	for (let i = 0; i < 200; i++) {
		if (app.exitCode !== null) break;
		try {
			if ((await fetch(origin + '/events')).ok) {
				ok = true;
				break;
			}
		} catch {}
		await new Promise((r) => setTimeout(r, 250));
	}
	assert.ok(ok, 'Production preview did not start: ' + log);
	browser = await chromium.launch({
		headless: true,
		...(process.platform === 'win32' ? { channel: 'msedge' } : {})
	});
	for (const [name, width] of [
		['desktop', 1280],
		['mobile', 390]
	]) {
		const ctx = await browser.newContext({
			viewport: { width, height: 850 },
			timezoneId: 'America/New_York',
			permissions: [],
			serviceWorkers: 'block'
		});
		const page = await ctx.newPage();
		page.setDefaultTimeout(12000);
		await ctx.route('**/*', (route) => {
			const u = new URL(route.request().url());
			return [origin, 'http://127.0.0.1:' + mockPort].includes(u.origin)
				? route.continue()
				: route.abort();
		});
		await page.goto(origin + '/events');
		await page.getByRole('heading', { name: 'Chapter events' }).waitFor();
		await page.getByRole('button', { name: 'Save to agenda' }).first().waitFor();
		const card = page
			.getByRole('listitem')
			.filter({ has: page.getByRole('heading', { name: 'Design Sprint' }) });
		assert.ok((await card.innerText()).includes('18:15 SAST'));
		await page.getByRole('searchbox').fill('Studio A');
		assert.equal(await page.getByRole('heading', { name: 'Build Night' }).count(), 0);
		await card.getByRole('button', { name: 'Save to agenda' }).click();
		await page.reload();
		await page.getByRole('button', { name: 'Saved (1)' }).click();
		assert.equal(
			await card.getByRole('link', { name: 'Event details' }).getAttribute('href'),
			'/events/future-a'
		);
		await mkdir(resolve(root, 'tests/agenda-browser/artifacts'), { recursive: true });
		await page.screenshot({
			path: resolve(root, 'tests/agenda-browser/artifacts/saved-' + name + '.png'),
			animations: 'disabled'
		});
		const dl = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Download saved calendar (.ics)' }).click();
		const file = await dl;
		assert.equal(file.suggestedFilename(), 'chapter-agenda.ics');
		const contents = await readFile(await file.path(), 'utf8');
		assert.ok(contents.includes('DTSTART:20990121T161500Z'));
		assert.ok(!contents.includes('Build Night'));
		await card.getByRole('button', { name: 'Remove from agenda' }).click();
		await page.getByText('You haven’t saved any published events yet.').waitFor();
		await page.getByRole('button', { name: 'Past', exact: true }).click();
		await page.getByRole('heading', { name: 'Retrospective' }).waitFor();
		await page.getByRole('button', { name: 'Upcoming', exact: true }).click();
		await page.getByRole('searchbox').fill('Nothing matches');
		await page.getByText('No events match your search.').waitFor();
		await page.getByText('Month calendar', { exact: true }).click();
		await page.getByRole('button', { name: 'Next month' }).waitFor();
		assert.ok(
			await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
			'page overflows horizontally'
		);
		await ctx.close();
		console.log(
			'PASS ' +
				name +
				' search, save, reload, SAST calendar export, remove, past, empty states and month view'
		);
	}
	failFeed = true;
	const r = await fetch(origin + '/events');
	assert.equal(r.status, 200);
	assert.ok((await r.text()).includes('The programme couldn’t be loaded'));
	assert.ok(queries >= 3);
	assert.equal(memberReads, 0);
	console.log('PASS backend error state and no member-directory requests');
} catch (err) {
	console.error(log);
	throw err;
} finally {
	await browser?.close();
	if (app && app.exitCode === null) {
		const end = once(app, 'exit');
		app.kill();
		await end;
	}
	mock.closeAllConnections();
	mock.close();
}
