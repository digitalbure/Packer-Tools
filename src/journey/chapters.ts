/** Chapter copy for the 3D journey. Every line describes something the app does today (see components/landing/content.ts). */
export interface Chapter {
  step: string;
  title: string;
  body: string;
  /** Appended on its own line; the kiosk plan name comes from live plan data. */
  note?: 'kiosk';
}

export const CHAPTERS_COPY: Chapter[] = [
  { step: 'A job', title: 'Know where every piece of kit is.', body: 'One case, eleven items, each with a name and a tag. Scroll to see a job run in Packer Tools, from the shelf to the shoot and back.' },
  { step: 'Catalogue', title: 'Start with what you own.', body: 'Every item in your library gets a name, an asset tag, a photo and a place: a case, a depot, or a named person.' },
  { step: 'Pack', title: 'Pack from a list.', body: 'Build a packing list or a reusable kit. Progress shows as each item is packed, so the gap shows before the truck leaves.' },
  { step: 'Tag', title: 'Tag every item.', body: 'Print tape-style labels and QR codes from Label Studio. Scan a tag or search by name or serial number to find anything.' },
  { step: 'Sign out', title: 'Sign it out at a kiosk.', body: 'A tablet takes the borrower’s name, email, signature and expected return date, then emails a receipt.', note: 'kiosk' },
  { step: 'On the road', title: 'Keeps working with no signal.', body: 'Check-outs queue on the device and sync when it is back online. See who has what, wherever the case has gone.' },
  { step: 'Back', title: 'Back, and counted.', body: 'Scan everything back in. The list shows what is missing, and the orange slot stays orange until the item is home.' },
];

export const SAMPLE_NOTE = 'Sample kit and sample screen. Items shown are not real customer data.';
