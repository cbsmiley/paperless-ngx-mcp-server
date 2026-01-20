/**
 * Correspondent Tools for Paperless-NGX MCP
 * Provides 5 correspondent-related operations
 */

import { z } from 'zod';

/**
 * Register correspondent tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerCorrespondentTools(mcp, api) {

  // ============================================================================
  // list_correspondents - List all correspondents
  // ============================================================================
  mcp.tool(
    'list_correspondents',
    'List all correspondents in Paperless-NGX. Correspondents represent people or organizations that send or receive documents (e.g., "Insurance Company", "Tax Office").',
    {
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 100)'),
      ordering: z.string().optional().describe('Sort order (e.g., "name", "-document_count")')
    },
    async (args) => {
      const result = await api.listCorrespondents(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_correspondent - Get a correspondent by ID
  // ============================================================================
  mcp.tool(
    'get_correspondent',
    'Get detailed information about a specific correspondent by its ID.',
    {
      id: z.number().describe('Correspondent ID')
    },
    async ({ id }) => {
      const result = await api.getCorrespondent(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // create_correspondent - Create a new correspondent
  // ============================================================================
  mcp.tool(
    'create_correspondent',
    'Create a new correspondent. Correspondents can have automatic matching rules to be assigned to incoming documents.',
    {
      name: z.string().describe('Correspondent name'),
      match: z.string().optional().describe('Text to match for auto-assignment'),
      matchingAlgorithm: z.number().optional().describe('Matching algorithm: 1=Any word, 2=All words, 3=Exact match, 4=Regex, 5=Fuzzy, 6=Auto'),
      isInsensitive: z.boolean().optional().describe('Case-insensitive matching (default: true)')
    },
    async (args) => {
      const result = await api.createCorrespondent(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // update_correspondent - Update a correspondent
  // ============================================================================
  mcp.tool(
    'update_correspondent',
    'Update an existing correspondent. Can change name and matching rules.',
    {
      id: z.number().describe('Correspondent ID'),
      name: z.string().optional().describe('New correspondent name'),
      match: z.string().optional().describe('New matching text'),
      matchingAlgorithm: z.number().optional().describe('New matching algorithm'),
      isInsensitive: z.boolean().optional().describe('Case-insensitive matching')
    },
    async ({ id, ...updates }) => {
      const result = await api.updateCorrespondent(id, updates);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // delete_correspondent - Delete a correspondent
  // ============================================================================
  mcp.tool(
    'delete_correspondent',
    'Delete a correspondent. Documents will have their correspondent field cleared.',
    {
      id: z.number().describe('Correspondent ID to delete')
    },
    async ({ id }) => {
      await api.deleteCorrespondent(id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true, message: `Correspondent ${id} deleted` }) }]
      };
    }
  );
}

export default registerCorrespondentTools;
