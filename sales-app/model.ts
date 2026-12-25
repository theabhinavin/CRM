export const money = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
export const now = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
export const day = () => new Date().toLocaleDateString('en-CA');
export const customers = [
  {
    name: 'Kalpataru Projects',
    contact: 'Rohan Shah',
    area: 'Worli',
    distance: 1.2,
    grade: 'A+',
    phone: '98••• 19012',
    notes: 'Confirm hoist capacity for Tower B.',
  },
  {
    name: 'L&T Construction',
    contact: 'Aarav Nair',
    area: 'Lower Parel',
    distance: 2.4,
    grade: 'A',
    phone: '98••• 82523',
    notes: 'Review the fire lift estimate.',
  },
  {
    name: 'Dosti Realty',
    contact: 'Kavita Roy',
    area: 'Prabhadevi',
    distance: 3.8,
    grade: 'B',
    phone: '98••• 12245',
    notes: 'Present bar bending options.',
  },
  {
    name: 'Tata Projects',
    contact: 'Deep Rao',
    area: 'Dadar',
    distance: 5.6,
    grade: 'C',
    phone: '98••• 20145',
    notes: 'Follow up on payment receipt.',
  },
];
export type Client = (typeof customers)[number];
export const bills = [
  { id: 0, invoice: 'INV-2480', amount: 185000, status: 'Pending' },
  { id: 1, invoice: 'INV-2376', amount: 248000, status: 'Partially paid' },
  { id: 2, invoice: 'INV-2285', amount: 96000, status: 'Overdue' },
  { id: 3, invoice: 'INV-2447', amount: 142000, status: 'Paid' },
];
export type EventRow = { type: string; id: number; at: string; note: string };
export type Quote = {
  id: number;
  model: string;
  pic: string;
  details: string;
  unit: number;
  qty: number;
  freight: number;
  erection: number;
  discount: number;
  gst: number;
  total: number;
  approval: boolean;
};
export const seed = () => ({
  date: day(),
  clients: customers,
  active: true,
  site: -1,
  start: '09:00 am',
  events: [
    {
      type: 'Call',
      id: 1,
      at: '09:35 am',
      note: 'Incoming · 03:18 • Confirmed lift requirement for 20 floors. Share a quotation.',
    },
    { type: 'Missed', id: 2, at: '09:20 am', note: 'Missed call · Call back before lunch.' },
    { type: 'Attendance', id: 0, at: '09:00 am', note: 'Checked in · Mumbai branch' },
  ] as EventRow[],
  quotes: [] as Quote[],
  tasks: [
    { id: 0, text: 'Site survey', when: '10:30 am', done: false },
    { id: 1, text: 'Review lift proposal', when: '01:30 pm', done: false },
    { id: 2, text: 'Payment follow-up', when: '04:00 pm', done: false },
  ],
  seen: false,
});
export type State = ReturnType<typeof seed>;
export const storeKey = 'spartan-field-demo-v1';
export function restore(): State {
  try {
    const s = JSON.parse(localStorage.getItem(storeKey) || 'null');
    if (s)
      return s.date === day()
        ? s
        : {
            ...seed(),
            clients: s.clients,
            quotes: s.quotes,
            tasks: s.tasks.filter((t: State['tasks'][number]) => !t.done),
          };
  } catch {}
  return seed();
}
export function checkVisit(gps: string, active: boolean) {
  if (!active) return 'Start your workday before checking in.';
  if (gps === 'mock') return 'Mock location detected. Check-in blocked.';
  if (gps === 'far') return 'Outside the 150 m site boundary. Move closer to check in.';
  if (gps === 'fast') return 'Travel time mismatch. 18 km in 3 minutes flagged for review.';
  return '';
}
export function matchClient(list: Client[], input: Client) {
  return list.findIndex(
    (c) =>
      c.name.trim().toLowerCase() === input.name.trim().toLowerCase() ||
      (!!input.phone && c.phone.replace(/\s/g, '') === input.phone.replace(/\s/g, '')),
  );
}

export function calendarEvent(client: Client, text: string, when: string) {
  const date = new Date(when);
  const clean = (s: string) => s.replace(/[\\,;]/g, '\\$&').replace(/[\r\n]+/g, ' ');
  const stamp = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d+Z/, 'Z');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Spartan India//Sales Demo//EN',
    'BEGIN:VEVENT',
    'UID:' + stamp(date) + '-' + encodeURIComponent(client.name + text) + '@sales-demo.local',
    'DTSTAMP:' + stamp(new Date()),
    'SUMMARY:' + clean(client.name + ' - ' + text),
    'DTSTART:' + stamp(date),
    'DTEND:' + stamp(new Date(date.getTime() + 1800000)),
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Sales reminder',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
