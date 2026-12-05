import koaBodyParser from 'koa-bodyparser'
import { MAX_REQUEST_BYTES } from '../postgraphile/limits.js'

const limit = `${MAX_REQUEST_BYTES}b`

/**
 * Parse request bodies with the same size limit as grafserv.
 * This parser reads the body before grafserv, so grafserv's own limit never applies.
 * Bodies over the limit get a 413.
 */
export const bodyParser = koaBodyParser({
  jsonLimit: limit,
  formLimit: limit,
  textLimit: limit,
})
