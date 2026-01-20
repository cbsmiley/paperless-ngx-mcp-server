/**
 * Custom Field Tools for Paperless-NGX MCP
 * Provides 5 custom field-related operations
 */

import { z } from 'zod';

/**
 * Register custom field tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerCustomFieldTools(mcp, api) {

  // ============================================================================
  // list_custom_fields - List all custom fields
  // ============================================================================
  mcp.tool(
    'list_custom_fields',
    'List all custom fields defined in Paperless-NGX. Custom fields allow storing additional metadata on documents like contract dates, amounts, reference numbers, etc.',
    {
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 100)')
    },
    async (args) => {
      const result = await api.listCustomFields(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_custom_field - Get a custom field by ID
  // ============================================================================
  mcp.tool(
    'get_custom_field',
    'Get detailed information about a specific custom field by its ID, including its data type and configuration.',
    {
      id: z.number().describe('Custom field ID')
    },
    async ({ id }) => {
      const result = await api.getCustomField(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // create_custom_field - Create a new custom field
  // ============================================================================
  mcp.tool(
    'create_custom_field',
    'Create a new custom field. Once created, the data type cannot be changed. Custom fields can be used to store structured metadata on documents.',
    {
      name: z.string().describe('Field display name'),
      dataType: z.enum([
        'string',
        'url',
        'date',
        'boolean',
        'integer',
        'float',
        'monetary',
        'documentlink'
      ]).describe('Data type for this field'),
      extraData: z.record(z.any()).optional().describe('Additional configuration (depends on data type)')
    },
    async (args) => {
      const result = await api.createCustomField(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // update_custom_field - Update a custom field
  // ============================================================================
  mcp.tool(
    'update_custom_field',
    'Update an existing custom field. Note: The data type cannot be changed after creation.',
    {
      id: z.number().describe('Custom field ID'),
      name: z.string().optional().describe('New field name')
    },
    async ({ id, ...updates }) => {
      const result = await api.updateCustomField(id, updates);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // delete_custom_field - Delete a custom field
  // ============================================================================
  mcp.tool(
    'delete_custom_field',
    'Delete a custom field. All values stored in this field on documents will be removed.',
    {
      id: z.number().describe('Custom field ID to delete')
    },
    async ({ id }) => {
      await api.deleteCustomField(id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true, message: `Custom field ${id} deleted` }) }]
      };
    }
  );
}

export default registerCustomFieldTools;
