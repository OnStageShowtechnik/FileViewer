// DOM Elements
const fileList = document.getElementById('fileList');
const breadcrumb = document.getElementById('breadcrumb');
const mediaViewer = document.getElementById('mediaViewer');
const mediaContent = document.getElementById('mediaContent');
const mediaTitle = document.getElementById('mediaTitle');
const closeMedia = document.getElementById('closeMedia');
const backBtn = document.getElementById('backBtn');
const mediaBackBtn = document.getElementById('mediaBackBtn');
const logoLink = document.getElementById('logoLink');

// Current path state
let currentPath = '';
let pathHistory = [];

// SVG Icons
const icons = {
  folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>`,
  pdf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
    <line x1="16" y1="13" x2="8" y2="13"/>
    <line x1="16" y1="17" x2="8" y2="17"/>
  </svg>`,
  image: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
    <circle cx="8.5" cy="8.5" r="1.5"/>
    <polyline points="21 15 16 10 5 21"/>
  </svg>`,
  video: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <polygon points="23 7 16 12 23 17 23 7"/>
    <rect x="2" y="5" width="14" height="14" rx="2" ry="2"/>
  </svg>`,
  audio: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M9 18V5l12-2v13"/>
    <circle cx="6" cy="18" r="3"/>
    <circle cx="18" cy="16" r="3"/>
  </svg>`,
  text: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
    <line x1="16" y1="13" x2="8" y2="13"/>
    <line x1="16" y1="17" x2="8" y2="17"/>
    <line x1="10" y1="9" x2="8" y2="9"/>
  </svg>`,
  markdown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
    <path d="M10 13l2 2 2-2M10 17l2-2 2 2"/>
  </svg>`,
  code: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <polyline points="16 18 22 12 16 6"/>
    <polyline points="8 6 2 12 8 18"/>
  </svg>`,
  file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
  </svg>`,
  empty: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>`
};

// Format file size
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// Format date
function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('de-CH', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

// Update back button state
function updateBackButton() {
  backBtn.disabled = currentPath === '';
}

// Get parent path
function getParentPath(path) {
  if (!path) return '';
  const parts = path.split('/').filter(Boolean);
  parts.pop();
  return parts.join('/');
}

// Render breadcrumb navigation
function renderBreadcrumb(path) {
  const parts = path.split('/').filter(Boolean);
  let html = '<a href="#" data-path="">Root</a>';

  let currentBreadcrumbPath = '';
  parts.forEach((part, index) => {
    currentBreadcrumbPath += (index > 0 ? '/' : '') + part;
    html += `<span class="sep">/</span><a href="#" data-path="${currentBreadcrumbPath}">${part}</a>`;
  });

  breadcrumb.innerHTML = html;

  // Add click handlers
  breadcrumb.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(link.dataset.path);
    });
  });
}

// Render file list
function renderFiles(items) {
  if (items.length === 0) {
    fileList.innerHTML = `
      <div class="empty-state">
        ${icons.empty}
        <p>Dieser Ordner ist leer</p>
      </div>
    `;
    return;
  }

  fileList.innerHTML = items.map(item => {
    const fileType = item.fileType || 'file';
    const iconType = item.isDirectory ? 'folder' : (icons[fileType] ? fileType : 'file');
    const iconClass = item.isDirectory ? 'folder' : fileType;
    const meta = item.isDirectory
      ? 'Ordner'
      : `${formatSize(item.size)} · ${formatDate(item.modified)}`;

    // Check if file can be opened
    const canOpen = item.isDirectory || ['pdf', 'image', 'video', 'audio', 'text', 'markdown', 'code'].includes(fileType);
    const itemClass = canOpen ? 'file-item' : 'file-item disabled';

    return `
      <div class="${itemClass}" data-path="${currentPath ? currentPath + '/' : ''}${item.name}" data-is-dir="${item.isDirectory}" data-file-type="${fileType}">
        <div class="file-icon ${iconClass}">
          ${icons[iconType]}
        </div>
        <div class="file-info">
          <div class="file-name" title="${item.name}">${item.name}</div>
          <div class="file-meta">${meta}</div>
        </div>
      </div>
    `;
  }).join('');

  // Add click handlers
  fileList.querySelectorAll('.file-item:not(.disabled)').forEach(item => {
    item.addEventListener('click', () => {
      const path = item.dataset.path;
      const isDir = item.dataset.isDir === 'true';
      const fileType = item.dataset.fileType;

      if (isDir) {
        navigateTo(path);
      } else {
        openFile(path, fileType);
      }
    });
  });
}

// Show loading state
function showLoading() {
  fileList.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
    </div>
  `;
}

// Navigate to a path
async function navigateTo(path, skipHistory = false) {
  if (!skipHistory && currentPath !== path) {
    pathHistory.push(currentPath);
  }

  currentPath = path;
  showLoading();
  renderBreadcrumb(path);
  updateBackButton();

  try {
    const response = await fetch(`/api/browse?path=${encodeURIComponent(path)}`);
    if (!response.ok) throw new Error('Failed to load directory');

    const data = await response.json();
    renderFiles(data.items);

    // Update URL without reload
    history.pushState({ path }, '', `#${path}`);
  } catch (error) {
    console.error('Navigation error:', error);
    fileList.innerHTML = `
      <div class="empty-state">
        <p>Fehler beim Laden des Ordners</p>
      </div>
    `;
  }
}

// Go back one level
function goBack() {
  const parentPath = getParentPath(currentPath);
  navigateTo(parentPath);
}

// Open file viewer based on file type
async function openFile(path, fileType) {
  const filename = path.split('/').pop();
  mediaTitle.textContent = filename;
  mediaViewer.classList.add('active');
  document.body.style.overflow = 'hidden';

  // Clear previous content
  mediaContent.innerHTML = '<div class="loading"><div class="spinner"></div></div>';

  try {
    switch (fileType) {
      case 'pdf':
        mediaContent.innerHTML = `<iframe class="media-frame" src="/api/file/${encodeURIComponent(path)}"></iframe>`;
        break;

      case 'image':
        mediaContent.innerHTML = `<div class="image-container"><img src="/api/file/${encodeURIComponent(path)}" alt="${filename}"></div>`;
        break;

      case 'video':
        mediaContent.innerHTML = `
          <div class="video-container">
            <video controls autoplay>
              <source src="/api/file/${encodeURIComponent(path)}">
              Ihr Browser unterstützt dieses Videoformat nicht.
            </video>
          </div>
        `;
        break;

      case 'audio':
        mediaContent.innerHTML = `
          <div class="audio-container">
            <audio controls autoplay>
              <source src="/api/file/${encodeURIComponent(path)}">
              Ihr Browser unterstützt dieses Audioformat nicht.
            </audio>
            <div class="audio-info">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M9 18V5l12-2v13"/>
                <circle cx="6" cy="18" r="3"/>
                <circle cx="18" cy="16" r="3"/>
              </svg>
              <p>${filename}</p>
            </div>
          </div>
        `;
        break;

      case 'markdown':
        const mdResponse = await fetch(`/api/markdown/${encodeURIComponent(path)}`);
        const mdData = await mdResponse.json();
        mediaContent.innerHTML = `<div class="markdown-container"><div class="markdown-content">${mdData.html}</div></div>`;
        break;

      case 'text':
      case 'code':
        const textResponse = await fetch(`/api/file/${encodeURIComponent(path)}`);
        const textContent = await textResponse.text();
        const escapedText = textContent.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        mediaContent.innerHTML = `<div class="text-container"><pre><code>${escapedText}</code></pre></div>`;
        break;

      default:
        mediaContent.innerHTML = `<div class="error-container"><p>Dieser Dateityp kann nicht angezeigt werden.</p></div>`;
    }
  } catch (error) {
    console.error('Error opening file:', error);
    mediaContent.innerHTML = `<div class="error-container"><p>Fehler beim Laden der Datei.</p></div>`;
  }
}

// Close media viewer
function closeMediaViewer() {
  mediaViewer.classList.remove('active');
  mediaContent.innerHTML = '';
  document.body.style.overflow = '';
}

// Setup Server-Sent Events for auto-refresh
function setupAutoRefresh() {
  const eventSource = new EventSource('/api/watch');

  eventSource.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === 'change') {
      console.log('File change detected, refreshing...');
      // Refresh current directory without adding to history
      navigateTo(currentPath, true);
    }
  };

  eventSource.onerror = () => {
    console.log('SSE connection lost, reconnecting...');
    eventSource.close();
    // Reconnect after 3 seconds
    setTimeout(setupAutoRefresh, 3000);
  };
}

// Event listeners
closeMedia.addEventListener('click', closeMediaViewer);
mediaBackBtn.addEventListener('click', closeMediaViewer);
backBtn.addEventListener('click', goBack);

// Logo click - go to root
logoLink.addEventListener('click', (e) => {
  e.preventDefault();
  navigateTo('');
});

// Close media viewer on escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && mediaViewer.classList.contains('active')) {
    closeMediaViewer();
  }
});

// Handle browser back/forward
window.addEventListener('popstate', (e) => {
  const path = e.state?.path || '';
  navigateTo(path, true);
});

// Initial load
const initialPath = window.location.hash.slice(1);
navigateTo(initialPath);

// Setup auto-refresh
setupAutoRefresh();
