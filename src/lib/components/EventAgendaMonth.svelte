<script>
	import { onMount } from 'svelte';
	import { Calendar } from '@fullcalendar/core';
	import dayGridPlugin from '@fullcalendar/daygrid';
	import { startOfEvent } from '$lib/event-agenda.js';
	let { events } = $props();
	let el;
	onMount(() => {
		// FullCalendar's UTC renderer shows the chapter wall time on every device.
		const wallTime = (date) => new Date(startOfEvent(date).getTime() + 2 * 3600000).toISOString();
		const cal = new Calendar(el, {
			plugins: [dayGridPlugin],
			timeZone: 'UTC',
			initialView: 'dayGridMonth',
			initialDate: new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 10),
			headerToolbar: { left: 'prev,next', center: 'title', right: 'today' },
			events: events
				.filter((e) => startOfEvent(e.date))
				.map((e) => ({
					title: e.topic,
					start: wallTime(e.date),
					url: '/events/' + encodeURIComponent(e.id)
				}))
		});
		cal.render();
		const details = el.closest('details');
		const resize = () => cal.updateSize();
		details?.addEventListener('toggle', resize);
		return () => {
			details?.removeEventListener('toggle', resize);
			cal.destroy();
		};
	});
</script>

<div bind:this={el} class="calendar-view"></div>

<style>
	.calendar-view {
		background: #fff;
		color: #153d36;
		padding: 0.6rem;
		border-radius: 0.55rem;
		overflow: auto;
	}
</style>
