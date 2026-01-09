# Display Folder PDF

A simple and lightweight web application for browsing folders and viewing PDF files with automatic refresh capabilities.

## Features

- Browse folders and navigate through directory structures
- View PDF files directly in the browser
- Automatic page refresh when files change (via Server-Sent Events)
- Configurable content folder location
- Security features to prevent directory traversal attacks
- Responsive and clean interface

## Prerequisites

- Node.js (version 14 or higher recommended)
- npm (comes with Node.js)

## Installation

1. Clone or download this repository
2. Install dependencies:

```bash
npm install
```

3. Create a `.env` file in the root directory (see Configuration section)

## Configuration

Create a `.env` file based on the provided `.env.example`:

```env
PORT=3000
CONTENT_FOLDER=./content
```

### Environment Variables

- `PORT`: The port on which the server will run (default: 3000)
- `CONTENT_FOLDER`: Path to the folder containing your PDF files (can be absolute or relative)

## Usage

### Development/Production Mode

Start the server:

```bash
npm start
```

Or use the dev script:

```bash
npm run dev
```

The application will be available at `http://localhost:3000` (or your configured port).

## Project Structure

```
DisplayFolderPDF/
├── content/          # Default folder for PDF files
├── public/           # Static files (HTML, CSS, JS)
├── node_modules/     # Dependencies (not tracked in git)
├── .env              # Environment configuration (not tracked in git)
├── .env.example      # Example environment configuration
├── server.js         # Main Express server
├── package.json      # Project metadata and dependencies
└── README.md         # This file
```

## How It Works

1. **Server**: Express.js server serves the web interface and provides API endpoints
2. **File Browsing**: REST API endpoint (`/api/browse`) lists directory contents
3. **PDF Serving**: Files are served through `/api/file/*` endpoint with security checks
4. **Auto-Refresh**: File system watcher monitors changes and notifies connected clients via SSE

## API Endpoints

- `GET /` - Main web interface
- `GET /api/browse?path=<relative-path>` - List folder contents
- `GET /api/file/<relative-path>` - Serve a specific file
- `GET /api/watch` - SSE endpoint for real-time updates

## Security

- Path traversal protection prevents access outside the configured content folder
- All file paths are validated and resolved before serving
- Directory listing is restricted to the configured content folder only

## Technologies Used

- **Express.js**: Web framework
- **Node.js**: Runtime environment
- **dotenv**: Environment variable management
- **Server-Sent Events (SSE)**: Real-time file change notifications
- **fs.watch**: Native Node.js file system monitoring

## License

This project is provided as-is for personal and educational use.

## Contributing

Feel free to submit issues or pull requests for improvements.
