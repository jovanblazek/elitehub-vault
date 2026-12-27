import {
  EDDN_IGNORE_NEWER_THAN_MS,
  EDDN_IGNORE_OLDER_THAN_MS,
  EDDN_JOURNAL_EVENT_SCHEMA,
  EDDN_MAJOR_GAME_VERSION,
  EDDN_URL,
  SUPPORTED_EDDN_EVENTS,
  SUPPORTED_EDDN_SOFTWARE_PREFIXES,
  type EDDNJournalMessage,
} from '@elitehub/eddn-contracts'
import {
  createEddnQueueOptions,
  EDDN_JOURNAL_PROCESS_JOB_NAME,
  QueueNames,
} from '@elitehub/queue-contracts'

// Dates are strings on the wire. Any other type resolves to never, so the field map fails to typecheck.
type RustType<T> = [T] extends [string | Date]
  ? 'String'
  : [T] extends [string | Date | undefined]
    ? 'Option<String>'
    : never

type RustFields<T, K extends keyof T> = { [Key in K]: RustType<T[Key]> }

const SCHEMA_REF_FIELD = '$schemaRef' satisfies keyof EDDNJournalMessage

const HEADER_FIELDS: RustFields<EDDNJournalMessage['header'], 'softwareName' | 'gameversion'> = {
  softwareName: 'String',
  gameversion: 'Option<String>',
}

const MESSAGE_FIELDS: RustFields<
  EDDNJournalMessage['message'],
  'event' | 'StarSystem' | 'timestamp'
> = {
  event: 'String',
  StarSystem: 'String',
  timestamp: 'String',
}

const toSnakeCase = (name: string) => name.replaceAll(/(?<=[a-z])(?=[A-Z])/g, '_').toLowerCase()

const renderStruct = (name: string, fields: Record<string, string>) =>
  [
    '#[derive(Debug, Deserialize)]',
    `pub struct ${name} {`,
    ...Object.entries(fields).flatMap(([field, type]) => [
      `    #[serde(rename = ${JSON.stringify(field)})]`,
      `    pub ${toSnakeCase(field)}: ${type},`,
    ]),
    '}',
  ].join('\n')

const renderString = (name: string, value: string) =>
  `pub const ${name}: &str = ${JSON.stringify(value)};`

const renderStrings = (name: string, values: readonly string[]) =>
  `pub const ${name}: &[&str] = &${JSON.stringify(values)};`

export const renderContract = () => {
  const { defaultJobOptions } = createEddnQueueOptions({})

  return `${[
    [
      '// Generated from packages/eddn-contracts and packages/queue-contracts. Do not edit.',
      '// Update it with `pnpm --filter @elitehub/eddn-listener-rs contract:generate`.',
      'use serde::Deserialize;',
    ].join('\n'),
    [
      renderString('EDDN_URL', EDDN_URL),
      renderString('JOURNAL_SCHEMA', EDDN_JOURNAL_EVENT_SCHEMA),
      renderString('MAJOR_GAME_VERSION', EDDN_MAJOR_GAME_VERSION),
      renderStrings('SOFTWARE_PREFIXES', SUPPORTED_EDDN_SOFTWARE_PREFIXES),
      renderStrings('SUPPORTED_EVENTS', SUPPORTED_EDDN_EVENTS),
      `pub const IGNORE_OLDER_THAN_MS: i64 = ${EDDN_IGNORE_OLDER_THAN_MS};`,
      `pub const IGNORE_NEWER_THAN_MS: i64 = ${EDDN_IGNORE_NEWER_THAN_MS};`,
    ].join('\n'),
    [
      renderString('QUEUE_NAME', QueueNames.eddn),
      renderString('JOB_NAME_PREFIX', EDDN_JOURNAL_PROCESS_JOB_NAME),
      renderString('DEFAULT_JOB_OPTIONS_JSON', JSON.stringify(defaultJobOptions)),
    ].join('\n'),
    renderString('SCHEMA_REF_FIELD', SCHEMA_REF_FIELD),
    renderStruct('Header', HEADER_FIELDS),
    renderStruct('Message', MESSAGE_FIELDS),
    [
      '#[derive(Debug, Deserialize)]',
      'pub struct JournalMessage {',
      '    pub header: Header,',
      '    pub message: Message,',
      '}',
    ].join('\n'),
  ].join('\n\n')}\n`
}
