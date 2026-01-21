/**
 * Web UI Routes
 * Dashboard, Setup Wizard, Tool Reference, and Logs
 */

import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as logger from '../lib/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = Router();

// These will be set by the server after initialization
let toolRegistry = new Map();
let apiClient = null;

/**
 * Set the tool registry (called from server.js after initialization)
 */
export function setToolRegistry(registry) {
  toolRegistry = registry;
}

/**
 * Set the API client (called from server.js after initialization)
 */
export function setApiClient(api) {
  apiClient = api;
}

/**
 * Render HTML template with layout
 */
function render(templateName, data = {}) {
  const layoutPath = path.join(__dirname, 'views', 'layout.html');
  const templatePath = path.join(__dirname, 'views', `${templateName}.html`);

  let layout = fs.readFileSync(layoutPath, 'utf-8');
  let content = fs.readFileSync(templatePath, 'utf-8');

  // Replace template variables
  for (const [key, value] of Object.entries(data)) {
    const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
    content = content.replace(regex, value);
    layout = layout.replace(regex, value);
  }

  // Insert content into layout
  layout = layout.replace('{{content}}', content);

  // Clean up any remaining template variables
  layout = layout.replace(/\{\{\s*\w+\s*\}\}/g, '');

  return layout;
}

/**
 * Get tools from registry
 */
function getTools() {
  return Array.from(toolRegistry.values());
}

/**
 * GET / - Dashboard
 */
router.get('/', async (req, res) => {
  let paperlessStatus = 'not_configured';
  let paperlessVersion = '';
  let paperlessUrl = process.env.PAPERLESS_URL || '';

  if (apiClient) {
    try {
      const status = await apiClient.getStatus();
      if (status.status === 'ok') {
        paperlessStatus = 'connected';
        paperlessVersion = status.version || 'Unknown';
      } else {
        paperlessStatus = 'error';
      }
    } catch (error) {
      paperlessStatus = 'error';
    }
  }

  const oauthConfigured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  const toolCount = toolRegistry.size;

  const html = render('index', {
    title: 'Dashboard',
    paperlessStatus,
    paperlessStatusClass: paperlessStatus === 'connected' ? 'status-ok' : paperlessStatus === 'error' ? 'status-error' : 'status-warning',
    paperlessStatusText: paperlessStatus === 'connected' ? 'Connected' : paperlessStatus === 'error' ? 'Error' : 'Not Configured',
    paperlessVersion,
    paperlessUrl: paperlessUrl || 'Not configured',
    oauthStatus: oauthConfigured ? 'configured' : 'not_configured',
    oauthStatusClass: oauthConfigured ? 'status-ok' : 'status-warning',
    oauthStatusText: oauthConfigured ? 'Configured' : 'Not Configured',
    toolCount: toolCount.toString(),
    serverUrl: process.env.MCP_SERVER_URL || `http://localhost:${process.env.PORT || 8081}`
  });

  res.send(html);
});

/**
 * GET /setup - Setup Wizard
 */
router.get('/setup', (req, res) => {
  const html = render('setup', {
    title: 'Setup',
    paperlessUrl: process.env.PAPERLESS_URL || '',
    paperlessToken: process.env.PAPERLESS_TOKEN ? '********' : '',
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ? '********' : '',
    allowedDomain: process.env.ALLOWED_DOMAIN || '',
    mcpServerUrl: process.env.MCP_SERVER_URL || '',
    jwtSecret: process.env.JWT_SECRET ? '********' : '',
    port: process.env.PORT || '8081'
  });

  res.send(html);
});

/**
 * POST /setup/test-paperless - Test Paperless connection
 */
router.post('/setup/test-paperless', async (req, res) => {
  const { url, token } = req.body;

  if (!url || !token) {
    return res.json({ success: false, error: 'URL and token are required' });
  }

  try {
    // Dynamic import to avoid circular dependencies
    const { PaperlessAPI } = await import('../api/PaperlessAPI.js');
    const testApi = new PaperlessAPI(url, token);
    const status = await testApi.getStatus();

    if (status.status === 'ok') {
      res.json({ success: true, version: status.version || 'Unknown' });
    } else {
      res.json({ success: false, error: status.error || 'Connection failed' });
    }
  } catch (error) {
    res.json({ success: false, error: error.message });
  }
});

/**
 * POST /setup/save - Save configuration to .env file
 */
router.post('/setup/save', async (req, res) => {
  const {
    paperlessUrl,
    paperlessToken,
    googleClientId,
    googleClientSecret,
    allowedDomain,
    mcpServerUrl,
    jwtSecret,
    port
  } = req.body;

  // Build .env content
  const envContent = `# Paperless-NGX Configuration
PAPERLESS_URL=${paperlessUrl || ''}
PAPERLESS_TOKEN=${paperlessToken || ''}

# Google OAuth Configuration (for remote mode with Claude.ai)
GOOGLE_CLIENT_ID=${googleClientId || ''}
GOOGLE_CLIENT_SECRET=${googleClientSecret || ''}
ALLOWED_DOMAIN=${allowedDomain || ''}

# Server Configuration
MCP_SERVER_URL=${mcpServerUrl || ''}
JWT_SECRET=${jwtSecret || crypto.randomBytes(32).toString('base64')}
PORT=${port || '8081'}
`;

  try {
    const envPath = path.join(__dirname, '../../.env');
    fs.writeFileSync(envPath, envContent);
    res.json({ success: true, message: 'Configuration saved. Restart the server to apply changes.' });
  } catch (error) {
    res.json({ success: false, error: `Failed to save configuration: ${error.message}` });
  }
});

/**
 * GET /tools - Tool Reference
 */
router.get('/tools', (req, res) => {
  const tools = getTools();

  // Group tools by category
  const categories = {
    'Documents': tools.filter(t => t.name.includes('document') && !t.name.includes('type')),
    'Tags': tools.filter(t => t.name.includes('tag')),
    'Correspondents': tools.filter(t => t.name.includes('correspondent')),
    'Document Types': tools.filter(t => t.name.includes('document_type')),
    'Storage Paths': tools.filter(t => t.name.includes('storage_path')),
    'Custom Fields': tools.filter(t => t.name.includes('custom_field')),
    'Saved Views': tools.filter(t => t.name.includes('saved_view')),
    'Share Links': tools.filter(t => t.name.includes('share_link')),
    'System': tools.filter(t => t.name.includes('status') || t.name.includes('statistics'))
  };

  // Build tool list HTML
  let toolListHtml = '';
  let toolCount = 0;

  for (const [category, categoryTools] of Object.entries(categories)) {
    if (categoryTools.length === 0) continue;

    toolListHtml += `<h2>${category}</h2>\n<div class="tool-grid">\n`;

    for (const tool of categoryTools) {
      toolCount++;

      // Build parameters HTML
      let paramsHtml = '<p class="no-params">No parameters</p>';
      if (tool.schema && Object.keys(tool.schema).length > 0) {
        paramsHtml = '<ul class="param-list">';
        for (const [paramName, paramSchema] of Object.entries(tool.schema)) {
          const isOptional = paramSchema?._def?.typeName === 'ZodOptional';
          const innerType = isOptional ? paramSchema._def.innerType : paramSchema;
          const typeName = innerType?._def?.typeName || 'any';
          const description = innerType?._def?.description || paramSchema?._def?.description || '';

          let typeStr = 'string';
          if (typeName.includes('Number')) typeStr = 'number';
          else if (typeName.includes('Boolean')) typeStr = 'boolean';
          else if (typeName.includes('Array')) typeStr = 'array';
          else if (typeName.includes('Enum')) typeStr = innerType._def.values?.join(' | ') || 'enum';

          paramsHtml += `<li><code>${paramName}</code>`;
          if (isOptional) paramsHtml += ' <span class="optional">(optional)</span>';
          paramsHtml += ` <span class="type">${typeStr}</span>`;
          if (description) paramsHtml += ` - ${escapeHtml(description)}`;
          paramsHtml += '</li>';
        }
        paramsHtml += '</ul>';
      }

      toolListHtml += `
        <div class="tool-card">
          <h3><code>${tool.name}</code></h3>
          <p class="description">${escapeHtml(tool.description)}</p>
          <h4>Parameters</h4>
          ${paramsHtml}
        </div>
      `;
    }

    toolListHtml += '</div>\n';
  }

  const html = render('tools', {
    title: 'Tool Reference',
    toolCount: toolCount.toString(),
    toolList: toolListHtml
  });

  res.send(html);
});

/**
 * GET /logs - Logs viewer
 */
router.get('/logs', (req, res) => {
  // For now, just show a placeholder - in production, you'd read from a log file
  const html = render('logs', {
    title: 'Logs',
    logs: '<p class="no-logs">Log viewing is not yet implemented. Check the console output for server logs.</p>'
  });

  res.send(html);
});

/**
 * GET /docs - API Documentation redirect
 */
router.get('/docs', (req, res) => {
  res.redirect('/tools');
});

/**
 * GET /api/logs - Fetch logs with filtering
 */
router.get('/api/logs', (req, res) => {
  const { level, prefix, since, limit } = req.query;

  const logs = logger.getLogs({
    level: level || undefined,
    prefix: prefix || undefined,
    since: since ? parseInt(since, 10) : undefined,
    limit: limit ? parseInt(limit, 10) : undefined
  });

  res.json({
    logs,
    count: logs.length,
    lastId: logger.getLastId()
  });
});

/**
 * DELETE /api/logs - Clear all logs
 */
router.delete('/api/logs', (req, res) => {
  logger.clearLogs();
  res.json({ success: true });
});

/**
 * GET /api/logs/prefixes - Get available prefixes for filter dropdown
 */
router.get('/api/logs/prefixes', (req, res) => {
  res.json({ prefixes: logger.getPrefixes() });
});

/**
 * GET /api/logs/stream - SSE endpoint for real-time log updates
 */
router.get('/api/logs/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });

  res.flushHeaders();

  // Send initial connection event
  res.write(`event: connected\ndata: ${JSON.stringify({ lastId: logger.getLastId() })}\n\n`);

  // Subscribe to new logs
  const unsubscribe = logger.subscribe((entry) => {
    res.write(`event: log\ndata: ${JSON.stringify(entry)}\n\n`);
  });

  // Ping to keep connection alive
  const pingInterval = setInterval(() => {
    res.write(`:ping\n\n`);
  }, 30000);

  // Cleanup on close
  req.on('close', () => {
    clearInterval(pingInterval);
    unsubscribe();
  });
});

/**
 * Escape HTML entities
 */
function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export default router;
