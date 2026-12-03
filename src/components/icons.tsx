// Stroke icons from the CRM Auth Flows design.
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export const IconEye = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></svg>
)
export const IconEyeOff = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base}><path d="M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.7M6.4 6.9C3.9 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1M9.9 10a3 3 0 0 0 4.2 4.2" /></svg>
)
export const IconAlert = () => (
  <svg className="ico" width="16" height="16" viewBox="0 0 24 24" {...base}><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5v.01" /></svg>
)
export const IconClock = () => (
  <svg className="ico" width="16" height="16" viewBox="0 0 24 24" {...base}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
)
export const IconLock = ({ size = 16, className = 'ico' }: { size?: number; className?: string }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" {...base}><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
)
export const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
)
export const IconBrokenLink = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" {...base}><path d="M9.5 14.5l5-5" /><path d="M11 6.5l1.5-1.5a4.2 4.2 0 0 1 6 6L17 12.5" /><path d="M13 17.5L11.5 19a4.2 4.2 0 0 1-6-6L7 11.5" /><path d="M4 4l16 16" /></svg>
)
export const IconMail = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" {...base}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="M4 7l8 6 8-6" /></svg>
)
export const IconBack = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
)
export const IconSearch = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>
)
export const IconInbox = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}><path d="M4 13h4l1.5 2.5h5L16 13h4" /><path d="M5.5 5h13l1.5 8v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z" /></svg>
)
export const IconPipeline = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}><rect x="3.5" y="4" width="4.5" height="16" rx="1.5" /><rect x="9.75" y="4" width="4.5" height="11" rx="1.5" /><rect x="16" y="4" width="4.5" height="7" rx="1.5" /></svg>
)
export const IconSettings = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
)
export const IconSignOut = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" /></svg>
)
export const IconChevron = ({ up = false }: { up?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base}><path d={up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>
)
export const IconPhoto = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="M20 16l-4.5-4.5L7 19.5" /></svg>
)
export const IconMic = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></svg>
)
export const IconDoc = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}><path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z" /><path d="M14 3.5V8h4.5" /></svg>
)
export const IconPerson = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base}><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" /></svg>
)
export const IconSend = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base}><path d="M4.5 12h14M13 6l6 6-6 6" /></svg>
)
export const IconRetry = () => (
  <svg className="ico" width="16" height="16" viewBox="0 0 24 24" {...base}><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4.5v4h-4" /></svg>
)
export const IconTrash = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base}><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
)
export const IconArrowDown = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base}><path d="M12 5v14M6 13l6 6 6-6" /></svg>
)
export const IconTicks = ({ read = false }: { read?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={1.8} stroke={read ? '#2e7d4f' : 'currentColor'}><path d="M2.5 12.5l4 4 8.5-9M10.5 16l.5.5 8.5-9" /></svg>
)
export const IconSound = ({ on }: { on: boolean }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base}><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />{on ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}</svg>
)
export const IconClose = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}><path d="M6 6l12 12M18 6L6 18" /></svg>
)
