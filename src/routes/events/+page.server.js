export const load = async ({ locals: { supabase } }) => {
	const { data, error } = await supabase
		.from('events')
		.select('id,topic,date,venue')
		.eq('public', true)
		.order('date', { ascending: true });
	return { events: error ? [] : (data ?? []), unavailable: Boolean(error), asOf: Date.now() };
};
