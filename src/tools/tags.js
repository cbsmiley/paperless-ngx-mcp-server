/**
 * Tag Tools for Paperless-NGX MCP
 * Provides 5 tag-related operations
 */

import { z } from 'zod';

/**
 * Register tag tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerTagTools(mcp, api) {

  // ============================================================================
  // list_tags - List all tags
  // ============================================================================
  mcp.tool(
    'list_tags',
    'List all tags in Paperless-NGX. Tags are used to categorize and organize documents. Returns tag names, colors, and matching rules.',
    {
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 100)'),
      ordering: z.string().optional().describe('Sort order (e.g., "name", "-document_count")')
    },
    async (args) => {
      const result = await api.listTags(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_tag - Get a tag by ID
  // ============================================================================
  mcp.tool(
    'get_tag',
    'Get detailed information about a specific tag by its ID.',
    {
      id: z.number().describe('Tag ID')
    },
    async ({ id }) => {
      const result = await api.getTag(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // create_tag - Create a new tag
  // ============================================================================
  mcp.tool(
    'create_tag',
    'Create a new tag for organizing documents. Tags can have colors and automatic matching rules.',
    {
      name: z.string().describe('Tag name'),
      color: z.string().optional().describe('Hex color code (e.g., "#ff0000")'),
      match: z.string().optional().describe('Text to match for auto-tagging'),
      matchingAlgorithm: z.number().optional().describe('Matching algorithm: 1=Any word, 2=All words, 3=Exact match, 4=Regex, 5=Fuzzy, 6=Auto'),
      isInsensitive: z.boolean().optional().describe('Case-insensitive matching (default: true)'),
      isInboxTag: z.boolean().optional().describe('Documents with this tag appear in inbox (default: false)')
    },
    async (args) => {
      const result = await api.createTag(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // update_tag - Update a tag
  // ============================================================================
  mcp.tool(
    'update_tag',
    'Update an existing tag. Can change name, color, and matching rules.',
    {
      id: z.number().describe('Tag ID'),
      name: z.string().optional().describe('New tag name'),
      color: z.string().optional().describe('New hex color code'),
      match: z.string().optional().describe('New matching text'),
      matchingAlgorithm: z.number().optional().describe('New matching algorithm'),
      isInsensitive: z.boolean().optional().describe('Case-insensitive matching'),
      isInboxTag: z.boolean().optional().describe('Inbox tag setting')
    },
    async ({ id, ...updates }) => {
      const result = await api.updateTag(id, updates);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // delete_tag - Delete a tag
  // ============================================================================
  mcp.tool(
    'delete_tag',
    'Delete a tag. The tag will be removed from all documents that have it.',
    {
      id: z.number().describe('Tag ID to delete')
    },
    async ({ id }) => {
      await api.deleteTag(id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true, message: `Tag ${id} deleted` }) }]
      };
    }
  );
}

export default registerTagTools;
