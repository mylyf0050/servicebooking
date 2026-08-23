// How long an unpaid PENDING booking still blocks its slot for other
// customers before it's treated as abandoned. Long enough to cover a
// normal Paystack checkout, short enough that a customer who never pays
// doesn't lock the slot forever. Used by both the availability check (to
// stop treating an old pending booking as blocking) and the cleanup cron
// (to actually cancel it in the database).
export const SLOT_BLOCK_GRACE_MINUTES = 15;

// How far ahead of an appointment to send the SMS reminder. Wider than a
// strict "24 hours before" because the reminder cron is designed to run
// once daily (Vercel's free Hobby tier rejects cron schedules faster than
// once per day at deploy time — see vercel.json) — a 36-hour window means
// a single daily run at 9am still catches every booking happening
// "tomorrow", not just ones exactly 24h out. Tighten this if you move to
// a more frequent schedule (Vercel Pro or an external scheduler).
export const REMINDER_LEAD_HOURS = 36;
