<script>
	import { onMount } from 'svelte';
	import Seo from '$lib/components/SEO.svelte';
	import CalendarView from '$lib/components/EventAgendaMonth.svelte';
	import {
		startOfEvent,
		storageKey,
		readSaved,
		orderedEvents,
		agendaCalendar
	} from '$lib/event-agenda.js';
	let { data } = $props();
	let query = $state(''),
		view = $state('Upcoming'),
		saved = $state([]),
		ready = $state(false),
		feedback = $state('');
	const views = ['Upcoming', 'Past', 'Saved'];
	let all = $derived(orderedEvents(data.events));
	let selected = $derived(all.filter((e) => saved.includes(e.id)));
	let shown = $derived(
		all.filter((e) => {
			const starts = startOfEvent(e.date).getTime();
			return (
				(view === 'Saved'
					? saved.includes(e.id)
					: view === 'Past'
						? starts < data.asOf
						: starts >= data.asOf) &&
				(e.topic + ' ' + (e.venue ?? '')).toLowerCase().includes(query.trim().toLowerCase())
			);
		})
	);
	const format = new Intl.DateTimeFormat('en-ZA', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
		timeZone: 'Africa/Johannesburg'
	});
	onMount(() => {
		try {
			saved = readSaved(localStorage.getItem(storageKey));
		} catch {
			feedback = 'Storage unavailable. Changes will last only in this tab.';
		}
		ready = true;
	});
	function toggle(e) {
		const remove = saved.includes(e.id);
		if (!remove && saved.length >= 500) {
			feedback = 'Your agenda is full. Remove a saved event first.';
			return;
		}
		saved = remove ? saved.filter((id) => id !== e.id) : [...saved, e.id];
		feedback = remove ? 'Event removed from your agenda.' : 'Event saved to your agenda.';
		try {
			localStorage.setItem(storageKey, JSON.stringify(saved));
		} catch {
			feedback += ' Browser storage is unavailable; changes last only in this tab.';
		}
	}
	function download() {
		if (!selected.length) return;
		const url = URL.createObjectURL(
			new Blob([agendaCalendar(selected)], { type: 'text/calendar;charset=utf-8' })
		);
		const link = document.createElement('a');
		link.href = url;
		link.download = 'chapter-agenda.ics';
		document.body.append(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		feedback = 'Calendar file prepared. Import it into your calendar app.';
	}
</script>

<Seo
	title="Chapter events"
	desc="Browse published chapter events and save your personal calendar."
/>
<section class="agenda" aria-labelledby="agenda-heading">
	<header>
		<p class="kicker">CHAPTER PROGRAMME</p>
		<h1 id="agenda-heading">Chapter events</h1>
		<p>Build your own agenda. Times are South African Standard Time (UTC+2).</p>
	</header>
	{#if data.unavailable}
		<p role="alert">
			The programme couldn’t be loaded. Refresh to try again. Your saved choices haven’t changed.
		</p>
	{:else}
		<div class="controls">
			<label
				>Search events <input
					type="search"
					bind:value={query}
					placeholder="Event or venue"
				/></label
			>
			<div class="tabs-row" aria-label="Event filters">
				{#each views as v}<button
						class="tab-button"
						aria-pressed={view === v}
						onclick={() => {
							view = v;
							query = '';
						}}>{v}{v === 'Saved' ? ' (' + selected.length + ')' : ''}</button
					>{/each}
			</div>
		</div>
		<p class="note">
			Saved choices stay in this browser. Saving is not registration and does not reserve a place.
		</p>
		{#if selected.length}<button class="action" onclick={download}
				>Download saved calendar (.ics)</button
			>{/if}
		<p class="status" aria-live="polite">{feedback}</p>
		{#if shown.length}
			<ul>
				{#each view === 'Past' ? [...shown].reverse() : shown as e (e.id)}
					<li>
						<p class="date">
							<time datetime={startOfEvent(e.date).toISOString()}
								>{format.format(startOfEvent(e.date))} SAST</time
							>
						</p>
						<h2>{e.topic}</h2>
						<p>{e.venue || 'Venue to be confirmed'}</p>
						<div class="actions">
							<a href={'/events/' + encodeURIComponent(e.id)}>Event details</a>
							<button
								disabled={!ready}
								aria-pressed={saved.includes(e.id)}
								onclick={() => toggle(e)}
								>{saved.includes(e.id) ? 'Remove from agenda' : 'Save to agenda'}</button
							>
						</div>
					</li>
				{/each}
			</ul>
		{:else}<p class="empty">
				{query.trim()
					? 'No events match your search.'
					: view === 'Saved'
						? 'You haven’t saved any published events yet.'
						: 'No ' + view.toLowerCase() + ' events to show.'}
			</p>{/if}
		{#if all.length}<details>
				<summary>Month calendar</summary><CalendarView events={all} />
			</details>{/if}
	{/if}
</section>

<style>
	.agenda {
		max-width: 70rem;
		margin: auto;
		padding: clamp(1.2rem, 4vw, 3rem);
		color: #152a32;
	}
	.agenda header {
		padding: 1.5rem 0 1.2rem;
		border-bottom: 2px solid #3e6260;
	}
	.kicker,
	.date {
		letter-spacing: 0.08em;
		font-weight: 700;
		font-size: 0.8rem;
		color: #285b55;
	}
	.agenda h1 {
		font-size: clamp(2.3rem, 6vw, 4rem);
		font-weight: 750;
		line-height: 1.1;
		margin: 0.4rem 0;
	}
	.agenda h2 {
		font-size: 1.5rem;
		font-weight: 700;
		line-height: 1.2;
		margin: 0.55rem 0;
	}
	.controls,
	.actions,
	.tabs-row {
		display: flex;
		gap: 0.65rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.controls {
		justify-content: space-between;
		margin: 1.5rem 0 0.7rem;
	}
	.controls label {
		font-weight: 650;
	}
	.controls input {
		display: block;
		background: white;
		color: #152a32;
		border: 1px solid #899e99;
		padding: 0.55rem;
		border-radius: 0.4rem;
	}
	.agenda button,
	.actions a {
		padding: 0.5rem 0.8rem;
		border: 1px solid #657f7c;
		border-radius: 0.45rem;
		background: #fff;
		color: #123c36;
	}
	.agenda button[aria-pressed='true'],
	.agenda .action {
		background: #154d45;
		color: white;
	}
	.agenda button:disabled {
		opacity: 0.55;
	}
	.note,
	.status {
		font-size: 0.9rem;
		margin: 0.6rem 0;
	}
	.status:empty {
		margin: 0;
	}
	.agenda ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 1rem;
		margin: 1rem 0;
		padding: 0;
		list-style: none;
	}
	.agenda li,
	.empty {
		padding: 1.2rem;
		background: white;
		border-radius: 0.75rem;
		border: 1px solid #b4c6c1;
	}
	.actions {
		margin-top: 1rem;
	}
	.agenda details {
		margin: 2rem 0;
	}
	.agenda summary {
		cursor: pointer;
		font-weight: 700;
		padding: 0.75rem 0;
	}
</style>
