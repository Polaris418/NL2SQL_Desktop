# NL2SQL Desktop

Desktop shell for a local Text-to-SQL client.

This project uses Tauri for the desktop window, React/Vite for the UI, and a local FastAPI backend for database and embedding-provider operations.

## Architecture

- `apps/desktop` - Tauri shell and React renderer.
- `backend` - FastAPI backend served on `127.0.0.1`.
- User data should live outside the install directory, under the OS app data folder.

## First MVP

- Start a local Python backend as a Tauri-managed child process.
- Open a desktop window that talks to the backend.
- Configure external embedding providers.
- Test local SQLite, MySQL, and PostgreSQL connection payloads.

## Development

Install desktop dependencies:

```bash
cd apps/desktop
npm install
```

Install Tauri prerequisites:

- Rust and Cargo from `https://rustup.rs`
- Microsoft WebView2 Runtime
- Microsoft C++ Build Tools, if Rust build tools request them

Create Python environment:

```bash
cd ../../backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

Run backend only:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8765
```

Run desktop in development:

```bash
cd ../apps/desktop
npm run tauri:dev
```

Build the desktop installer:

```bash
npm run tauri:build
```
