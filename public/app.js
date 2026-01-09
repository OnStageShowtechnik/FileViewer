// DOM Elements
const fileList = document.getElementById('fileList');
const breadcrumb = document.getElementById('breadcrumb');
const pdfViewer = document.getElementById('pdfViewer');
const pdfFrame = document.getElementById('pdfFrame');
const pdfTitle = document.getElementById('pdfTitle');
const closePdf = document.getElementById('closePdf');
const backBtn = document.getElementById('backBtn');
const pdfBackBtn = document.getElementById('pdfBackBtn');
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
    const iconType = item.isDirectory ? 'folder' : 'pdf';
    const iconClass = item.isDirectory ? 'folder' : 'pdf';
    const meta = item.isDirectory
      ? 'Ordner'
      : `${formatSize(item.size)} · ${formatDate(item.modified)}`;

    return `
      <div class="file-item" data-path="${currentPath ? currentPath + '/' : ''}${item.name}" data-is-dir="${item.isDirectory}" data-is-pdf="${item.isPdf}">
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
  fileList.querySelectorAll('.file-item').forEach(item => {
    item.addEventListener('click', () => {
      const path = item.dataset.path;
      const isDir = item.dataset.isDir === 'true';
      const isPdf = item.dataset.isPdf === 'true';

      if (isDir) {
        navigateTo(path);
      } else if (isPdf) {
        openPdf(path);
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

// Open PDF viewer
function openPdf(path) {
  const filename = path.split('/').pop();
  pdfTitle.textContent = filename;
  pdfFrame.src = `/api/file/${encodeURIComponent(path)}`;
  pdfViewer.classList.add('active');
  document.body.style.overflow = 'hidden';
}

// Close PDF viewer
function closePdfViewer() {
  pdfViewer.classList.remove('active');
  pdfFrame.src = '';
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
closePdf.addEventListener('click', closePdfViewer);
pdfBackBtn.addEventListener('click', closePdfViewer);
backBtn.addEventListener('click', goBack);

// Logo click - go to root
logoLink.addEventListener('click', (e) => {
  e.preventDefault();
  navigateTo('');
});

// Close PDF on escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && pdfViewer.classList.contains('active')) {
    closePdfViewer();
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
