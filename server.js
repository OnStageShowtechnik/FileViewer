const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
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

      return {
        name: item.name,
        isDirectory: item.isDirectory(),
        isPdf: !item.isDirectory() && item.name.toLowerCase().endsWith('.pdf'),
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

    // Set appropriate headers for PDF
    if (relativePath.toLowerCase().endsWith('.pdf')) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${path.basename(relativePath)}"`);
    }

    res.sendFile(resolvedPath);

  } catch (error) {
    console.error('File error:', error);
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
