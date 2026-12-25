# Battle Royale Recovery

Recovered deployable build of the local-first Battle Royale simulator.

## Restore existing simulator data

1. Open the deployed application.
2. Go to **Backup and restore** on the setup screen.
3. Select **Import backup**.
4. Choose your previously downloaded `battle-royale-backup-YYYY-MM-DD.json` file.
5. Confirm the import.

The simulator stores campaigns and images locally in IndexedDB. Export regular backups from the setup screen because browser storage is not synchronized with GitHub.

## Run locally

Serve this directory over HTTP. For example:

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080/>.
