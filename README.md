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

## Wave Survival mode

Open **Wave Survival** from the simulator header or visit `wave.html` directly. It is a separate single-player mode with independent settings and IndexedDB storage.

- Existing Battle Royale characters can be included or excluded from waves.
- Each character has folders for idle, gun-raised, fatal hit, non-fatal hit, dead-upright, and dead-flat frames.
- Every folder has built-in placeholders and supports upload, drag-and-drop, clipboard paste, reordering, deletion, and per-frame head calibration.
- Shared folders hold blood-spray animations and persistent blood-pool images.
- Enemies cycle idle frames, wait, move, detect line of sight after a random delay, then aim and fire.
- Each spawned character has a 50% chance of being mirrored for the full animation sequence; calibrated hitboxes remain aligned.
- Calibrated headshots play the fatal sequence. Body shots only stagger.
- Upright and flat corpse outcomes are chance-based. Shooting an upright corpse again physically knocks it flat.
- Upright corpse offset and separate upright/flat height multipliers can be calibrated without changing living sprites; falls pivot at the floor/frame intersection.
- Corpses and blood remain for the entire run.
- Desktop uses WASD, mouse look, and click-to-fire. Mobile uses movement, look, and fire touch controls.

The 3D runtime vendors Three.js 0.188.0 under its MIT license. See `assets/vendor/THREE-LICENSE.txt`.

## Run locally

Serve this directory over HTTP. For example:

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080/>.
