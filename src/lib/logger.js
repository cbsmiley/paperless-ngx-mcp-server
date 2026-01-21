/**
 * Ring Buffer Logger Module
 * Captures console output and stores in a ring buffer for web UI display
 */

const LOG_BUFFER_SIZE = parseInt(process.env.LOG_BUFFER_SIZE, 10) || 1000;

// Log storage
const logs = [];
let nextId = 1;

// SSE subscribers for real-time updates
const subscribers = new Set();

// Original console methods
const originalConsole = {
  log: console.log,
  warn: console.warn,
  error: console.error
};

/**
 * Parse prefix from log message (e.g., "[MCP] message" -> "MCP")
 */
function parsePrefix(message) {
  if (typeof message !== 'string') {
    return { prefix: 'Server', cleanMessage: String(message) };
  }

  const match = message.match(/^\[([^\]]+)\]\s*/);
  if (match) {
    return {
      prefix: match[1],
      cleanMessage: message.slice(match[0].length)
    };
  }

  return { prefix: 'Server', cleanMessage: message };
}

/**
 * Format arguments into a single message string
 */
function formatArgs(args) {
  return args.map(arg => {
    if (typeof arg === 'object') {
      try {
        return JSON.stringify(arg, null, 2);
      } catch {
        return String(arg);
      }
    }
    return String(arg);
  }).join(' ');
}

/**
 * Add a log entry to the buffer
 */
function addLog(level, args) {
  const message = formatArgs(args);
  const { prefix, cleanMessage } = parsePrefix(message);

  const entry = {
    id: nextId++,
    timestamp: new Date().toISOString(),
    level,
    prefix,
    message: cleanMessage
  };

  // Add to buffer
  logs.push(entry);

  // Trim buffer if needed
  while (logs.length > LOG_BUFFER_SIZE) {
    logs.shift();
  }

  // Notify subscribers
  for (const subscriber of subscribers) {
    try {
      subscriber(entry);
    } catch {
      // Remove failed subscribers
      subscribers.delete(subscriber);
    }
  }

  return entry;
}

/**
 * Install logger by wrapping console methods
 */
export function install() {
  console.log = function(...args) {
    addLog('info', args);
    originalConsole.log.apply(console, args);
  };

  console.warn = function(...args) {
    addLog('warn', args);
    originalConsole.warn.apply(console, args);
  };

  console.error = function(...args) {
    addLog('error', args);
    originalConsole.error.apply(console, args);
  };
}

/**
 * Get logs with optional filtering
 * @param {Object} options - Filter options
 * @param {string} options.level - Filter by level (info, warn, error)
 * @param {string} options.prefix - Filter by prefix
 * @param {number} options.since - Return logs with id > since
 * @param {number} options.limit - Maximum number of logs to return
 */
export function getLogs(options = {}) {
  const { level, prefix, since, limit } = options;

  let filtered = logs;

  if (level && level !== 'all') {
    filtered = filtered.filter(log => log.level === level);
  }

  if (prefix && prefix !== 'all') {
    filtered = filtered.filter(log => log.prefix === prefix);
  }

  if (since) {
    filtered = filtered.filter(log => log.id > since);
  }

  if (limit && limit > 0) {
    filtered = filtered.slice(-limit);
  }

  return filtered;
}

/**
 * Clear all logs
 */
export function clearLogs() {
  logs.length = 0;
}

/**
 * Subscribe to new log entries
 * @param {Function} callback - Function to call with new log entries
 * @returns {Function} Unsubscribe function
 */
export function subscribe(callback) {
  subscribers.add(callback);
  return () => subscribers.delete(callback);
}

/**
 * Get unique prefixes from logs
 */
export function getPrefixes() {
  const prefixes = new Set();
  for (const log of logs) {
    prefixes.add(log.prefix);
  }
  return Array.from(prefixes).sort();
}

/**
 * Get log count
 */
export function getCount() {
  return logs.length;
}

/**
 * Get the last log ID (for polling)
 */
export function getLastId() {
  if (logs.length === 0) return 0;
  return logs[logs.length - 1].id;
}
