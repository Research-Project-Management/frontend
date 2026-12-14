'use client';

import { AuthStatusScreen } from '../components/auth-primitives';
import { useOAuthCallback } from '../hooks/use-oauth-callback';

/**
 * OAuthCallbackPage
 *
 * Handles redirect after Google / GitHub OAuth.
 * Delegates token parsing, caching, and routing to `useOAuthCallback`.
 */
const OAuthCallbackPage = () => {
  useOAuthCallback();

  return <AuthStatusScreen label="Completing sign in..." showVisibleText />;
};

export default OAuthCallbackPage;
