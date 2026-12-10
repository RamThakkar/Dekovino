import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorPage } from '../errors/ErrorPage';
import { logger } from './logger';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Catches render-time crashes anywhere in the tree, so the app shows a recovery screen
 * instead of a blank page, and logs the crash (with React's component stack) so it reaches
 * the server log.
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    logger.error('The page crashed while rendering', error, {
      source: 'react-error-boundary',
      componentStack: info.componentStack ?? undefined,
    });
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div role="alert">
            <ErrorPage code={500} secondary={{ label: 'Back to Homepage', href: '/' }} />
          </div>
        )
      );
    }
    return this.props.children;
  }
}
