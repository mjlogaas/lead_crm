// Date labels for the inbox and chat, in the browser's locale and time zone.
const DAY = 86_400_000

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function shortDate(d: Date) {
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric'
  return d.toLocaleDateString([], opts)
}

// Separator in the thread: Today, Yesterday, or "Nov 30".
export function dayLabel(iso: string) {
  const d = new Date(iso)
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return shortDate(d)
}

// Inbox row time: 10:48, Yesterday, Mon, or Nov 30.
export function rowTime(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY)
  if (days === 0) return clock(iso)
  if (days === 1) return 'Yesterday'
  if (days < 7) return d.toLocaleDateString([], { weekday: 'short' })
  return shortDate(d)
}

// "Dec 3, 10:44"
export function dateTime(iso: string) {
  return `${shortDate(new Date(iso))}, ${clock(iso)}`
}

export function sameDay(a: string, b: string) {
  return startOfDay(new Date(a)) === startOfDay(new Date(b))
}

// Time since, for pipeline cards: Just now, 3 min, 2 h, 1 d.
export function ago(iso: string | null) {
  if (!iso) return ''
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000)
  if (min < 1) return 'Just now'
  if (min < 60) return `${min} min`
  if (min < 1440) return `${Math.floor(min / 60)} h`
  return `${Math.floor(min / 1440)} d`
}

// "Today, 10:41" / "Dec 1, 16:02"
export function whenLabel(iso: string) {
  return `${dayLabel(iso)}, ${clock(iso)}`
}
