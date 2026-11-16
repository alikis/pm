# Scripts

Start and stop the app's Docker container (`pm-app`, port 8000).

- `start.sh` / `start.ps1` - build the image from the project root `Dockerfile`, replace any running `pm-app` container, and run it detached. Passes `.env` if present and mounts `backend/data` as a volume.
- `stop.sh` / `stop.ps1` - remove the `pm-app` container.

Use the `.sh` scripts on Mac and Linux, the `.ps1` scripts on Windows (PowerShell).
