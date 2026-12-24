import { redirect } from '@sveltejs/kit';
import { buildWrapped } from '$lib/server/wrapped.js';

/** @type {import('./$types').PageServerLoad} */
export function load({ locals }) {
  const wrapped = buildWrapped(locals.user.id, { household: locals.household });
  // outside 14–31 December, or without enough of a year to tell
  if (!wrapped) throw redirect(303, '/insights');
  return { wrapped, currency: locals.user.currency, dateFormat: locals.user.date_format };
}
