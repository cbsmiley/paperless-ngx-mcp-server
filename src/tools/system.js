/**
 * System Tools for Paperless-NGX MCP
 * Provides 2 system-related operations
 */

import { z } from 'zod';

/**
 * Register system tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerSystemTools(mcp, api) {

  // ============================================================================
  // get_status - Get system status
  // ============================================================================
  mcp.tool(
    'get_status',
    'Get the status of the Paperless-NGX server. Returns version information and confirms the server is reachable.',
    {},
    async () => {
      const result = await api.getStatus();
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_statistics - Get document statistics
  // ============================================================================
  mcp.tool(
    'get_statistics',
    'Get statistics about documents in Paperless-NGX including total counts, storage usage, document types distribution, and inbox status.',
    {},
    async () => {
      const result = await api.getStatistics();
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );
}

export default registerSystemTools;
