/**
 * Share Link Tools for Paperless-NGX MCP
 * Provides 4 share link-related operations
 */

import { z } from 'zod';

/**
 * Register share link tools with the MCP server
 * @param {import('litemcp').LiteMCP} mcp - The MCP server instance
 * @param {import('../api/PaperlessAPI.js').PaperlessAPI} api - The Paperless API client
 */
export function registerShareLinkTools(mcp, api) {

  // ============================================================================
  // list_share_links - List all share links
  // ============================================================================
  mcp.tool(
    'list_share_links',
    'List all share links in Paperless-NGX. Share links allow sharing documents with external users without requiring authentication.',
    {
      page: z.number().optional().describe('Page number (default: 1)'),
      pageSize: z.number().optional().describe('Results per page (default: 100)')
    },
    async (args) => {
      const result = await api.listShareLinks(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // get_share_link - Get a share link by ID
  // ============================================================================
  mcp.tool(
    'get_share_link',
    'Get detailed information about a specific share link including the document it points to and expiration settings.',
    {
      id: z.number().describe('Share link ID')
    },
    async ({ id }) => {
      const result = await api.getShareLink(id);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // create_share_link - Create a new share link
  // ============================================================================
  mcp.tool(
    'create_share_link',
    'Create a shareable link for a document. The link can be shared with external users who can then download the document without logging in.',
    {
      documentId: z.number().describe('Document ID to share'),
      expiration: z.string().optional().describe('Expiration date/time (ISO 8601 format). Leave empty for no expiration.'),
      fileVersion: z.enum(['archive', 'original']).optional().describe('Which file version to share: "archive" (processed/OCR) or "original" (default: archive)')
    },
    async (args) => {
      const result = await api.createShareLink(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  // ============================================================================
  // delete_share_link - Delete (revoke) a share link
  // ============================================================================
  mcp.tool(
    'delete_share_link',
    'Delete (revoke) a share link. The link will immediately stop working.',
    {
      id: z.number().describe('Share link ID to delete')
    },
    async ({ id }) => {
      await api.deleteShareLink(id);
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true, message: `Share link ${id} deleted` }) }]
      };
    }
  );
}

export default registerShareLinkTools;
