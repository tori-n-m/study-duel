# Study Duel public beta

Use Node 24. Run `npm ci`, `npm run check` and `npm run test:hosted` first. The hosted test creates its own temporary database and simulates the HTTPS proxy on loopback. It registers a test player, joins a phone guest, takes a verified SQLite snapshot, changes the original profile and restarts from the snapshot. It checks the restored profile, session, daily progress and phone lobby before starting a duel. It never opens a tunnel.

## Free PC hosting

Use the saved ngrok credential on the Windows host. Run `npm run hosted:pc` from the built checkout. The launcher opens a public endpoint and prints the HTTPS address after checking the join page. Leave the terminal running and the PC awake. On Windows, use `npm run hosted:status` to check for games. Use `npm run hosted:stop` to end background hosting when no lobbies, live games or timed rounds remain. In a foreground terminal, Ctrl+C also ends hosting. Avoid running a second ngrok endpoint on the same account. Visitors may see ngrok's browser warning.

- Use the root address for player accounts, decks, friends, ranked games and hosting. Local accounts remain on the local preview. Create a new public account to keep Elo on this server.
- For a live lobby, select **Enable online joining** to issue a six-digit code. Guests use the same address followed by `/join`. Guest progress belongs to their browser cookie. Signed-in players can choose their account on the code preview or open the account invite link to play with their account rating.
- Public games use `~/.study-duel/public/game.sqlite`. Keep this private. Each launch copies the built web files into a separate folder so a local rebuild won't change the running site.
- Stop after games finish before deploying updates. Rebuild and relaunch to serve a new release. The server clock continues during a restart. A restart preserves the database and unexpired codes.
- Run `npm run hosted:backup` on the PC. This always reads the public database, ignores DUEL_DB and writes a checked copy and SHA-256 manifest in a new private folder under `~/.study-duel/backups/public`. Store backups privately on a separate device. Restore only with the server stopped, after saving the current database.

## Standalone hosting

Run one process behind one trusted HTTPS reverse proxy. It must preserve Host and overwrite incoming X-Forwarded-Proto and X-Forwarded-For with the actual protocol and client address. Block direct access to the application port. See [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies.html).

Set `PUBLIC_ORIGIN` to the canonical HTTPS origin with no trailing slash, `DUEL_DB` to an absolute path on persistent storage and `PORT` to the internal port. Run `npm run hosted`. It listens on loopback by default. The container binds to all container interfaces. A Docker example for a reverse proxy running on the same machine follows.

```sh
docker build -t study-duel .
docker run -d --name study-duel --restart unless-stopped -p 127.0.0.1:8080:8080 -v study-duel-data:/data -e PUBLIC_ORIGIN=https://study.example.org study-duel
```

Replace the example hostname. Check `/healthz`, the landing page and `/join`. Use a writable persistent volume and one replica. Moving from PC hosting requires a verified backup and a planned cutover. Browser sessions are scoped to the original host.

## Moving the existing ngrok site to a Linux VM

Use a VM with Docker Compose v2 and persistent storage. Keep the cloud account on its free tier and check disk, compute and network allowances before provisioning. The Compose file publishes no host ports. The app and the outbound tunnel communicate on a private Docker network. Only the optional public profile runs ngrok.

1. Transfer a clean release with Git or a Git archive. Build on the VM while the PC still serves traffic. Set PUBLIC_ORIGIN to the current HTTPS address and DUEL_DATA_DIR to an absolute VM path outside the checkout. Create the directory with owner UID 1000, mode 0700. Run `docker compose build app` and `docker compose --profile public pull tunnel`. The Docker build tests a synthetic database and restart. Never run the public profile against scratch data.
2. Check `npm run hosted:status` on the PC and wait for an empty host. Run `npm run hosted:stop` and take a fresh verified backup of the **public** database as described above. Use SSH to transfer game.sqlite and game.sqlite.sha256 from that backup to the intended data directory. Run `sha256sum -c game.sqlite.sha256` there before startup. Stop if the check fails. Set owner UID 1000 and mode 0600 on the file. Keep the PC copy offline.
3. Check the VM's DUEL_DATA_DIR again. Compose requires an existing Study Duel database. Startup checks SQLite integrity and the core tables before applying migrations. This cannot distinguish two valid databases, so still verify the checksum. Run `test -s "$DUEL_DATA_DIR/game.sqlite" && docker compose up -d --wait app`. Check health with `docker compose ps`. Keep the ngrok token outside Git and the app container. In a private Bash shell, use `read -rs NGROK_AUTHTOKEN && export NGROK_AUTHTOKEN` and paste the account token at the hidden prompt. Run `docker compose --profile public up -d --wait` then `unset NGROK_AUTHTOKEN`. Avoid printing resolved configuration with secrets present.
4. Verify the existing public homepage, /join, /healthz and anonymous deck count from another network. Confirm the site remains accessible with the PC host stopped. Schedule private off-VM backups and test restoration. If cutover fails before any VM writes, stop both VM services with `docker compose --profile public down` before restarting the PC host. If the VM accepted writes, back up its current data and reconcile before rollback to avoid losing games or accounts.

## Beta boundaries

The hosted service accepts open registration and plain TXT, CSV and TSV glossary imports. Gemini, DOCX processing, tunnel setup and desktop hosting controls are disabled. Keep sensitive notes out of the beta. Before a broad launch, add account recovery, operational monitoring, automated off-device backups with restore drills, a privacy and deletion policy, and load and abuse testing. Review hosting quotas regularly.

## Player profiles and subject ratings

The server creates the player_preferences and subject_ratings tables in the existing game database on startup. Include both in backups and restore checks. After an upgrade, check that a synthetic player can save an avatar and Quick play subject, sign out from the profile, then sign back in and see both choices.

Subject Elo starts at 1,000 for each built-in subject. The server records new competitive results alongside overall Elo in the same transaction. It leaves earlier results alone. A rollback to a build without subject ratings will leave a gap in subject history for games completed on that build. Overall Elo continues to determine matchmaking and divisions.

## Community review

The Community decks section below the signed-in library lists approved submissions ten at a time. Search checks titles across all approved submissions. Players must explicitly submit their own deck under Community publishing. Sharing a link or pinning a class deck does not submit it.

Review runs locally with database access. Set DUEL_DB to the absolute path of the intended database for the operator process. Use the following commands from the project directory, replacing REVISION with the submission identifier.

```sh
node --import tsx moderate.ts list
node --import tsx moderate.ts review REVISION
node --import tsx moderate.ts approve REVISION
node --import tsx moderate.ts decline REVISION
```

Inspect every prompt, choice, answer and explanation before approval. Decline material with private information, inappropriate content, inaccurate answers or unclear sharing rights. Treat submitted content as untrusted text. Keep review output private. Declining an approved revision removes it from circulation immediately. Edits and withdrawals also invalidate community previews and copies going forward. Independent copies and separate share links are unaffected by withdrawal.
