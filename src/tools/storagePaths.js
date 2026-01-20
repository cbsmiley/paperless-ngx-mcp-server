/**
 * Storage Path Tools for Paperless-NGX MCP
 * Provides 5 storage path-related operations
 */

import { z } from 'zod';

/**
 * Register storage path tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerStoragePathTools(mcp, api) {

  // ============================================================================
  // list_storage_paths - List all storage paths
  // ============================================================================
  mcp.tool(
    'list_storage_paths',
    'List all storage paths in Paperless-NGX. Storage paths define where documents are stored on disk and support template variables like {correspondent}, {document_type}, {created_year}.',
    {
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 100)'),
      ordering: z.string().optional().describe('Sort order (e.g., "name", "-document_count")')
    },
    async (args) => {
      const result = await api.listStoragePaths(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_storage_path - Get a storage path by ID
  // ============================================================================
  mcp.tool(
    'get_storage_path',
    'Get detailed information about a specific storage path by its ID.',
    {
      id: z.number().describe('Storage path ID')
    },
    async ({ id }) => {
      const result = await api.getStoragePath(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // create_storage_path - Create a new storage path
  // ============================================================================
  mcp.tool(
    'create_storage_path',
    'Create a new storage path. Storage paths can include template variables: {correspondent}, {document_type}, {title}, {created}, {created_year}, {created_month}, {created_day}, {added}, {added_year}, {added_month}, {added_day}, {asn}, {tags}, {tag_list}, {owner_username}.',
    {
      name: z.string().describe('Storage path display name'),
      path: z.string().describe('Path template (e.g., "{correspondent}/{created_year}/{title}")'),
      match: z.string().optional().describe('Text to match for auto-assignment'),
      matchingAlgorithm: z.number().optional().describe('Matching algorithm: 1=Any word, 2=All words, 3=Exact match, 4=Regex, 5=Fuzzy, 6=Auto'),
      isInsensitive: z.boolean().optional().describe('Case-insensitive matching (default: true)')
    },
    async (args) => {
      const result = await api.createStoragePath(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // update_storage_path - Update a storage path
  // ============================================================================
  mcp.tool(
    'update_storage_path',
    'Update an existing storage path. Changing the path affects where NEW documents are stored (existing documents are not moved).',
    {
      id: z.number().describe('Storage path ID'),
      name: z.string().optional().describe('New display name'),
      path: z.string().optional().describe('New path template'),
      match: z.string().optional().describe('New matching text'),
      matchingAlgorithm: z.number().optional().describe('New matching algorithm'),
      isInsensitive: z.boolean().optional().describe('Case-insensitive matching')
    },
    async ({ id, ...updates }) => {
      const result = await api.updateStoragePath(id, updates);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // delete_storage_path - Delete a storage path
  // ============================================================================
  mcp.tool(
    'delete_storage_path',
    'Delete a storage path. Documents using this path will have their storage path cleared.',
    {
      id: z.number().describe('Storage path ID to delete')
    },
    async ({ id }) => {
      await api.deleteStoragePath(id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true, message: `Storage path ${id} deleted` }) }]
      };
    }
  );
}

export default registerStoragePathTools;
