/**
 * OAuth 2.0 Authorization Endpoint
 * Handles the authorization flow with Google OAuth as the identity provider
 */

import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { getClient } from './registration.js';

const router = Router();

// In-memory stores for authorization state
const authorizationRequests = new Map();  // state -> authorization request
const authorizationCodes = new Map();      // code -> authorization data

// Cleanup expired entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of authorizationRequests) {
    if (now - value.createdAt > 10 * 60 * 1000) { // 10 minute expiry
      authorizationRequests.delete(key);
    }
  }
  for (const [key, value] of authorizationCodes) {
    if (now - value.createdAt > 5 * 60 * 1000) { // 5 minute expiry
      authorizationCodes.delete(key);
    }
  }
}, 5 * 60 * 1000);

/**
 * Get authorization code data and remove it (one-time use)
 */
export function consumeAuthorizationCode(code) {
  const data = authorizationCodes.get(code);
  if (data) {
    authorizationCodes.delete(code);
  }
  return data;
}

/**
 * Get server URL from environment or request
 */
function getServerUrl(req) {
  return process.env.MCP_SERVER_URL || `https://${req.get('host')}`;
}

/**
 * GET /authorize - Authorization Endpoint
 *
 * Required parameters:
 * - response_type: must be "code"
 * - client_id: registered client ID
 * - redirect_uri: must match registered URI
 * - code_challenge: PKCE challenge (base64url encoded)
 * - code_challenge_method: must be "S256"
 *
 * Optional parameters:
 * - state: opaque value for CSRF protection
 * - scope: requested scopes
 */
router.get('/authorize', (req, res) => {
  const {
    response_type,
    client_id,
    redirect_uri,
    code_challenge,
    code_challenge_method,
    state,
    scope = 'mcp:read mcp:write'
  } = req.query;

  // Validate response_type
  if (response_type !== 'code') {
    return res.status(400).json({
      error: 'unsupported_response_type',
      error_description: 'Only response_type=code is supported'
    });
  }

  // Validate client
  const client = getClient(client_id);
  if (!client) {
    return res.status(400).json({
      error: 'invalid_client',
      error_description: 'Unknown client_id'
    });
  }

  // Validate redirect_uri
  if (!redirect_uri || !client.redirect_uris.includes(redirect_uri)) {
    return res.status(400).json({
      error: 'invalid_redirect_uri',
      error_description: 'redirect_uri does not match registered URIs'
    });
  }

  // Validate PKCE (required for public clients)
  if (!code_challenge) {
    return redirectWithError(res, redirect_uri, state,
      'invalid_request', 'code_challenge is required');
  }
  if (code_challenge_method !== 'S256') {
    return redirectWithError(res, redirect_uri, state,
      'invalid_request', 'code_challenge_method must be S256');
  }

  // Generate state for Google OAuth
  const googleState = uuidv4();

  // Store authorization request
  authorizationRequests.set(googleState, {
    clientId: client_id,
    redirectUri: redirect_uri,
    codeChallenge: code_challenge,
    codeChallengeMethod: code_challenge_method,
    scope,
    state, // Original state from client
    createdAt: Date.now()
  });

  // Build Google OAuth URL
  const serverUrl = getServerUrl(req);
  const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  googleAuthUrl.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID);
  googleAuthUrl.searchParams.set('redirect_uri', `${serverUrl}/callback`);
  googleAuthUrl.searchParams.set('response_type', 'code');
  googleAuthUrl.searchParams.set('scope', 'openid email profile');
  googleAuthUrl.searchParams.set('state', googleState);
  googleAuthUrl.searchParams.set('access_type', 'offline');
  googleAuthUrl.searchParams.set('prompt', 'consent');

  // Restrict to allowed domain if configured
  const allowedDomain = process.env.ALLOWED_DOMAIN;
  if (allowedDomain) {
    googleAuthUrl.searchParams.set('hd', allowedDomain);
  }

  console.log(`[Authorize] Redirecting to Google OAuth for client ${client_id}`);
  res.redirect(googleAuthUrl.toString());
});

/**
 * GET /callback - Google OAuth Callback
 * Handles the response from Google and issues our authorization code
 */
router.get('/callback', async (req, res) => {
  const { code, state, error, error_description } = req.query;

  // Check for errors from Google
  if (error) {
    console.error(`[Callback] Google OAuth error: ${error} - ${error_description}`);
    const authRequest = authorizationRequests.get(state);
    if (authRequest) {
      authorizationRequests.delete(state);
      return redirectWithError(res, authRequest.redirectUri, authRequest.state,
        'access_denied', error_description || 'Google authentication failed');
    }
    return res.status(400).json({ error, error_description });
  }

  // Retrieve stored authorization request
  const authRequest = authorizationRequests.get(state);
  if (!authRequest) {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: 'Invalid or expired state parameter'
    });
  }
  authorizationRequests.delete(state);

  try {
    // Exchange Google code for tokens
    const serverUrl = getServerUrl(req);
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        code,
        grant_type: 'authorization_code',
        redirect_uri: `${serverUrl}/callback`
      })
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json();
      console.error('[Callback] Google token exchange failed:', errorData);
      return redirectWithError(res, authRequest.redirectUri, authRequest.state,
        'access_denied', 'Failed to authenticate with Google');
    }

    const tokens = await tokenResponse.json();

    // Get user info
    const userResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` }
    });

    if (!userResponse.ok) {
      return redirectWithError(res, authRequest.redirectUri, authRequest.state,
        'access_denied', 'Failed to get user information');
    }

    const userInfo = await userResponse.json();

    // Validate domain restriction
    const allowedDomain = process.env.ALLOWED_DOMAIN;
    if (allowedDomain && userInfo.hd !== allowedDomain) {
      console.warn(`[Callback] Domain mismatch: ${userInfo.email} not in ${allowedDomain}`);
      return redirectWithError(res, authRequest.redirectUri, authRequest.state,
        'access_denied', `Access restricted to @${allowedDomain} accounts`);
    }

    // Generate authorization code
    const authCode = crypto.randomBytes(32).toString('base64url');

    // Store authorization data
    authorizationCodes.set(authCode, {
      clientId: authRequest.clientId,
      redirectUri: authRequest.redirectUri,
      codeChallenge: authRequest.codeChallenge,
      codeChallengeMethod: authRequest.codeChallengeMethod,
      scope: authRequest.scope,
      user: {
        id: userInfo.id,
        email: userInfo.email,
        name: userInfo.name,
        picture: userInfo.picture
      },
      createdAt: Date.now()
    });

    console.log(`[Callback] Authorization code issued for ${userInfo.email}`);

    // Redirect back to client with authorization code
    const redirectUrl = new URL(authRequest.redirectUri);
    redirectUrl.searchParams.set('code', authCode);
    if (authRequest.state) {
      redirectUrl.searchParams.set('state', authRequest.state);
    }

    res.redirect(redirectUrl.toString());
  } catch (error) {
    console.error('[Callback] Error during OAuth callback:', error);
    return redirectWithError(res, authRequest.redirectUri, authRequest.state,
      'server_error', 'Internal server error during authentication');
  }
});

/**
 * Helper to redirect with error parameters
 */
function redirectWithError(res, redirectUri, state, error, errorDescription) {
  const url = new URL(redirectUri);
  url.searchParams.set('error', error);
  url.searchParams.set('error_description', errorDescription);
  if (state) {
    url.searchParams.set('state', state);
  }
  res.redirect(url.toString());
}

export default router;
