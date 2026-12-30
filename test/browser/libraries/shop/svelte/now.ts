import { type Control, makeControl } from '../shop.js';

/** The control of the shop that is open: Svelte views cannot be made inside a function. */
export const now: { control: Control } = { control: makeControl() };
