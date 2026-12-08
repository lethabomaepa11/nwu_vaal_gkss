import test from 'node:test';
import assert from 'node:assert/strict';
import { readSaved, orderedEvents, startOfEvent, agendaCalendar } from '../src/lib/event-agenda.js';
import { load } from '../src/routes/events/+page.server.js';
test('wall-clock dates from the database are interpreted in South Africa, explicit offsets kept', () => {
	assert.equal(startOfEvent('2027-01-21 18:15:00').toISOString(), '2027-01-21T16:15:00.000Z');
	assert.equal(startOfEvent('2027-01-21T18:15:00Z').toISOString(), '2027-01-21T18:15:00.000Z');
	assert.equal(startOfEvent('unknown'), null);
});
test('saved choices tolerate corrupt storage and duplicate entries', () => {
	assert.deepEqual(readSaved('null'), []);
	assert.deepEqual(readSaved('{'), []);
	assert.deepEqual(readSaved('["one",5,"one","two"]'), ['one', 'two']);
});
test('calendar contains stable identities, UTC starts, no invented durations, valid line folds', () => {
	const one = {
		id: 'a',
		topic: 'Design, Systems; Studio',
		date: '2027-01-21T18:15:00',
		venue: 'Māori ' + '界'.repeat(68)
	};
	const bad = { ...one, id: 'b', date: 'unknown' };
	assert.deepEqual(orderedEvents([bad, one]), [one]);
	const ics = agendaCalendar([one, bad], new Date('2026-12-08T08:00:00Z'));
	assert.match(ics, /DTSTART:20270121T161500Z/);
	assert.match(ics, /UID:a@chapter-events/);
	assert.ok(!ics.includes('DTEND'));
	assert.ok(ics.includes('SUMMARY:Design\\, Systems\\; Studio'));
	assert.ok(ics.includes('\r\n '));
	assert.ok(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
	assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});
test('event feed requests only public event fields and distinguishes an outage', async () => {
	const calls = [];
	const query = {
		select(x) {
			calls.push(x);
			return this;
		},
		eq(k, v) {
			calls.push([k, v]);
			return this;
		},
		order() {
			return { data: null, error: { message: 'unavailable' } };
		}
	};
	const res = await load({
		locals: {
			supabase: {
				from(t) {
					calls.push(t);
					return query;
				}
			}
		}
	});
	assert.deepEqual(calls, ['events', 'id,topic,date,venue', ['public', true]]);
	assert.equal(res.unavailable, true);
	assert.deepEqual(res.events, []);
});
