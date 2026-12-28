import type { StationService } from '@elitehub/db/schema'
import { StationServiceSchema } from '../validationSchemas.js'

type StationContext = {
  marketId: number | null
  name: string
  systemId: string
}

type SentryCaptureMessage = (
  message: string,
  options?: {
    level?: 'info' | 'warning' | 'error'
    tags?: Record<string, string>
    contexts?: Record<string, Record<string, unknown>>
  }
) => unknown

type SentryLike = {
  captureMessage: SentryCaptureMessage
}

type NormalizeStationServicesInput = {
  rawServices: string[] | undefined
  unsupportedServicesReporter: UnsupportedServicesReporter
  stationContext: StationContext
}

type DeriveServicesV2FromLegacyServicesInput = {
  legacyServices: unknown[] | undefined
  unsupportedServicesReporter: UnsupportedServicesReporter
  stationContext: StationContext
}

type BuildStationWritePayloadInput = {
  incomingLegacyServices: string[] | undefined
  incomingServicesV2: StationService[] | undefined
  persistedServices: unknown[] | undefined
  persistedServicesV2: StationService[] | undefined
  unsupportedServicesReporter: UnsupportedServicesReporter
  stationContext: StationContext
}

type PrepareStationWritePayloadInput = {
  incomingServices: string[] | undefined
  persistedServices: unknown[] | undefined
  persistedServicesV2: StationService[] | undefined
  unsupportedServicesReporter: UnsupportedServicesReporter
  stationContext: StationContext
}

const normalizeServiceValues = (services: readonly unknown[]) =>
  services.flatMap((service) =>
    typeof service === 'string' ? [service.trim().toLowerCase()].filter(Boolean) : []
  )

const partitionStationServices = (services: readonly string[]) => {
  const supportedServices: StationService[] = []
  const unsupportedServices: string[] = []

  for (const service of services) {
    const parsedService = StationServiceSchema.safeParse(service)

    if (parsedService.success) {
      supportedServices.push(parsedService.data)
      continue
    }

    unsupportedServices.push(service)
  }

  return {
    supportedServices,
    unsupportedServices,
  }
}

const MAX_TRACKED_SERVICE_NAMES = 1000

// EDDN accepts uploads from anyone, so reporting every message would let one uploader fill the
// Sentry quota.
export class UnsupportedServicesReporter {
  private readonly sentry: SentryLike
  private readonly reportedServices = new Set<string>()

  constructor(sentry: SentryLike) {
    this.sentry = sentry
  }

  report({
    services,
    stationContext,
    source,
  }: {
    services: string[]
    stationContext: StationContext
    source: 'eddn' | 'legacy-services'
  }) {
    const newServices = services.filter((service) => !this.reportedServices.has(service))
    if (newServices.length === 0) {
      return
    }

    if (this.reportedServices.size + newServices.length > MAX_TRACKED_SERVICE_NAMES) {
      this.reportedServices.clear()
    }
    for (const service of newServices) {
      this.reportedServices.add(service)
    }

    this.sentry.captureMessage('Unsupported station services received', {
      level: 'warning',
      tags: {
        component: 'station-services',
        source,
      },
      contexts: {
        station: {
          marketId: stationContext.marketId,
          name: stationContext.name,
          systemId: stationContext.systemId,
        },
        stationServices: {
          unsupportedServices: newServices,
        },
      },
    })
  }
}

export const normalizeStationServices = ({
  rawServices,
  unsupportedServicesReporter,
  stationContext,
}: NormalizeStationServicesInput) => {
  if (rawServices === undefined) {
    return {
      legacyServices: undefined,
      servicesV2: undefined,
    }
  }

  const legacyServices = normalizeServiceValues(rawServices)
  const { supportedServices, unsupportedServices } = partitionStationServices(legacyServices)

  unsupportedServicesReporter.report({
    services: unsupportedServices,
    stationContext,
    source: 'eddn',
  })

  return {
    legacyServices,
    servicesV2: supportedServices,
  }
}

export const deriveServicesV2FromLegacyServices = ({
  legacyServices,
  unsupportedServicesReporter,
  stationContext,
}: DeriveServicesV2FromLegacyServicesInput) => {
  const normalizedLegacyServices = normalizeServiceValues(legacyServices ?? [])
  const { supportedServices, unsupportedServices } =
    partitionStationServices(normalizedLegacyServices)

  unsupportedServicesReporter.report({
    services: unsupportedServices,
    stationContext,
    source: 'legacy-services',
  })

  return supportedServices
}

export const buildStationWritePayload = ({
  incomingLegacyServices,
  incomingServicesV2,
  persistedServices,
  persistedServicesV2,
  unsupportedServicesReporter,
  stationContext,
}: BuildStationWritePayloadInput) => {
  if (incomingLegacyServices !== undefined) {
    return {
      services: incomingLegacyServices,
      servicesV2: incomingServicesV2 ?? [],
    }
  }

  const shouldBackfillServicesV2 =
    (persistedServicesV2?.length ?? 0) === 0 && (persistedServices?.length ?? 0) > 0

  if (!shouldBackfillServicesV2) {
    return {
      services: undefined,
      servicesV2: undefined,
    }
  }

  return {
    services: undefined,
    servicesV2: deriveServicesV2FromLegacyServices({
      legacyServices: persistedServices,
      unsupportedServicesReporter,
      stationContext,
    }),
  }
}

export const prepareStationWritePayload = ({
  incomingServices,
  persistedServices,
  persistedServicesV2,
  unsupportedServicesReporter,
  stationContext,
}: PrepareStationWritePayloadInput) => {
  // Transitional shim: keep `servicesV2` in sync on every write until the legacy JSON column is removed.
  const normalizedServices = normalizeStationServices({
    rawServices: incomingServices,
    unsupportedServicesReporter,
    stationContext,
  })

  return buildStationWritePayload({
    incomingLegacyServices: normalizedServices.legacyServices,
    incomingServicesV2: normalizedServices.servicesV2,
    persistedServices,
    persistedServicesV2,
    unsupportedServicesReporter,
    stationContext,
  })
}
