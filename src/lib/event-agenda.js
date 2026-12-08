// PostgreSQL's chapter event date is a timestamp without time zone (South Africa).
const storageKey = 'chapter-event-agenda:v1';
export { storageKey };
export function startOfEvent(value) {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(value)) return null;
	const local = value.trim().replace(' ', 'T');
	const date = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(local) ? local : local + '+02:00');
	return Number.isFinite(date.getTime()) ? date : null;
}
export function readSaved(raw) {
	try {
		const ids = JSON.parse(raw);
		return Array.isArray(ids)
			? [...new Set(ids.filter((id) => typeof id === 'string'))].slice(0, 500)
			: [];
	} catch {
		return [];
	}
}
export function orderedEvents(events) {
	return events
		.filter((e) => e && typeof e.id === 'string' && e.topic && startOfEvent(e.date))
		.slice()
		.sort((a, b) => startOfEvent(a.date) - startOfEvent(b.date) || a.id.localeCompare(b.id));
}
const escaped = (value) =>
	String(value ?? '')
		.replace(/\\/g, '\\\\')
		.replace(/\r\n|\r|\n/g, '\\n')
		.replace(/;/g, '\\;')
		.replace(/,/g, '\\,')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
const stamp = (d) =>
	d
		.toISOString()
		.replace(/[-:]/g, '')
		.replace(/\.\d{3}/, '');
// Fold by UTF-8 octets, preserving whole code points and reserving one byte for the continuation.
function fold(line) {
	const encoder = new TextEncoder();
	let out = '',
		bytes = 0;
	for (const c of line) {
		const n = encoder.encode(c).length;
		if (bytes + n > 75) {
			out += '\r\n ';
			bytes = 1;
		}
		out += c;
		bytes += n;
	}
	return out;
}
export function agendaCalendar(events, now = new Date()) {
	const lines = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Chapter Events//Personal Agenda//EN',
		'CALSCALE:GREGORIAN'
	];
	for (const event of orderedEvents(events)) {
		lines.push(
			'BEGIN:VEVENT',
			'UID:' + encodeURIComponent(event.id) + '@chapter-events',
			'DTSTAMP:' + stamp(now),
			'DTSTART:' + stamp(startOfEvent(event.date)),
			'SUMMARY:' + escaped(event.topic)
		);
		if (event.venue) lines.push('LOCATION:' + escaped(event.venue));
		lines.push('END:VEVENT');
	}
	return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
