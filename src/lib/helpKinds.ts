// Help in a crisis: kinds of help. Safe for client components.
export const HELP_KINDS = [
  { key: 'equipment', label: 'Lend Equipment', example: 'e.g. My compressor broke this morning. Can anyone lend one for 2 days?' },
  { key: 'cover', label: 'Cover My Clinic', example: 'e.g. I am unwell tomorrow. Can someone see 4 booked patients at my clinic or theirs?' },
  { key: 'other', label: 'Other Help', example: 'e.g. Autoclave stopped working. Can someone sterilise a few kits for me today?' },
] as const
export type HelpKind = typeof HELP_KINDS[number]['key']
