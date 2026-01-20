/**
 * Paperless-NGX API Client
 * Comprehensive API client for Paperless-NGX document management
 */

export class PaperlessAPI {
  constructor(baseUrl, token) {
    // Remove trailing slash
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.token = token;
  }

  /**
   * Make an authenticated request to the Paperless-NGX API
   */
  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}/api${endpoint}`;
    const headers = {
      'Authorization': `Token ${this.token}`,
      'Content-Type': 'application/json',
      ...options.headers
    };

    // Remove Content-Type for FormData
    if (options.body instanceof FormData) {
      delete headers['Content-Type'];
    }

    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.detail || errorJson.error || JSON.stringify(errorJson);
      } catch {
        errorMessage = errorText || response.statusText;
      }
      throw new Error(`Paperless API error (${response.status}): ${errorMessage}`);
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return null;
    }

    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return response.json();
    }

    return response;
  }

  /**
   * Build query string from parameters
   */
  buildQueryString(params) {
    const filtered = Object.entries(params)
      .filter(([_, v]) => v !== undefined && v !== null)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
    return filtered.length ? `?${filtered.join('&')}` : '';
  }

  // ============================================================================
  // DOCUMENTS
  // ============================================================================

  /**
   * List all documents with optional filtering and pagination
   */
  async listDocuments({ page = 1, pageSize = 25, ordering, query, tags, correspondent, documentType, storagePath, isInInbox, hasAnyTag } = {}) {
    const params = {
      page,
      page_size: pageSize,
      ordering,
      query,
      tags__id__in: tags?.join(','),
      correspondent__id: correspondent,
      document_type__id: documentType,
      storage_path__id: storagePath,
      is_in_inbox: isInInbox,
      is_tagged: hasAnyTag
    };
    return this.request(`/documents/${this.buildQueryString(params)}`);
  }

  /**
   * Get a document by ID
   */
  async getDocument(id) {
    return this.request(`/documents/${id}/`);
  }

  /**
   * Search documents with full-text query
   */
  async searchDocuments(query, { page = 1, pageSize = 25, ordering } = {}) {
    const params = {
      query,
      page,
      page_size: pageSize,
      ordering
    };
    return this.request(`/documents/${this.buildQueryString(params)}`);
  }

  /**
   * List documents by tag
   */
  async listDocumentsByTag(tagId, { page = 1, pageSize = 25 } = {}) {
    const params = {
      tags__id__in: tagId,
      page,
      page_size: pageSize
    };
    return this.request(`/documents/${this.buildQueryString(params)}`);
  }

  /**
   * Create/Upload a new document
   */
  async postDocument(file, { title, correspondent, documentType, tags, created, archiveSerialNumber, customFields } = {}) {
    const formData = new FormData();

    // File can be a Buffer with filename or a Blob
    if (Buffer.isBuffer(file.content)) {
      formData.append('document', new Blob([file.content]), file.filename);
    } else {
      formData.append('document', file);
    }

    if (title) formData.append('title', title);
    if (correspondent) formData.append('correspondent', correspondent.toString());
    if (documentType) formData.append('document_type', documentType.toString());
    if (tags && tags.length) {
      tags.forEach(tag => formData.append('tags', tag.toString()));
    }
    if (created) formData.append('created', created);
    if (archiveSerialNumber) formData.append('archive_serial_number', archiveSerialNumber.toString());
    if (customFields) {
      formData.append('custom_fields', JSON.stringify(customFields));
    }

    return this.request('/documents/post_document/', {
      method: 'POST',
      body: formData
    });
  }

  /**
   * Update document metadata
   */
  async updateDocument(id, updates) {
    // Map friendly names to API field names
    const payload = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.content !== undefined) payload.content = updates.content;
    if (updates.correspondent !== undefined) payload.correspondent = updates.correspondent;
    if (updates.documentType !== undefined) payload.document_type = updates.documentType;
    if (updates.storagePath !== undefined) payload.storage_path = updates.storagePath;
    if (updates.tags !== undefined) payload.tags = updates.tags;
    if (updates.archiveSerialNumber !== undefined) payload.archive_serial_number = updates.archiveSerialNumber;
    if (updates.created !== undefined) payload.created = updates.created;
    if (updates.customFields !== undefined) payload.custom_fields = updates.customFields;

    return this.request(`/documents/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Delete a document
   */
  async deleteDocument(id) {
    return this.request(`/documents/${id}/`, {
      method: 'DELETE'
    });
  }

  /**
   * Download document file (original or archived)
   */
  async downloadDocument(id, { original = false } = {}) {
    const endpoint = original
      ? `/documents/${id}/download/?original=true`
      : `/documents/${id}/download/`;

    const response = await this.request(endpoint);

    // Return the raw response for file handling
    return response;
  }

  /**
   * Get AI-generated suggestions for a document
   */
  async getDocumentSuggestions(id) {
    return this.request(`/documents/${id}/suggestions/`);
  }

  /**
   * Get document metadata (checksum, file info, etc.)
   */
  async getDocumentMetadata(id) {
    return this.request(`/documents/${id}/metadata/`);
  }

  /**
   * Get document preview/thumbnail
   */
  async getDocumentPreview(id) {
    return this.request(`/documents/${id}/preview/`);
  }

  /**
   * Get document notes
   */
  async getDocumentNotes(id) {
    return this.request(`/documents/${id}/notes/`);
  }

  /**
   * Add a note to a document
   */
  async addDocumentNote(id, note) {
    return this.request(`/documents/${id}/notes/`, {
      method: 'POST',
      body: JSON.stringify({ note })
    });
  }

  /**
   * Delete a note from a document
   */
  async deleteDocumentNote(documentId, noteId) {
    return this.request(`/documents/${documentId}/notes/?id=${noteId}`, {
      method: 'DELETE'
    });
  }

  /**
   * Get document audit log / history
   */
  async getDocumentHistory(id) {
    return this.request(`/logs/?document=${id}`);
  }

  /**
   * Bulk edit multiple documents
   */
  async bulkEditDocuments({ documents, method, parameters }) {
    return this.request('/documents/bulk_edit/', {
      method: 'POST',
      body: JSON.stringify({
        documents,
        method,
        parameters
      })
    });
  }

  // ============================================================================
  // TAGS
  // ============================================================================

  /**
   * List all tags
   */
  async listTags({ page = 1, pageSize = 100, ordering = 'name' } = {}) {
    const params = { page, page_size: pageSize, ordering };
    return this.request(`/tags/${this.buildQueryString(params)}`);
  }

  /**
   * Get a tag by ID
   */
  async getTag(id) {
    return this.request(`/tags/${id}/`);
  }

  /**
   * Create a new tag
   */
  async createTag({ name, color, match, matchingAlgorithm, isInsensitive, isInboxTag }) {
    const payload = {
      name,
      color,
      match,
      matching_algorithm: matchingAlgorithm,
      is_insensitive: isInsensitive,
      is_inbox_tag: isInboxTag
    };
    // Remove undefined values
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    return this.request('/tags/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Update a tag
   */
  async updateTag(id, updates) {
    const payload = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.color !== undefined) payload.color = updates.color;
    if (updates.match !== undefined) payload.match = updates.match;
    if (updates.matchingAlgorithm !== undefined) payload.matching_algorithm = updates.matchingAlgorithm;
    if (updates.isInsensitive !== undefined) payload.is_insensitive = updates.isInsensitive;
    if (updates.isInboxTag !== undefined) payload.is_inbox_tag = updates.isInboxTag;

    return this.request(`/tags/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Delete a tag
   */
  async deleteTag(id) {
    return this.request(`/tags/${id}/`, {
      method: 'DELETE'
    });
  }

  // ============================================================================
  // CORRESPONDENTS
  // ============================================================================

  /**
   * List all correspondents
   */
  async listCorrespondents({ page = 1, pageSize = 100, ordering = 'name' } = {}) {
    const params = { page, page_size: pageSize, ordering };
    return this.request(`/correspondents/${this.buildQueryString(params)}`);
  }

  /**
   * Get a correspondent by ID
   */
  async getCorrespondent(id) {
    return this.request(`/correspondents/${id}/`);
  }

  /**
   * Create a new correspondent
   */
  async createCorrespondent({ name, match, matchingAlgorithm, isInsensitive }) {
    const payload = {
      name,
      match,
      matching_algorithm: matchingAlgorithm,
      is_insensitive: isInsensitive
    };
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    return this.request('/correspondents/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Update a correspondent
   */
  async updateCorrespondent(id, updates) {
    const payload = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.match !== undefined) payload.match = updates.match;
    if (updates.matchingAlgorithm !== undefined) payload.matching_algorithm = updates.matchingAlgorithm;
    if (updates.isInsensitive !== undefined) payload.is_insensitive = updates.isInsensitive;

    return this.request(`/correspondents/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Delete a correspondent
   */
  async deleteCorrespondent(id) {
    return this.request(`/correspondents/${id}/`, {
      method: 'DELETE'
    });
  }

  // ============================================================================
  // DOCUMENT TYPES
  // ============================================================================

  /**
   * List all document types
   */
  async listDocumentTypes({ page = 1, pageSize = 100, ordering = 'name' } = {}) {
    const params = { page, page_size: pageSize, ordering };
    return this.request(`/document_types/${this.buildQueryString(params)}`);
  }

  /**
   * Get a document type by ID
   */
  async getDocumentType(id) {
    return this.request(`/document_types/${id}/`);
  }

  /**
   * Create a new document type
   */
  async createDocumentType({ name, match, matchingAlgorithm, isInsensitive }) {
    const payload = {
      name,
      match,
      matching_algorithm: matchingAlgorithm,
      is_insensitive: isInsensitive
    };
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    return this.request('/document_types/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Update a document type
   */
  async updateDocumentType(id, updates) {
    const payload = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.match !== undefined) payload.match = updates.match;
    if (updates.matchingAlgorithm !== undefined) payload.matching_algorithm = updates.matchingAlgorithm;
    if (updates.isInsensitive !== undefined) payload.is_insensitive = updates.isInsensitive;

    return this.request(`/document_types/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Delete a document type
   */
  async deleteDocumentType(id) {
    return this.request(`/document_types/${id}/`, {
      method: 'DELETE'
    });
  }

  // ============================================================================
  // STORAGE PATHS
  // ============================================================================

  /**
   * List all storage paths
   */
  async listStoragePaths({ page = 1, pageSize = 100, ordering = 'name' } = {}) {
    const params = { page, page_size: pageSize, ordering };
    return this.request(`/storage_paths/${this.buildQueryString(params)}`);
  }

  /**
   * Get a storage path by ID
   */
  async getStoragePath(id) {
    return this.request(`/storage_paths/${id}/`);
  }

  /**
   * Create a new storage path
   */
  async createStoragePath({ name, path, match, matchingAlgorithm, isInsensitive }) {
    const payload = {
      name,
      path,
      match,
      matching_algorithm: matchingAlgorithm,
      is_insensitive: isInsensitive
    };
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    return this.request('/storage_paths/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Update a storage path
   */
  async updateStoragePath(id, updates) {
    const payload = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.path !== undefined) payload.path = updates.path;
    if (updates.match !== undefined) payload.match = updates.match;
    if (updates.matchingAlgorithm !== undefined) payload.matching_algorithm = updates.matchingAlgorithm;
    if (updates.isInsensitive !== undefined) payload.is_insensitive = updates.isInsensitive;

    return this.request(`/storage_paths/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Delete a storage path
   */
  async deleteStoragePath(id) {
    return this.request(`/storage_paths/${id}/`, {
      method: 'DELETE'
    });
  }

  // ============================================================================
  // CUSTOM FIELDS
  // ============================================================================

  /**
   * List all custom fields
   */
  async listCustomFields({ page = 1, pageSize = 100 } = {}) {
    const params = { page, page_size: pageSize };
    return this.request(`/custom_fields/${this.buildQueryString(params)}`);
  }

  /**
   * Get a custom field by ID
   */
  async getCustomField(id) {
    return this.request(`/custom_fields/${id}/`);
  }

  /**
   * Create a new custom field
   * @param {string} dataType - One of: string, url, date, boolean, integer, float, monetary, documentlink
   */
  async createCustomField({ name, dataType, extraData }) {
    const payload = {
      name,
      data_type: dataType,
      extra_data: extraData
    };
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    return this.request('/custom_fields/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Update a custom field
   */
  async updateCustomField(id, updates) {
    const payload = {};
    if (updates.name !== undefined) payload.name = updates.name;
    // Note: data_type cannot be changed after creation

    return this.request(`/custom_fields/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Delete a custom field
   */
  async deleteCustomField(id) {
    return this.request(`/custom_fields/${id}/`, {
      method: 'DELETE'
    });
  }

  // ============================================================================
  // SAVED VIEWS
  // ============================================================================

  /**
   * List all saved views
   */
  async listSavedViews({ page = 1, pageSize = 100 } = {}) {
    const params = { page, page_size: pageSize };
    return this.request(`/saved_views/${this.buildQueryString(params)}`);
  }

  /**
   * Get a saved view by ID
   */
  async getSavedView(id) {
    return this.request(`/saved_views/${id}/`);
  }

  /**
   * Create a new saved view
   */
  async createSavedView({ name, showOnDashboard, showInSidebar, sortField, sortReverse, filterRules }) {
    const payload = {
      name,
      show_on_dashboard: showOnDashboard,
      show_in_sidebar: showInSidebar,
      sort_field: sortField,
      sort_reverse: sortReverse,
      filter_rules: filterRules
    };
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    return this.request('/saved_views/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Update a saved view
   */
  async updateSavedView(id, updates) {
    const payload = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.showOnDashboard !== undefined) payload.show_on_dashboard = updates.showOnDashboard;
    if (updates.showInSidebar !== undefined) payload.show_in_sidebar = updates.showInSidebar;
    if (updates.sortField !== undefined) payload.sort_field = updates.sortField;
    if (updates.sortReverse !== undefined) payload.sort_reverse = updates.sortReverse;
    if (updates.filterRules !== undefined) payload.filter_rules = updates.filterRules;

    return this.request(`/saved_views/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Delete a saved view
   */
  async deleteSavedView(id) {
    return this.request(`/saved_views/${id}/`, {
      method: 'DELETE'
    });
  }

  // ============================================================================
  // SHARE LINKS
  // ============================================================================

  /**
   * List all share links
   */
  async listShareLinks({ page = 1, pageSize = 100 } = {}) {
    const params = { page, page_size: pageSize };
    return this.request(`/share_links/${this.buildQueryString(params)}`);
  }

  /**
   * Get a share link by ID
   */
  async getShareLink(id) {
    return this.request(`/share_links/${id}/`);
  }

  /**
   * Create a share link for a document
   */
  async createShareLink({ documentId, expiration, fileVersion }) {
    const payload = {
      document: documentId,
      expiration,
      file_version: fileVersion // 'archive' or 'original'
    };
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    return this.request('/share_links/', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  /**
   * Delete (revoke) a share link
   */
  async deleteShareLink(id) {
    return this.request(`/share_links/${id}/`, {
      method: 'DELETE'
    });
  }

  // ============================================================================
  // SYSTEM
  // ============================================================================

  /**
   * Get system status (check if Paperless is reachable and healthy)
   */
  async getStatus() {
    try {
      // Try to get the API root which returns version info
      const response = await this.request('/');
      return {
        status: 'ok',
        ...response
      };
    } catch (error) {
      return {
        status: 'error',
        error: error.message
      };
    }
  }

  /**
   * Get document statistics
   */
  async getStatistics() {
    return this.request('/statistics/');
  }

  /**
   * Get system logs (requires admin permissions)
   */
  async getLogs({ page = 1, pageSize = 100 } = {}) {
    const params = { page, page_size: pageSize };
    return this.request(`/logs/${this.buildQueryString(params)}`);
  }

  /**
   * Get UI settings
   */
  async getUiSettings() {
    return this.request('/ui_settings/');
  }

  /**
   * Get current user info
   */
  async getCurrentUser() {
    return this.request('/users/me/');
  }

  // ============================================================================
  // TASKS (Background processing)
  // ============================================================================

  /**
   * Get pending tasks
   */
  async getTasks() {
    return this.request('/tasks/');
  }

  /**
   * Acknowledge a completed task
   */
  async acknowledgeTask(taskId) {
    return this.request(`/tasks/?task_id=${taskId}`, {
      method: 'DELETE'
    });
  }
}

export default PaperlessAPI;
