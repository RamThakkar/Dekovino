import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { describeError } from '../errors/describeError';

export interface QueryStateProps<T> {
  query: UseQueryResult<T>;
  /** What is loading, for the status text: "Loading the overview…". */
  label: string;
  children: (data: T) => ReactNode;
}

/**
 * The one way a screen shows server data: a loading state, a plain-words error with a
 * reference and "Try again", or the content.
 */
export function QueryState<T>({ query, label, children }: QueryStateProps<T>): ReactNode {
  if (query.isPending) {
    return (
      <div className="dk-state" role="status">
        Loading {label}…
      </div>
    );
  }
  if (query.isError) {
    const { message, reference } = describeError(query.error);
    return (
      <div className="dk-state" data-tone="error" role="alert">
        <p>{message}</p>
        {reference && <small>Reference: {reference}</small>}
        <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching}>
          {query.isFetching ? 'Trying again…' : 'Try again'}
        </button>
      </div>
    );
  }
  return children(query.data);
}
