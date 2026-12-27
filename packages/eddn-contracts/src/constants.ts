import type { EDDNJournalMessage } from './types.js'

export const EDDN_URL = 'tcp://eddn.edcd.io:9500'
export const EDDN_JOURNAL_EVENT_SCHEMA = 'https://eddn.edcd.io/schemas/journal/1'
export const EDDN_MAJOR_GAME_VERSION = '4'
export const SUPPORTED_EDDN_SOFTWARE_PREFIXES = [
  'E:D Market Connector',
  'EDDiscovery',
  'EDO Materials Helper',
  'EDDI',
  'EDDLite',
] as const
export const SUPPORTED_EDDN_EVENTS = [
  'FSDJump',
  'Location',
  'Docked',
] as const satisfies readonly EDDNJournalMessage['message']['event'][]
export const EDDN_IGNORE_OLDER_THAN_MS = 10 * 60 * 1000
// A message from a client with a wrong clock must not look newer than real data.
export const EDDN_IGNORE_NEWER_THAN_MS = 5 * 60 * 1000

const supportedEvents = new Set<string>(SUPPORTED_EDDN_EVENTS)

// apps/eddn-listener-rs/src/filter.rs repeats these rules. No check notices a new rule until you add a case
// for it to fixtures/filter.json there.
export const isSupportedEddnMessage = (message: EDDNJournalMessage, now = Date.now()): boolean => {
  const timestamp = new Date(message.message.timestamp).getTime()
  return (
    message.$schemaRef === EDDN_JOURNAL_EVENT_SCHEMA &&
    message.header.gameversion?.startsWith(EDDN_MAJOR_GAME_VERSION) === true &&
    SUPPORTED_EDDN_SOFTWARE_PREFIXES.some((prefix) =>
      message.header.softwareName.startsWith(prefix)
    ) &&
    supportedEvents.has(message.message.event) &&
    timestamp >= now - EDDN_IGNORE_OLDER_THAN_MS &&
    timestamp <= now + EDDN_IGNORE_NEWER_THAN_MS
  )
}
