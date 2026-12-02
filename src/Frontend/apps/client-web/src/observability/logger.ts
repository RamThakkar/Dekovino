import { combineSinks, consoleSink, createBeaconSink, createLogger } from '@dekovino/api-client';

/**
 * App logger. In development: console only. In production: console + a beacon
 * sink that POSTs entries to the backend log-ingest endpoint, which relays them
 * to CloudWatch — so client-side errors are centrally observable.
 */
const isDev = import.meta.env.DEV;
const ingestUrl = import.meta.env.VITE_LOG_INGEST_URL;

const sink =
  !isDev && ingestUrl ? combineSinks(consoleSink, createBeaconSink(ingestUrl)) : consoleSink;

export const logger = createLogger({
  minLevel: isDev ? 'debug' : 'info',
  sink,
});
