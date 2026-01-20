/**
 * OAuth 2.0 Token Endpoint
 * Handles token issuance with PKCE validation
 */

import { Router } from 'express';
import crypto from 'crypto';
import * as jose from 'jose';
import { getClient } from './registration.js';
import { consumeAuthorizationCode } from './authorize.js';

const router = Router();

// In-memory refresh token store
const refreshTokens = new Map();

// Cleanup expired refresh tokens every hour
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of refreshTokens) {
    if (now > value.expiresAt) {
      refreshTokens.delete(key);
    }
  }
}, 60 * 60 * 1000);

/**
 * Get server URL from environment or request
 */
function getServerUrl(req) {
  return process.env.MCP_SERVER_URL || `https://${req.get('host')}`;
}

/**
 * Generate JWT access token
 */
async function generateAccessToken(serverUrl, user, scope, clientId) {
  const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'default-secret-change-me');
  const expiresIn = 3600; // 1 hour

  const token = await new jose.SignJWT({
    sub: user.id,
    email: user.email,
    name: user.name,
    scope,
    client_id: clientId
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setIssuer(serverUrl)
    .setAudience(serverUrl)
    .setExpirationTime(`${expiresIn}s`)
    .sign(secret);

  return { token, expiresIn };
}

/**
 * Verify PKCE code_verifier against stored code_challenge
 */
function verifyPKCE(codeVerifier, codeChallenge, method) {
  if (method !== 'S256') {
    return false;
  }

  // S256: BASE64URL(SHA256(code_verifier)) == code_challenge
  const hash = crypto.createHash('sha256').update(codeVerifier).digest();
  const computed = hash.toString('base64url');

  return computed === codeChallenge;
}

/**
 * POST /token - Token Endpoint
 *
 * For authorization_code grant:
 * - grant_type: "authorization_code"
 * - code: authorization code from /authorize
 * - redirect_uri: must match original request
 * - code_verifier: PKCE verifier
 * - client_id: registered client ID
 *
 * For refresh_token grant:
 * - grant_type: "refresh_token"
 * - refresh_token: refresh token
 * - client_id: registered client ID
 */
router.post('/token', async (req, res) => {
  // Support both JSON and form-encoded bodies
  const params = req.body;
  const { grant_type, code, redirect_uri, code_verifier, client_id, refresh_token } = params;

  const serverUrl = getServerUrl(req);

  if (grant_type === 'authorization_code') {
    return handleAuthorizationCodeGrant(req, res, serverUrl, {
      code, redirect_uri, code_verifier, client_id
    });
  } else if (grant_type === 'refresh_token') {
    return handleRefreshTokenGrant(req, res, serverUrl, {
      refresh_token, client_id
    });
  } else {
    return res.status(400).json({
      error: 'unsupported_grant_type',
      error_description: 'Supported grant types: authorization_code, refresh_token'
    });
  }
});

/**
 * Handle authorization_code grant type
 */
async function handleAuthorizationCodeGrant(req, res, serverUrl, params) {
  const { code, redirect_uri, code_verifier, client_id } = params;

  // Validate required parameters
  if (!code) {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: 'code is required'
    });
  }
  if (!code_verifier) {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: 'code_verifier is required'
    });
  }
  if (!client_id) {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: 'client_id is required'
    });
  }

  // Validate client
  const client = getClient(client_id);
  if (!client) {
    return res.status(401).json({
      error: 'invalid_client',
      error_description: 'Unknown client_id'
    });
  }

  // Consume authorization code (one-time use)
  const authData = consumeAuthorizationCode(code);
  if (!authData) {
    return res.status(400).json({
      error: 'invalid_grant',
      error_description: 'Invalid or expired authorization code'
    });
  }

  // Validate code was issued to this client
  if (authData.clientId !== client_id) {
    return res.status(400).json({
      error: 'invalid_grant',
      error_description: 'Authorization code was not issued to this client'
    });
  }

  // Validate redirect_uri matches
  if (redirect_uri && redirect_uri !== authData.redirectUri) {
    return res.status(400).json({
      error: 'invalid_grant',
      error_description: 'redirect_uri does not match original request'
    });
  }

  // Verify PKCE
  if (!verifyPKCE(code_verifier, authData.codeChallenge, authData.codeChallengeMethod)) {
    return res.status(400).json({
      error: 'invalid_grant',
      error_description: 'PKCE verification failed'
    });
  }

  // Generate access token
  const { token: accessToken, expiresIn } = await generateAccessToken(
    serverUrl, authData.user, authData.scope, client_id
  );

  // Generate refresh token
  const refreshToken = crypto.randomBytes(32).toString('base64url');
  refreshTokens.set(refreshToken, {
    clientId: client_id,
    user: authData.user,
    scope: authData.scope,
    expiresAt: Date.now() + (30 * 24 * 60 * 60 * 1000) // 30 days
  });

  console.log(`[Token] Access token issued for ${authData.user.email}`);

  res.json({
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
    refresh_token: refreshToken,
    scope: authData.scope
  });
}

/**
 * Handle refresh_token grant type
 */
async function handleRefreshTokenGrant(req, res, serverUrl, params) {
  const { refresh_token, client_id } = params;

  if (!refresh_token) {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: 'refresh_token is required'
    });
  }
  if (!client_id) {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: 'client_id is required'
    });
  }

  // Validate client
  const client = getClient(client_id);
  if (!client) {
    return res.status(401).json({
      error: 'invalid_client',
      error_description: 'Unknown client_id'
    });
  }

  // Validate refresh token
  const tokenData = refreshTokens.get(refresh_token);
  if (!tokenData) {
    return res.status(400).json({
      error: 'invalid_grant',
      error_description: 'Invalid or expired refresh token'
    });
  }

  // Validate token was issued to this client
  if (tokenData.clientId !== client_id) {
    return res.status(400).json({
      error: 'invalid_grant',
      error_description: 'Refresh token was not issued to this client'
    });
  }

  // Check expiration
  if (Date.now() > tokenData.expiresAt) {
    refreshTokens.delete(refresh_token);
    return res.status(400).json({
      error: 'invalid_grant',
      error_description: 'Refresh token has expired'
    });
  }

  // Generate new access token
  const { token: accessToken, expiresIn } = await generateAccessToken(
    serverUrl, tokenData.user, tokenData.scope, client_id
  );

  // Optionally rotate refresh token
  const newRefreshToken = crypto.randomBytes(32).toString('base64url');
  refreshTokens.delete(refresh_token);
  refreshTokens.set(newRefreshToken, {
    clientId: client_id,
    user: tokenData.user,
    scope: tokenData.scope,
    expiresAt: Date.now() + (30 * 24 * 60 * 60 * 1000) // 30 days
  });

  console.log(`[Token] Access token refreshed for ${tokenData.user.email}`);

  res.json({
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
    refresh_token: newRefreshToken,
    scope: tokenData.scope
  });
}

/**
 * POST /revoke - Token Revocation Endpoint (RFC 7009)
 */
router.post('/revoke', (req, res) => {
  const { token, token_type_hint } = req.body;

  if (!token) {
    // RFC 7009 says to return 200 even if token is missing
    return res.status(200).send();
  }

  // Try to revoke as refresh token
  if (refreshTokens.has(token)) {
    refreshTokens.delete(token);
    console.log('[Revoke] Refresh token revoked');
  }

  // Note: Access tokens (JWTs) cannot be revoked without a blacklist
  // For simplicity, we just acknowledge the request

  res.status(200).send();
});

/**
 * Verify access token middleware
 */
export async function verifyAccessToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const serverUrl = getServerUrl(req);
    res.set('WWW-Authenticate', `Bearer resource="${serverUrl}"`);
    return res.status(401).json({
      error: 'invalid_token',
      error_description: 'Bearer token required'
    });
  }

  const token = authHeader.slice(7);

  try {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'default-secret-change-me');
    const serverUrl = getServerUrl(req);

    const { payload } = await jose.jwtVerify(token, secret, {
      issuer: serverUrl,
      audience: serverUrl
    });

    // Attach user info to request
    req.user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      scope: payload.scope,
      clientId: payload.client_id
    };

    next();
  } catch (error) {
    const serverUrl = getServerUrl(req);
    res.set('WWW-Authenticate', `Bearer resource="${serverUrl}", error="invalid_token"`);

    if (error.code === 'ERR_JWT_EXPIRED') {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Token has expired'
      });
    }

    return res.status(401).json({
      error: 'invalid_token',
      error_description: 'Invalid token'
    });
  }
}

export default router;
