import type { ReactNode } from 'react';
import { ErrorBoundary as ReactErrorBoundary } from 'react-error-boundary';

import { toAppError } from './AppError';
import { reportError } from './reportError';

interface Props {
  /** Rendered instead of the children after an error; `reset` re-mounts them. */
  fallback: (props: { error: Error; reset: () => void }) => ReactNode;
  children: ReactNode;
}

/** Keep the app's recovery and reporting contract around the library boundary. */
export function ErrorBoundary({ children, fallback }: Props) {
  return (
    <ReactErrorBoundary
      fallbackRender={({ error, resetErrorBoundary }) =>
        fallback({
          error: error instanceof Error ? error : toAppError(error),
          reset: resetErrorBoundary,
        })
      }
      onError={(error, info) => {
        reportError(error, { source: 'ErrorBoundary', componentStack: info.componentStack });
      }}
    >
      {children}
    </ReactErrorBoundary>
  );
}
