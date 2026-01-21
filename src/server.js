#!/usr/bin/env node
/**
 * Paperless-NGX MCP Server - HTTP/OAuth Entry Point
 *
 * Usage:
 *   node src/server.js
 *
 * Requires environment variables (or .env file):
 *   PAPERLESS_URL=https://paperless.example.com
 *   PAPERLESS_TOKEN=your-api-token
 *   GOOGLE_CLIENT_ID=your-google-client-id
 *   GOOGLE_CLIENT_SECRET=your-google-client-secret
 *   ALLOWED_DOMAIN=example.com (optional)
 *   MCP_SERVER_URL=https://mcp.example.com
 *   JWT_SECRET=your-jwt-secret
 *   PORT=8081 (optional, default 8081)
 */

import 'dotenv/config';
import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { fileURLToPath } from 'url';

// Install logger early to capture all console output
import * as logger from './lib/logger.js';
logger.install();

// Auth modules
import discoveryRouter from './auth/discovery.js';
import registrationRouter from './auth/registration.js';
import authorizeRouter from './auth/authorize.js';
import tokenRouter, { verifyAccessToken } from './auth/token.js';

// Web UI routes
import webRouter, { setToolRegistry, setApiClient } from './web/routes.js';

// API and tools
import { PaperlessAPI } from './api/PaperlessAPI.js';
import { registerDocumentTools } from './tools/documents.js';
import { registerTagTools } from './tools/tags.js';
import { registerCorrespondentTools } from './tools/correspondents.js';
import { registerDocumentTypeTools } from './tools/documentTypes.js';
import { registerStoragePathTools } from './tools/storagePaths.js';
import { registerCustomFieldTools } from './tools/customFields.js';
import { registerSavedViewTools } from './tools/savedViews.js';
import { registerShareLinkTools } from './tools/shareLinks.js';
import { registerSystemTools } from './tools/system.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration
const PORT = process.env.PORT || 8081;
const paperlessUrl = process.env.PAPERLESS_URL;
const paperlessToken = process.env.PAPERLESS_TOKEN;

// Validate required environment variables
const requiredEnvVars = ['PAPERLESS_URL', 'PAPERLESS_TOKEN'];
const missingVars = requiredEnvVars.filter(v => !process.env[v]);

if (missingVars.length > 0 && process.env.NODE_ENV !== 'setup') {
  console.warn(`Warning: Missing environment variables: ${missingVars.join(', ')}`);
  console.warn('The server will start but Paperless API calls will fail.');
  console.warn('Visit /setup to configure the server.');
}

// Create API client (may be null if not configured)
let api = null;
if (paperlessUrl && paperlessToken) {
  api = new PaperlessAPI(paperlessUrl, paperlessToken);
}

// Build tool registry for MCP
const toolRegistry = new Map();

// Helper to create a mock MCP object for tool registration
function createToolCollector() {
  const tools = [];
  return {
    tool: (name, description, schema, handler) => {
      tools.push({ name, description, schema, handler });
      toolRegistry.set(name, { name, description, schema, handler });
    },
    getTools: () => tools
  };
}

// Register all tools
const collector = createToolCollector();
if (api) {
  registerDocumentTools(collector, api);
  registerTagTools(collector, api);
  registerCorrespondentTools(collector, api);
  registerDocumentTypeTools(collector, api);
  registerStoragePathTools(collector, api);
  registerCustomFieldTools(collector, api);
  registerSavedViewTools(collector, api);
  registerShareLinkTools(collector, api);
  registerSystemTools(collector, api);
}

// Set tool registry and API client for web routes
setToolRegistry(toolRegistry);
setApiClient(api);

// Create Express app
const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use('/public', express.static(path.join(__dirname, '../public')));

// OAuth discovery endpoints (no auth required)
app.use(discoveryRouter);

// OAuth registration endpoint
app.use(registrationRouter);

// OAuth authorization endpoint
app.use(authorizeRouter);

// OAuth token endpoint
app.use(tokenRouter);

// Web UI routes (no auth required)
app.use(webRouter);

// SSE connections for MCP
const sseConnections = new Map();

/**
 * Get server URL from environment or request
 */
function getServerUrl(req) {
  return process.env.MCP_SERVER_URL || `https://${req.get('host')}`;
}

/**
 * POST /mcp - MCP Message Endpoint (Streamable HTTP)
 */
app.post('/mcp', verifyAccessToken, async (req, res) => {
  const message = req.body;

  if (!message || !message.jsonrpc || message.jsonrpc !== '2.0') {
    return res.status(400).json({
      jsonrpc: '2.0',
      error: {
        code: -32600,
        message: 'Invalid Request: Not a valid JSON-RPC 2.0 message'
      },
      id: message?.id || null
    });
  }

  try {
    const result = await handleMCPMessage(req, message);

    // If the result is a notification (no id), just acknowledge
    if (message.id === undefined) {
      return res.status(202).send();
    }

    res.json({
      jsonrpc: '2.0',
      result,
      id: message.id
    });
  } catch (error) {
    console.error('[MCP] Error handling message:', error);

    res.json({
      jsonrpc: '2.0',
      error: {
        code: error.code || -32603,
        message: error.message || 'Internal error'
      },
      id: message.id || null
    });
  }
});

/**
 * GET /mcp - MCP SSE Endpoint
 */
app.get('/mcp', verifyAccessToken, (req, res) => {
  const connectionId = uuidv4();

  console.log(`[MCP] SSE connection established: ${connectionId}`);

  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });

  res.flushHeaders();

  sseConnections.set(connectionId, {
    res,
    user: req.user,
    createdAt: Date.now()
  });

  res.write(`event: connected\ndata: ${JSON.stringify({ connectionId })}\n\n`);

  const pingInterval = setInterval(() => {
    res.write(`:ping\n\n`);
  }, 30000);

  req.on('close', () => {
    console.log(`[MCP] SSE connection closed: ${connectionId}`);
    clearInterval(pingInterval);
    sseConnections.delete(connectionId);
  });
});

/**
 * Handle MCP JSON-RPC message
 */
async function handleMCPMessage(req, message) {
  const { method, params } = message;
  const serverUrl = getServerUrl(req);

  switch (method) {
    case 'initialize':
      return handleInitialize(serverUrl, params);

    case 'notifications/initialized':
      return undefined;

    case 'tools/list':
      return handleToolsList();

    case 'tools/call':
      return handleToolsCall(params);

    case 'resources/list':
      return { resources: [] };

    case 'resources/read':
      throw { code: -32602, message: 'No resources available' };

    case 'prompts/list':
      return { prompts: [] };

    case 'prompts/get':
      throw { code: -32602, message: 'Prompt not found' };

    case 'ping':
      return {};

    default:
      throw { code: -32601, message: `Method not found: ${method}` };
  }
}

/**
 * Handle initialize request
 */
function handleInitialize(serverUrl, params) {
  console.log('[MCP] Initialize request:', params?.clientInfo);

  return {
    protocolVersion: '2024-11-05',
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
      prompts: { listChanged: false }
    },
    serverInfo: {
      name: 'paperless-ngx-mcp',
      version: '1.0.0'
    },
    instructions: `Paperless-NGX MCP Server providing ${toolRegistry.size} tools for document management. ` +
      'Use search_documents to find documents, list_documents to browse, and get_document for details. ' +
      'Documents can be organized with tags, correspondents, and document types.'
  };
}

/**
 * Handle tools/list request
 */
function handleToolsList() {
  const tools = Array.from(toolRegistry.values()).map(tool => ({
    name: tool.name,
    description: tool.description,
    inputSchema: {
      type: 'object',
      properties: tool.schema ? zodToJsonSchema(tool.schema) : {},
      required: tool.schema ? getRequiredFields(tool.schema) : []
    }
  }));

  return { tools };
}

/**
 * Convert Zod schema to JSON Schema (simplified)
 */
function zodToJsonSchema(zodSchema) {
  const properties = {};

  if (zodSchema && typeof zodSchema === 'object') {
    for (const [key, value] of Object.entries(zodSchema)) {
      const prop = {};

      // Get the inner type if wrapped in ZodOptional
      let innerType = value;
      let isOptional = false;

      if (value?._def?.typeName === 'ZodOptional') {
        isOptional = true;
        innerType = value._def.innerType;
      }

      // Determine JSON Schema type
      const typeName = innerType?._def?.typeName;

      if (typeName === 'ZodString') {
        prop.type = 'string';
      } else if (typeName === 'ZodNumber') {
        prop.type = 'number';
      } else if (typeName === 'ZodBoolean') {
        prop.type = 'boolean';
      } else if (typeName === 'ZodArray') {
        prop.type = 'array';
        if (innerType._def.type?._def?.typeName === 'ZodNumber') {
          prop.items = { type: 'number' };
        } else if (innerType._def.type?._def?.typeName === 'ZodString') {
          prop.items = { type: 'string' };
        } else {
          prop.items = { type: 'object' };
        }
      } else if (typeName === 'ZodEnum') {
        prop.type = 'string';
        prop.enum = innerType._def.values;
      } else if (typeName === 'ZodRecord') {
        prop.type = 'object';
      } else if (typeName === 'ZodNullable') {
        // Handle nullable types
        const nullableInner = innerType._def.innerType;
        const nullableTypeName = nullableInner?._def?.typeName;
        if (nullableTypeName === 'ZodNumber') {
          prop.type = ['number', 'null'];
        } else if (nullableTypeName === 'ZodString') {
          prop.type = ['string', 'null'];
        } else {
          prop.type = 'object';
        }
      } else {
        prop.type = 'string'; // Default fallback
      }

      // Get description
      if (innerType?._def?.description) {
        prop.description = innerType._def.description;
      } else if (value?._def?.description) {
        prop.description = value._def.description;
      }

      properties[key] = prop;
    }
  }

  return properties;
}

/**
 * Get required fields from Zod schema
 */
function getRequiredFields(zodSchema) {
  const required = [];

  if (zodSchema && typeof zodSchema === 'object') {
    for (const [key, value] of Object.entries(zodSchema)) {
      if (value?._def?.typeName !== 'ZodOptional') {
        required.push(key);
      }
    }
  }

  return required;
}

/**
 * Handle tools/call request
 */
async function handleToolsCall(params) {
  const { name, arguments: args } = params;

  if (!name) {
    throw { code: -32602, message: 'Invalid params: tool name is required' };
  }

  const tool = toolRegistry.get(name);
  if (!tool) {
    throw { code: -32602, message: `Unknown tool: ${name}` };
  }

  console.log(`[MCP] Calling tool: ${name}`, args);

  try {
    const result = await tool.handler(args || {});
    return result;
  } catch (error) {
    console.error(`[MCP] Tool ${name} error:`, error);
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({ error: error.message })
      }],
      isError: true
    };
  }
}

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Express error:', err);
  res.status(500).json({
    error: 'internal_error',
    error_description: err.message
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Paperless-NGX MCP Server listening on port ${PORT}`);
  console.log(`  Dashboard:    http://localhost:${PORT}/`);
  console.log(`  Setup:        http://localhost:${PORT}/setup`);
  console.log(`  Tools:        http://localhost:${PORT}/tools`);
  console.log(`  MCP Endpoint: http://localhost:${PORT}/mcp`);
  console.log('');
  if (api) {
    console.log(`  Paperless:    ${paperlessUrl}`);
    console.log(`  Tools:        ${toolRegistry.size} tools registered`);
  } else {
    console.log('  Warning: Paperless not configured. Visit /setup to configure.');
  }
});

export default app;
