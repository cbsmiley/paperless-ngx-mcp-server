#!/usr/bin/env node
/**
 * Paperless-NGX MCP Server - Stdio Entry Point
 *
 * Usage with Claude Desktop:
 *   paperless-ngx-mcp <paperless-url> <api-token>
 *
 * Or with environment variables:
 *   PAPERLESS_URL=https://paperless.example.com PAPERLESS_TOKEN=abc123 paperless-ngx-mcp
 */

import { LiteMCP } from 'litemcp';
import { z } from 'zod';
import { PaperlessAPI } from './api/PaperlessAPI.js';

// Get configuration from command line args or environment variables
const paperlessUrl = process.argv[2] || process.env.PAPERLESS_URL;
const paperlessToken = process.argv[3] || process.env.PAPERLESS_TOKEN;

if (!paperlessUrl || !paperlessToken) {
  console.error('Error: Missing required configuration');
  console.error('');
  console.error('Usage:');
  console.error('  paperless-ngx-mcp <paperless-url> <api-token>');
  console.error('');
  console.error('Or set environment variables:');
  console.error('  PAPERLESS_URL=https://paperless.example.com');
  console.error('  PAPERLESS_TOKEN=your-api-token');
  console.error('');
  console.error('Get your API token from:');
  console.error('  Paperless-NGX > Settings > API Tokens > Add Token');
  process.exit(1);
}

// Create API client
const api = new PaperlessAPI(paperlessUrl, paperlessToken);

// Create MCP server
const mcp = new LiteMCP('paperless-ngx-mcp', '1.0.0');

// ============================================================================
// DOCUMENT TOOLS (14)
// ============================================================================

mcp.addTool({
  name: 'list_documents',
  description: 'List all documents in Paperless-NGX with optional filtering and pagination',
  parameters: z.object({
    page: z.number().optional().describe('Page number (default: 1)'),
    pageSize: z.number().optional().describe('Results per page (default: 25)'),
    ordering: z.string().optional().describe('Sort order (e.g., "-created", "title")'),
    query: z.string().optional().describe('Full-text search query'),
    correspondent: z.number().optional().describe('Filter by correspondent ID'),
    documentType: z.number().optional().describe('Filter by document type ID'),
    tags: z.array(z.number()).optional().describe('Filter by tag IDs')
  }),
  execute: async (args) => {
    const result = await api.listDocuments(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_document',
  description: 'Get detailed information about a document by ID',
  parameters: z.object({
    id: z.number().describe('Document ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getDocument(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'search_documents',
  description: 'Search documents using full-text search',
  parameters: z.object({
    query: z.string().describe('Search query'),
    page: z.number().optional().describe('Page number'),
    pageSize: z.number().optional().describe('Results per page')
  }),
  execute: async (args) => {
    const result = await api.searchDocuments(args.query, args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'list_documents_by_tag',
  description: 'List documents with a specific tag',
  parameters: z.object({
    tagId: z.number().describe('Tag ID'),
    page: z.number().optional(),
    pageSize: z.number().optional()
  }),
  execute: async ({ tagId, page, pageSize }) => {
    const result = await api.listDocumentsByTag(tagId, { page, pageSize });
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'download_document',
  description: 'Download a document file',
  parameters: z.object({
    id: z.number().describe('Document ID'),
    original: z.boolean().optional().describe('Download original file')
  }),
  execute: async ({ id, original }) => {
    const response = await api.downloadDocument(id, { original });
    const buffer = await response.arrayBuffer();
    return JSON.stringify({
      contentType: response.headers.get('content-type'),
      size: buffer.byteLength,
      data: Buffer.from(buffer).toString('base64')
    });
  }
});

mcp.addTool({
  name: 'post_document',
  description: 'Upload a new document to Paperless-NGX',
  parameters: z.object({
    filename: z.string().describe('Filename'),
    content: z.string().describe('Base64-encoded file content'),
    title: z.string().optional(),
    correspondent: z.number().optional(),
    documentType: z.number().optional(),
    tags: z.array(z.number()).optional()
  }),
  execute: async (args) => {
    const fileBuffer = Buffer.from(args.content, 'base64');
    const result = await api.postDocument(
      { content: fileBuffer, filename: args.filename },
      args
    );
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'update_document',
  description: 'Update document metadata',
  parameters: z.object({
    id: z.number().describe('Document ID'),
    title: z.string().optional(),
    correspondent: z.number().nullable().optional(),
    documentType: z.number().nullable().optional(),
    tags: z.array(z.number()).optional()
  }),
  execute: async ({ id, ...updates }) => {
    const result = await api.updateDocument(id, updates);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'delete_document',
  description: 'Delete a document',
  parameters: z.object({
    id: z.number().describe('Document ID')
  }),
  execute: async ({ id }) => {
    await api.deleteDocument(id);
    return JSON.stringify({ success: true, message: `Document ${id} deleted` });
  }
});

mcp.addTool({
  name: 'get_document_suggestions',
  description: 'Get AI suggestions for document metadata',
  parameters: z.object({
    id: z.number().describe('Document ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getDocumentSuggestions(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_document_metadata',
  description: 'Get file metadata for a document',
  parameters: z.object({
    id: z.number().describe('Document ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getDocumentMetadata(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_document_notes',
  description: 'Get notes on a document',
  parameters: z.object({
    id: z.number().describe('Document ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getDocumentNotes(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'add_document_note',
  description: 'Add a note to a document',
  parameters: z.object({
    id: z.number().describe('Document ID'),
    note: z.string().describe('Note content')
  }),
  execute: async ({ id, note }) => {
    const result = await api.addDocumentNote(id, note);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_document_history',
  description: 'Get audit history for a document',
  parameters: z.object({
    id: z.number().describe('Document ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getDocumentHistory(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'bulk_edit_documents',
  description: 'Perform bulk operations on documents',
  parameters: z.object({
    documents: z.array(z.number()).describe('Document IDs'),
    method: z.string().describe('Bulk operation method'),
    parameters: z.record(z.any()).describe('Method parameters')
  }),
  execute: async (args) => {
    const result = await api.bulkEditDocuments(args);
    return JSON.stringify(result, null, 2);
  }
});

// ============================================================================
// TAG TOOLS (5)
// ============================================================================

mcp.addTool({
  name: 'list_tags',
  description: 'List all tags',
  parameters: z.object({
    page: z.number().optional(),
    pageSize: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.listTags(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_tag',
  description: 'Get tag by ID',
  parameters: z.object({
    id: z.number().describe('Tag ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getTag(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'create_tag',
  description: 'Create a new tag',
  parameters: z.object({
    name: z.string().describe('Tag name'),
    color: z.string().optional(),
    match: z.string().optional(),
    matchingAlgorithm: z.number().optional(),
    isInsensitive: z.boolean().optional(),
    isInboxTag: z.boolean().optional()
  }),
  execute: async (args) => {
    const result = await api.createTag(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'update_tag',
  description: 'Update a tag',
  parameters: z.object({
    id: z.number().describe('Tag ID'),
    name: z.string().optional(),
    color: z.string().optional()
  }),
  execute: async ({ id, ...updates }) => {
    const result = await api.updateTag(id, updates);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'delete_tag',
  description: 'Delete a tag',
  parameters: z.object({
    id: z.number().describe('Tag ID')
  }),
  execute: async ({ id }) => {
    await api.deleteTag(id);
    return JSON.stringify({ success: true, message: `Tag ${id} deleted` });
  }
});

// ============================================================================
// CORRESPONDENT TOOLS (5)
// ============================================================================

mcp.addTool({
  name: 'list_correspondents',
  description: 'List all correspondents',
  parameters: z.object({
    page: z.number().optional(),
    pageSize: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.listCorrespondents(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_correspondent',
  description: 'Get correspondent by ID',
  parameters: z.object({
    id: z.number().describe('Correspondent ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getCorrespondent(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'create_correspondent',
  description: 'Create a new correspondent',
  parameters: z.object({
    name: z.string().describe('Correspondent name'),
    match: z.string().optional(),
    matchingAlgorithm: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.createCorrespondent(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'update_correspondent',
  description: 'Update a correspondent',
  parameters: z.object({
    id: z.number().describe('Correspondent ID'),
    name: z.string().optional()
  }),
  execute: async ({ id, ...updates }) => {
    const result = await api.updateCorrespondent(id, updates);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'delete_correspondent',
  description: 'Delete a correspondent',
  parameters: z.object({
    id: z.number().describe('Correspondent ID')
  }),
  execute: async ({ id }) => {
    await api.deleteCorrespondent(id);
    return JSON.stringify({ success: true, message: `Correspondent ${id} deleted` });
  }
});

// ============================================================================
// DOCUMENT TYPE TOOLS (5)
// ============================================================================

mcp.addTool({
  name: 'list_document_types',
  description: 'List all document types',
  parameters: z.object({
    page: z.number().optional(),
    pageSize: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.listDocumentTypes(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_document_type',
  description: 'Get document type by ID',
  parameters: z.object({
    id: z.number().describe('Document type ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getDocumentType(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'create_document_type',
  description: 'Create a new document type',
  parameters: z.object({
    name: z.string().describe('Document type name'),
    match: z.string().optional(),
    matchingAlgorithm: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.createDocumentType(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'update_document_type',
  description: 'Update a document type',
  parameters: z.object({
    id: z.number().describe('Document type ID'),
    name: z.string().optional()
  }),
  execute: async ({ id, ...updates }) => {
    const result = await api.updateDocumentType(id, updates);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'delete_document_type',
  description: 'Delete a document type',
  parameters: z.object({
    id: z.number().describe('Document type ID')
  }),
  execute: async ({ id }) => {
    await api.deleteDocumentType(id);
    return JSON.stringify({ success: true, message: `Document type ${id} deleted` });
  }
});

// ============================================================================
// STORAGE PATH TOOLS (5)
// ============================================================================

mcp.addTool({
  name: 'list_storage_paths',
  description: 'List all storage paths',
  parameters: z.object({
    page: z.number().optional(),
    pageSize: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.listStoragePaths(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_storage_path',
  description: 'Get storage path by ID',
  parameters: z.object({
    id: z.number().describe('Storage path ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getStoragePath(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'create_storage_path',
  description: 'Create a new storage path',
  parameters: z.object({
    name: z.string().describe('Storage path name'),
    path: z.string().describe('Path template')
  }),
  execute: async (args) => {
    const result = await api.createStoragePath(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'update_storage_path',
  description: 'Update a storage path',
  parameters: z.object({
    id: z.number().describe('Storage path ID'),
    name: z.string().optional(),
    path: z.string().optional()
  }),
  execute: async ({ id, ...updates }) => {
    const result = await api.updateStoragePath(id, updates);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'delete_storage_path',
  description: 'Delete a storage path',
  parameters: z.object({
    id: z.number().describe('Storage path ID')
  }),
  execute: async ({ id }) => {
    await api.deleteStoragePath(id);
    return JSON.stringify({ success: true, message: `Storage path ${id} deleted` });
  }
});

// ============================================================================
// CUSTOM FIELD TOOLS (5)
// ============================================================================

mcp.addTool({
  name: 'list_custom_fields',
  description: 'List all custom fields',
  parameters: z.object({
    page: z.number().optional(),
    pageSize: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.listCustomFields(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_custom_field',
  description: 'Get custom field by ID',
  parameters: z.object({
    id: z.number().describe('Custom field ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getCustomField(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'create_custom_field',
  description: 'Create a new custom field',
  parameters: z.object({
    name: z.string().describe('Field name'),
    dataType: z.string().describe('Data type (string, url, date, boolean, integer, float, monetary, documentlink)')
  }),
  execute: async (args) => {
    const result = await api.createCustomField(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'update_custom_field',
  description: 'Update a custom field',
  parameters: z.object({
    id: z.number().describe('Custom field ID'),
    name: z.string().optional()
  }),
  execute: async ({ id, ...updates }) => {
    const result = await api.updateCustomField(id, updates);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'delete_custom_field',
  description: 'Delete a custom field',
  parameters: z.object({
    id: z.number().describe('Custom field ID')
  }),
  execute: async ({ id }) => {
    await api.deleteCustomField(id);
    return JSON.stringify({ success: true, message: `Custom field ${id} deleted` });
  }
});

// ============================================================================
// SAVED VIEW TOOLS (5)
// ============================================================================

mcp.addTool({
  name: 'list_saved_views',
  description: 'List all saved views',
  parameters: z.object({
    page: z.number().optional(),
    pageSize: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.listSavedViews(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_saved_view',
  description: 'Get saved view by ID',
  parameters: z.object({
    id: z.number().describe('Saved view ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getSavedView(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'create_saved_view',
  description: 'Create a new saved view',
  parameters: z.object({
    name: z.string().describe('View name'),
    showOnDashboard: z.boolean().optional(),
    showInSidebar: z.boolean().optional()
  }),
  execute: async (args) => {
    const result = await api.createSavedView(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'update_saved_view',
  description: 'Update a saved view',
  parameters: z.object({
    id: z.number().describe('Saved view ID'),
    name: z.string().optional()
  }),
  execute: async ({ id, ...updates }) => {
    const result = await api.updateSavedView(id, updates);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'delete_saved_view',
  description: 'Delete a saved view',
  parameters: z.object({
    id: z.number().describe('Saved view ID')
  }),
  execute: async ({ id }) => {
    await api.deleteSavedView(id);
    return JSON.stringify({ success: true, message: `Saved view ${id} deleted` });
  }
});

// ============================================================================
// SHARE LINK TOOLS (4)
// ============================================================================

mcp.addTool({
  name: 'list_share_links',
  description: 'List all share links',
  parameters: z.object({
    page: z.number().optional(),
    pageSize: z.number().optional()
  }),
  execute: async (args) => {
    const result = await api.listShareLinks(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_share_link',
  description: 'Get share link by ID',
  parameters: z.object({
    id: z.number().describe('Share link ID')
  }),
  execute: async ({ id }) => {
    const result = await api.getShareLink(id);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'create_share_link',
  description: 'Create a shareable link for a document',
  parameters: z.object({
    documentId: z.number().describe('Document ID'),
    expiration: z.string().optional().describe('Expiration date (ISO 8601)'),
    fileVersion: z.string().optional().describe('archive or original')
  }),
  execute: async (args) => {
    const result = await api.createShareLink(args);
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'delete_share_link',
  description: 'Delete a share link',
  parameters: z.object({
    id: z.number().describe('Share link ID')
  }),
  execute: async ({ id }) => {
    await api.deleteShareLink(id);
    return JSON.stringify({ success: true, message: `Share link ${id} deleted` });
  }
});

// ============================================================================
// SYSTEM TOOLS (2)
// ============================================================================

mcp.addTool({
  name: 'get_status',
  description: 'Get Paperless-NGX server status',
  parameters: z.object({}),
  execute: async () => {
    const result = await api.getStatus();
    return JSON.stringify(result, null, 2);
  }
});

mcp.addTool({
  name: 'get_statistics',
  description: 'Get document statistics',
  parameters: z.object({}),
  execute: async () => {
    const result = await api.getStatistics();
    return JSON.stringify(result, null, 2);
  }
});

// Start the server in stdio mode
mcp.start();
