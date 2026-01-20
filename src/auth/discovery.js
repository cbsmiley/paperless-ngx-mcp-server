/**
 * OAuth 2.0 Discovery Endpoints
 * - RFC 9728: OAuth 2.0 Protected Resource Metadata
 * - RFC 8414: OAuth 2.0 Authorization Server Metadata
 */

import { Router } from 'express';

const router = Router();

/**
 * Get the server's base URL from environment or request
 */
function getServerUrl(req) {
  return process.env.MCP_SERVER_URL || `https://${req.get('host')}`;
}

/**
 * RFC 9728: Protected Resource Metadata
 * Tells clients where to find the authorization server for this resource
 */
router.get('/.well-known/oauth-protected-resource', (req, res) => {
  const serverUrl = getServerUrl(req);

  res.json({
    resource: serverUrl,
    authorization_servers: [serverUrl],
    scopes_supported: ['mcp:read', 'mcp:write'],
    bearer_methods_supported: ['header'],
    resource_documentation: `${serverUrl}/docs`
  });
});

/**
 * RFC 8414: Authorization Server Metadata
 * Provides complete OAuth 2.0 configuration for clients
 */
router.get('/.well-known/oauth-authorization-server', (req, res) => {
  const serverUrl = getServerUrl(req);

  res.json({
    issuer: serverUrl,
    authorization_endpoint: `${serverUrl}/authorize`,
    token_endpoint: `${serverUrl}/token`,
    registration_endpoint: `${serverUrl}/register`,
    revocation_endpoint: `${serverUrl}/revoke`,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['mcp:read', 'mcp:write'],
    service_documentation: `${serverUrl}/docs`,
    ui_locales_supported: ['en']
  });
});

export default router;
