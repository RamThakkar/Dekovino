import { useEffect, type ReactNode } from 'react';
import type { CurrentUser } from '@dekovino/api-client';
import { useSession } from './SessionProvider';
import {
  ChangePasswordPage,
  NoAccessPage,
  SessionLoading,
  SessionProblem,
  SignInPage,
  type SessionScreenOptions,
} from './SessionScreens';

export interface SignInOptions extends SessionScreenOptions {
  /**
   * Whether this user may use the app, e.g. holds a SuperAdmin.* permission. A UX check
   * only: the API still authorizes every request.
   */
  canUse: (user: CurrentUser) => boolean;
}

/** Shows the app only to a signed-in user who may use it; otherwise the right session screen. */
export function RequireSignIn({ options, children }: { options: SignInOptions; children: ReactNode }): ReactNode {
  const { status, userQuery, signedInHere, denyAccess } = useSession();

  // Someone who just typed their sign-in here with an account that is not for this app stays on the
  // sign-in form with a message, instead of seeing a 403 page after a login that worked.
  const refused =
    status === 'signedIn' && signedInHere && userQuery.data !== undefined && !userQuery.data.passwordChangeRequired && !options.canUse(userQuery.data);
  useEffect(() => {
    if (refused) {
      void denyAccess(
        `This account can't open ${options.title}. Use the ${options.identifier === 'mobile' ? 'mobile number' : 'email'} your administrator set up for it.`,
      );
    }
  }, [refused, denyAccess, options.title, options.identifier]);
  if (refused) {
    return <SessionLoading options={options} />;
  }

  if (status === 'restoring') {
    return <SessionLoading options={options} />;
  }
  if (status === 'signedOut') {
    return options.SignInScreen ? <options.SignInScreen /> : <SignInPage options={options} />;
  }
  if (userQuery.isError) {
    return <SessionProblem options={options} error={userQuery.error} retry={() => void userQuery.refetch()} />;
  }
  const user = userQuery.data;
  if (user === undefined) {
    return <SessionLoading options={options} />;
  }
  if (user.passwordChangeRequired) {
    return <ChangePasswordPage options={options} />;
  }
  if (!options.canUse(user)) {
    return <NoAccessPage options={options} />;
  }
  return children;
}
