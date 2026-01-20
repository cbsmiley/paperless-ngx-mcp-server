/**
 * Document Tools for Paperless-NGX MCP
 * Provides 14 document-related operations
 */

import { z } from 'zod';

/**
 * Register document tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerDocumentTools(mcp, api) {

  // ============================================================================
  // list_documents - List all documents with optional filtering
  // ============================================================================
  mcp.tool(
    'list_documents',
    'List all documents in Paperless-NGX with optional filtering and pagination. Returns document metadata including title, correspondent, tags, and dates.',
    {
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Number of results per page (default: 25, max: 100)'),
      ordering: z.string().optional().describe('Sort order (e.g., "-created", "title", "-added")'),
      query: z.string().optional().describe('Full-text search query'),
      correspondent: z.number().optional().describe('Filter by correspondent ID'),
      documentType: z.number().optional().describe('Filter by document type ID'),
      storagePath: z.number().optional().describe('Filter by storage path ID'),
      tags: z.array(z.number()).optional().describe('Filter by tag IDs (documents must have ALL specified tags)'),
      isInInbox: z.boolean().optional().describe('Filter documents in inbox'),
      hasAnyTag: z.boolean().optional().describe('Filter documents that have at least one tag')
    },
    async (args) => {
      const result = await api.listDocuments(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_document - Get a single document by ID
  // ============================================================================
  mcp.tool(
    'get_document',
    'Get detailed information about a specific document by its ID. Returns full document metadata including title, content, correspondent, document type, tags, dates, and custom fields.',
    {
      id: z.number().describe('Document ID')
    },
    async ({ id }) => {
      const result = await api.getDocument(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // search_documents - Full-text search
  // ============================================================================
  mcp.tool(
    'search_documents',
    'Search documents using full-text search. Searches document content, title, correspondent, tags, and other metadata. Returns matching documents ranked by relevance.',
    {
      query: z.string().describe('Search query (supports full-text search syntax)'),
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 25)'),
      ordering: z.string().optional().describe('Sort order (e.g., "-score", "-created")')
    },
    async (args) => {
      const result = await api.searchDocuments(args.query, {
        page: args.page,
        pageSize: args.pageSize,
        ordering: args.ordering
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // list_documents_by_tag - List documents with a specific tag
  // ============================================================================
  mcp.tool(
    'list_documents_by_tag',
    'List all documents that have a specific tag. Useful for browsing documents by category.',
    {
      tagId: z.number().describe('Tag ID to filter by'),
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 25)')
    },
    async ({ tagId, page, pageSize }) => {
      const result = await api.listDocumentsByTag(tagId, { page, pageSize });
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // download_document - Download document file
  // ============================================================================
  mcp.tool(
    'download_document',
    'Download a document file. Returns the file content. Can download either the archived (processed) version or the original uploaded file.',
    {
      id: z.number().describe('Document ID'),
      original: z.boolean().optional().describe('Download original file instead of archived version (default: false)')
    },
    async ({ id, original }) => {
      const response = await api.downloadDocument(id, { original });

      // Get the filename from content-disposition header or use a default
      const contentDisposition = response.headers.get('content-disposition');
      let filename = `document_${id}`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (match) {
          filename = match[1].replace(/['"]/g, '');
        }
      }

      // Convert response to base64
      const buffer = await response.arrayBuffer();
      const base64 = Buffer.from(buffer).toString('base64');
      const contentType = response.headers.get('content-type') || 'application/octet-stream';

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            filename,
            contentType,
            size: buffer.byteLength,
            data: base64
          }, null, 2)
        }]
      };
    }
  );

  // ============================================================================
  // post_document - Upload a new document
  // ============================================================================
  mcp.tool(
    'post_document',
    'Upload a new document to Paperless-NGX. The document will be processed by the consumption pipeline (OCR, classification, etc.).',
    {
      filename: z.string().describe('Filename for the document'),
      content: z.string().describe('Base64-encoded file content'),
      title: z.string().optional().describe('Document title (auto-generated from filename if not provided)'),
      correspondent: z.number().optional().describe('Correspondent ID to assign'),
      documentType: z.number().optional().describe('Document type ID to assign'),
      tags: z.array(z.number()).optional().describe('Tag IDs to assign'),
      created: z.string().optional().describe('Document creation date (ISO 8601 format)'),
      archiveSerialNumber: z.number().optional().describe('Archive serial number (ASN)')
    },
    async (args) => {
      const fileBuffer = Buffer.from(args.content, 'base64');
      const result = await api.postDocument(
        { content: fileBuffer, filename: args.filename },
        {
          title: args.title,
          correspondent: args.correspondent,
          documentType: args.documentType,
          tags: args.tags,
          created: args.created,
          archiveSerialNumber: args.archiveSerialNumber
        }
      );
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // update_document - Update document metadata
  // ============================================================================
  mcp.tool(
    'update_document',
    'Update metadata for an existing document. Can update title, correspondent, document type, tags, storage path, and custom fields.',
    {
      id: z.number().describe('Document ID'),
      title: z.string().optional().describe('New document title'),
      correspondent: z.number().nullable().optional().describe('Correspondent ID (null to remove)'),
      documentType: z.number().nullable().optional().describe('Document type ID (null to remove)'),
      storagePath: z.number().nullable().optional().describe('Storage path ID (null to remove)'),
      tags: z.array(z.number()).optional().describe('Complete list of tag IDs (replaces existing tags)'),
      archiveSerialNumber: z.number().nullable().optional().describe('Archive serial number'),
      created: z.string().optional().describe('Document creation date (ISO 8601)'),
      customFields: z.array(z.object({
        field: z.number(),
        value: z.any()
      })).optional().describe('Custom field values')
    },
    async ({ id, ...updates }) => {
      const result = await api.updateDocument(id, updates);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // delete_document - Delete a document
  // ============================================================================
  mcp.tool(
    'delete_document',
    'Permanently delete a document from Paperless-NGX. This action cannot be undone.',
    {
      id: z.number().describe('Document ID to delete')
    },
    async ({ id }) => {
      await api.deleteDocument(id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true, message: `Document ${id} deleted` }) }]
      };
    }
  );

  // ============================================================================
  // get_document_suggestions - Get AI suggestions for a document
  // ============================================================================
  mcp.tool(
    'get_document_suggestions',
    'Get AI-generated suggestions for document metadata including recommended correspondent, document type, tags, and dates. Useful for auto-classification.',
    {
      id: z.number().describe('Document ID')
    },
    async ({ id }) => {
      const result = await api.getDocumentSuggestions(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_document_metadata - Get file metadata
  // ============================================================================
  mcp.tool(
    'get_document_metadata',
    'Get file metadata for a document including checksum, original filename, file size, MIME type, and archive information.',
    {
      id: z.number().describe('Document ID')
    },
    async ({ id }) => {
      const result = await api.getDocumentMetadata(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_document_notes - Get notes on a document
  // ============================================================================
  mcp.tool(
    'get_document_notes',
    'Get all notes attached to a document. Notes can be used for annotations, comments, or additional context.',
    {
      id: z.number().describe('Document ID')
    },
    async ({ id }) => {
      const result = await api.getDocumentNotes(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // add_document_note - Add a note to a document
  // ============================================================================
  mcp.tool(
    'add_document_note',
    'Add a note to a document. Notes can be used for annotations, comments, reminders, or additional context.',
    {
      id: z.number().describe('Document ID'),
      note: z.string().describe('Note content')
    },
    async ({ id, note }) => {
      const result = await api.addDocumentNote(id, note);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_document_history - Get audit history
  // ============================================================================
  mcp.tool(
    'get_document_history',
    'Get the audit log / history for a document showing all changes and events.',
    {
      id: z.number().describe('Document ID')
    },
    async ({ id }) => {
      const result = await api.getDocumentHistory(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // bulk_edit_documents - Bulk operations on multiple documents
  // ============================================================================
  mcp.tool(
    'bulk_edit_documents',
    'Perform bulk operations on multiple documents at once. Supports setting/removing tags, correspondent, document type, and more.',
    {
      documents: z.array(z.number()).describe('Array of document IDs to modify'),
      method: z.enum([
        'set_correspondent',
        'set_document_type',
        'set_storage_path',
        'add_tag',
        'remove_tag',
        'modify_tags',
        'delete',
        'reprocess',
        'set_permissions',
        'merge',
        'split',
        'rotate',
        'redo_ocr'
      ]).describe('Bulk operation method'),
      parameters: z.record(z.any()).describe('Method-specific parameters (e.g., {correspondent: 1} for set_correspondent, {tag: 5} for add_tag)')
    },
    async ({ documents, method, parameters }) => {
      const result = await api.bulkEditDocuments({ documents, method, parameters });
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );
}

export default registerDocumentTools;
