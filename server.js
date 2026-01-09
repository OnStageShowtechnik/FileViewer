const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const { marked } = require('marked');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Configurable content folder - can be absolute or relative path
const CONTENT_FOLDER = process.env.CONTENT_FOLDER || './content';
const contentPath = path.isAbsolute(CONTENT_FOLDER)
  ? CONTENT_FOLDER
  : path.join(__dirname, CONTENT_FOLDER);

// Store SSE clients for auto-refresh
const clients = new Set();

// Debounce file change notifications
let changeTimeout = null;
const DEBOUNCE_MS = 500;

// Setup file watcher
function setupFileWatcher() {
  try {
    // Watch content folder recursively
    const watcher = fsSync.watch(contentPath, { recursive: true }, (eventType, filename) => {
      // Debounce rapid changes
      if (changeTimeout) {
        clearTimeout(changeTimeout);
      }

      changeTimeout = setTimeout(() => {
        console.log(`File change detected: ${eventType} - ${filename}`);
        // Notify all connected clients
        clients.forEach(client => {
          client.write(`data: ${JSON.stringify({ type: 'change', event: eventType, file: filename })}\n\n`);
        });
      }, DEBOUNCE_MS);
    });

    watcher.on('error', (error) => {
      console.error('File watcher error:', error);
    });

    console.log('File watcher active for:', contentPath);
  } catch (error) {
    console.error('Failed to setup file watcher:', error);
  }
}

// Helper function to determine file type
function getFileType(filename) {
  const ext = path.extname(filename).toLowerCase();

  // Image formats
  if (['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp', '.avif', '.bmp'].includes(ext)) {
    return 'image';
  }

  // Video formats
  if (['.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv'].includes(ext)) {
    return 'video';
  }

  // Audio formats
  if (['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac'].includes(ext)) {
    return 'audio';
  }

  // PDF
  if (ext === '.pdf') {
    return 'pdf';
  }

  // Text formats
  if (['.txt', '.log', '.csv', '.json', '.xml', '.yaml', '.yml'].includes(ext)) {
    return 'text';
  }

  // Markdown
  if (['.md', '.markdown'].includes(ext)) {
    return 'markdown';
  }

  // Code files
  if (['.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.c', '.cpp', '.h', '.cs', '.php', '.rb', '.go', '.rs', '.swift', '.kt', '.sh', '.html', '.css', '.scss', '.sql'].includes(ext)) {
    return 'code';
  }

  return 'unknown';
}

// Helper function to get MIME type
function getMimeType(filename) {
  const ext = path.extname(filename).toLowerCase();
  const mimeTypes = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.bmp': 'image/bmp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.ogg': 'video/ogg',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.flac': 'audio/flac',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.log': 'text/plain',
    '.csv': 'text/csv',
    '.json': 'application/json',
    '.xml': 'application/xml',
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.md': 'text/markdown'
  };

  return mimeTypes[ext] || 'application/octet-stream';
}

// Serve static files from public folder
app.use(express.static(path.join(__dirname, 'public')));

// SSE endpoint for file changes
app.get('/api/watch', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Send initial connection message
  res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);

  // Add client to set
  clients.add(res);
  console.log(`Client connected. Total clients: ${clients.size}`);

  // Remove client on disconnect
  req.on('close', () => {
    clients.delete(res);
    console.log(`Client disconnected. Total clients: ${clients.size}`);
  });
});

// API endpoint to get folder contents
app.get('/api/browse', async (req, res) => {
  try {
    const relativePath = req.query.path || '';
    const fullPath = path.join(contentPath, relativePath);

    // Security check: ensure the path is within content folder
    const resolvedPath = path.resolve(fullPath);
    const resolvedContentPath = path.resolve(contentPath);

    if (!resolvedPath.startsWith(resolvedContentPath)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const stats = await fs.stat(resolvedPath);

    if (!stats.isDirectory()) {
      return res.status(400).json({ error: 'Not a directory' });
    }

    const items = await fs.readdir(resolvedPath, { withFileTypes: true });

    const contents = await Promise.all(items.map(async (item) => {
      const itemPath = path.join(resolvedPath, item.name);
      const itemStats = await fs.stat(itemPath);
      const fileType = item.isDirectory() ? 'directory' : getFileType(item.name);

      return {
        name: item.name,
        isDirectory: item.isDirectory(),
        fileType: fileType,
        isPdf: fileType === 'pdf',
        size: itemStats.size,
        modified: itemStats.mtime
      };
    }));

    // Sort: directories first, then files, alphabetically
    contents.sort((a, b) => {
      if (a.isDirectory && !b.isDirectory) return -1;
      if (!a.isDirectory && b.isDirectory) return 1;
      return a.name.localeCompare(b.name);
    });

    res.json({
      currentPath: relativePath,
      items: contents
    });

  } catch (error) {
    console.error('Browse error:', error);
    res.status(500).json({ error: 'Failed to read directory' });
  }
});

// Serve PDF files
app.get('/api/file/*', async (req, res) => {
  try {
    const relativePath = req.params[0];
    const fullPath = path.join(contentPath, relativePath);

    // Security check
    const resolvedPath = path.resolve(fullPath);
    const resolvedContentPath = path.resolve(contentPath);

    if (!resolvedPath.startsWith(resolvedContentPath)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const stats = await fs.stat(resolvedPath);

    if (stats.isDirectory()) {
      return res.status(400).json({ error: 'Cannot serve directory' });
    }

    // Set appropriate content type
    const mimeType = getMimeType(relativePath);
    res.setHeader('Content-Type', mimeType);

    // Set disposition for certain file types
    if (relativePath.toLowerCase().endsWith('.pdf')) {
      res.setHeader('Content-Disposition', `inline; filename="${path.basename(relativePath)}"`);
    }

    res.sendFile(resolvedPath);

  } catch (error) {
    console.error('File error:', error);
    res.status(404).json({ error: 'File not found' });
  }
});

// Render Markdown files as HTML
app.get('/api/markdown/*', async (req, res) => {
  try {
    const relativePath = req.params[0];
    const fullPath = path.join(contentPath, relativePath);

    // Security check
    const resolvedPath = path.resolve(fullPath);
    const resolvedContentPath = path.resolve(contentPath);

    if (!resolvedPath.startsWith(resolvedContentPath)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Read markdown file
    const markdownContent = await fs.readFile(resolvedPath, 'utf-8');

    // Convert to HTML
    const htmlContent = marked(markdownContent);

    // Send as JSON so frontend can display it
    res.json({ html: htmlContent, filename: path.basename(relativePath) });

  } catch (error) {
    console.error('Markdown error:', error);
    res.status(404).json({ error: 'File not found' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`\n📂 FileViewer running at http://localhost:${PORT}`);
  console.log(`📁 Serving content from: ${contentPath}`);
  console.log(`🔄 Auto-refresh enabled\n`);

  // Setup file watcher after server starts
  setupFileWatcher();
});
