/**
 * Saved View Tools for Paperless-NGX MCP
 * Provides 5 saved view-related operations
 */

import { z } from 'zod';

// Schema for filter rules
const filterRuleSchema = z.object({
  rule_type: z.number().describe('Filter rule type (e.g., 0=title contains, 3=correspondent is, 6=has tag, etc.)'),
  value: z.string().describe('Filter value')
});

/**
 * Register saved view tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerSavedViewTools(mcp, api) {

  // ============================================================================
  // list_saved_views - List all saved views
  // ============================================================================
  mcp.tool(
    'list_saved_views',
    'List all saved views in Paperless-NGX. Saved views are pre-configured filters and sort orders that can be shown on the dashboard or sidebar.',
    {
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 100)')
    },
    async (args) => {
      const result = await api.listSavedViews(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_saved_view - Get a saved view by ID
  // ============================================================================
  mcp.tool(
    'get_saved_view',
    'Get detailed information about a specific saved view including its filter rules and display settings.',
    {
      id: z.number().describe('Saved view ID')
    },
    async ({ id }) => {
      const result = await api.getSavedView(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // create_saved_view - Create a new saved view
  // ============================================================================
  mcp.tool(
    'create_saved_view',
    'Create a new saved view with filter rules and display settings. Filter rule types: 0=title contains, 1=content contains, 2=ASN is, 3=correspondent is, 4=document type is, 5=is in inbox, 6=has tag, 7=has any tag, 8=created before, 9=created after, 10=added before, 11=added after, 17=title/content contains, 19=owner is, 20=has correspondent, 21=has document type, 22=storage path is, 23=has storage path, 25=does not have tag, 26=does not have ASN.',
    {
      name: z.string().describe('View name'),
      showOnDashboard: z.boolean().optional().describe('Show this view on the dashboard (default: false)'),
      showInSidebar: z.boolean().optional().describe('Show this view in the sidebar (default: false)'),
      sortField: z.string().optional().describe('Field to sort by (e.g., "created", "title", "correspondent__name", "document_type__name", "added", "archive_serial_number")'),
      sortReverse: z.boolean().optional().describe('Sort in descending order (default: false)'),
      filterRules: z.array(filterRuleSchema).optional().describe('Array of filter rules')
    },
    async (args) => {
      const result = await api.createSavedView(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // update_saved_view - Update a saved view
  // ============================================================================
  mcp.tool(
    'update_saved_view',
    'Update an existing saved view. Can change name, display settings, sort order, and filter rules.',
    {
      id: z.number().describe('Saved view ID'),
      name: z.string().optional().describe('New view name'),
      showOnDashboard: z.boolean().optional().describe('Show on dashboard'),
      showInSidebar: z.boolean().optional().describe('Show in sidebar'),
      sortField: z.string().optional().describe('Sort field'),
      sortReverse: z.boolean().optional().describe('Sort descending'),
      filterRules: z.array(filterRuleSchema).optional().describe('New filter rules (replaces existing)')
    },
    async ({ id, ...updates }) => {
      const result = await api.updateSavedView(id, updates);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // delete_saved_view - Delete a saved view
  // ============================================================================
  mcp.tool(
    'delete_saved_view',
    'Delete a saved view. This does not affect any documents.',
    {
      id: z.number().describe('Saved view ID to delete')
    },
    async ({ id }) => {
      await api.deleteSavedView(id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true, message: `Saved view ${id} deleted` }) }]
      };
    }
  );
}

export default registerSavedViewTools;
