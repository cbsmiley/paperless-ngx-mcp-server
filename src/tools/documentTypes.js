/**
 * Document Type Tools for Paperless-NGX MCP
 * Provides 5 document type-related operations
 */

import { z } from 'zod';

/**
 * Register document type tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerDocumentTypeTools(mcp, api) {

  // ============================================================================
  // list_document_types - List all document types
  // ============================================================================
  mcp.tool(
    'list_document_types',
    'List all document types in Paperless-NGX. Document types categorize documents by their nature (e.g., "Invoice", "Receipt", "Contract", "Letter").',
    {
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 100)'),
      ordering: z.string().optional().describe('Sort order (e.g., "name", "-document_count")')
    },
    async (args) => {
      const result = await api.listDocumentTypes(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_document_type - Get a document type by ID
  // ============================================================================
  mcp.tool(
    'get_document_type',
    'Get detailed information about a specific document type by its ID.',
    {
      id: z.number().describe('Document type ID')
    },
    async ({ id }) => {
      const result = await api.getDocumentType(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // create_document_type - Create a new document type
  // ============================================================================
  mcp.tool(
    'create_document_type',
    'Create a new document type. Document types can have automatic matching rules to classify incoming documents.',
    {
      name: z.string().describe('Document type name'),
      match: z.string().optional().describe('Text to match for auto-classification'),
      matchingAlgorithm: z.number().optional().describe('Matching algorithm: 1=Any word, 2=All words, 3=Exact match, 4=Regex, 5=Fuzzy, 6=Auto'),
      isInsensitive: z.boolean().optional().describe('Case-insensitive matching (default: true)')
    },
    async (args) => {
      const result = await api.createDocumentType(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // update_document_type - Update a document type
  // ============================================================================
  mcp.tool(
    'update_document_type',
    'Update an existing document type. Can change name and matching rules.',
    {
      id: z.number().describe('Document type ID'),
      name: z.string().optional().describe('New document type name'),
      match: z.string().optional().describe('New matching text'),
      matchingAlgorithm: z.number().optional().describe('New matching algorithm'),
      isInsensitive: z.boolean().optional().describe('Case-insensitive matching')
    },
    async ({ id, ...updates }) => {
      const result = await api.updateDocumentType(id, updates);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // delete_document_type - Delete a document type
  // ============================================================================
  mcp.tool(
    'delete_document_type',
    'Delete a document type. Documents will have their document type field cleared.',
    {
      id: z.number().describe('Document type ID to delete')
    },
    async ({ id }) => {
      await api.deleteDocumentType(id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true, message: `Document type ${id} deleted` }) }]
      };
    }
  );
}

export default registerDocumentTypeTools;
