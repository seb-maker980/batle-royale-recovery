# Battle Royale Recovery

Recovered deployable build of the local-first Battle Royale simulator.

## Restore existing simulator data

1. Open the deployed application.
2. Go to **Backup and restore** on the setup screen.
3. Select **Import backup**.
4. Choose your previously downloaded `battle-royale-backup-YYYY-MM-DD.json` file.
5. Confirm the import.

The simulator stores campaigns and images locally in IndexedDB. Export regular backups from the setup screen because browser storage is not synchronized with GitHub.

## Character image gestures

- Open a map cell to inspect its characters at the largest uncropped size that fits the screen.
- Swipe or drag left and right to move between characters in that cell.
- On a grayscale dead character, swipe or drag upward to use an image from the clipboard. Pressing **Ctrl+V** while inspecting it also works.
- Swipe or drag downward to undo the replacement and restore the grayscale death image.
- Use **Rotate 90°** during battle to turn the map clockwise while keeping labels and portraits upright.
- On mobile or touch layouts, use **Full screen** to expand the map; use the same control to exit.

## Run locally

Serve this directory over HTTP. For example:

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080/>.
