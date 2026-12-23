/** Business dates are stored as noon UTC so they never slip a day. */
const ZONE = process.env.DEALER_TIME_ZONE || 'America/Chicago';

export function businessDate(ymd: string) {
  return new Date(`${ymd}T12:00:00.000Z`);
}

export function todayYmd(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export const businessToday = () => businessDate(todayYmd());
