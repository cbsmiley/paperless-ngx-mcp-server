/**
 * RFC 7591: OAuth 2.0 Dynamic Client Registration
 * Allows clients to register dynamically without pre-registration
 */

import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// In-memory client store (consider Redis/database for production)
const clients = new Map();

/**
 * Get client by ID
 */
export function getClient(clientId) {
  return clients.get(clientId);
}

/**
 * POST /register - Dynamic Client Registration Endpoint
 *
 * Request body:
 * {
 *   "client_name": "My Application",
 *   "redirect_uris": ["https://example.com/callback"],
 *   "grant_types": ["authorization_code"],
 *   "response_types": ["code"],
 *   "scope": "mcp:read mcp:write"
 * }
 */
router.post('/register', (req, res) => {
  const {
    client_name,
    redirect_uris,
    grant_types = ['authorization_code'],
    response_types = ['code'],
    scope = 'mcp:read mcp:write',
    token_endpoint_auth_method = 'none',
    logo_uri,
    client_uri,
    policy_uri,
    tos_uri
  } = req.body;

  // Validate required fields
  if (!redirect_uris || !Array.isArray(redirect_uris) || redirect_uris.length === 0) {
    return res.status(400).json({
      error: 'invalid_client_metadata',
      error_description: 'redirect_uris is required and must be a non-empty array'
    });
  }

  // Validate redirect URIs
  for (const uri of redirect_uris) {
    try {
      const parsed = new URL(uri);
      // Allow localhost for development, require HTTPS otherwise
      if (parsed.hostname !== 'localhost' &&
          parsed.hostname !== '127.0.0.1' &&
          parsed.protocol !== 'https:') {
        return res.status(400).json({
          error: 'invalid_redirect_uri',
          error_description: 'redirect_uris must use HTTPS (except localhost)'
        });
      }
    } catch (e) {
      return res.status(400).json({
        error: 'invalid_redirect_uri',
        error_description: `Invalid redirect URI: ${uri}`
      });
    }
  }

  // Validate grant types
  const allowedGrantTypes = ['authorization_code', 'refresh_token'];
  for (const grantType of grant_types) {
    if (!allowedGrantTypes.includes(grantType)) {
      return res.status(400).json({
        error: 'invalid_client_metadata',
        error_description: `Unsupported grant_type: ${grantType}`
      });
    }
  }

  // Generate client credentials
  const clientId = uuidv4();
  const clientIdIssuedAt = Math.floor(Date.now() / 1000);

  // Store client
  const client = {
    client_id: clientId,
    client_id_issued_at: clientIdIssuedAt,
    client_name: client_name || 'Unknown Client',
    redirect_uris,
    grant_types,
    response_types,
    scope,
    token_endpoint_auth_method,
    logo_uri,
    client_uri,
    policy_uri,
    tos_uri
  };

  clients.set(clientId, client);

  console.log(`[Registration] New client registered: ${clientId} (${client.client_name})`);

  // Return client information (RFC 7591 response)
  res.status(201).json({
    client_id: clientId,
    client_id_issued_at: clientIdIssuedAt,
    client_name: client.client_name,
    redirect_uris: client.redirect_uris,
    grant_types: client.grant_types,
    response_types: client.response_types,
    scope: client.scope,
    token_endpoint_auth_method: client.token_endpoint_auth_method
  });
});

/**
 * GET /register/:client_id - Read Client Configuration (optional RFC 7592)
 */
router.get('/register/:client_id', (req, res) => {
  const client = clients.get(req.params.client_id);

  if (!client) {
    return res.status(404).json({
      error: 'invalid_client',
      error_description: 'Client not found'
    });
  }

  res.json({
    client_id: client.client_id,
    client_id_issued_at: client.client_id_issued_at,
    client_name: client.client_name,
    redirect_uris: client.redirect_uris,
    grant_types: client.grant_types,
    response_types: client.response_types,
    scope: client.scope,
    token_endpoint_auth_method: client.token_endpoint_auth_method
  });
});

export default router;
