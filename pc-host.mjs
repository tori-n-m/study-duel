import { createServer } from "node:http";
import { once } from "node:events";
import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, mkdirSync, cpSync, mkdtempSync, rmSync } from "node:fs";
import { configured, fixedTunnel, JoinConnectionError } from "./fixedTunnel.ts";
if (
  !process.argv.includes("--embedded") ||
  !process.argv.includes("--hosted") ||
  !process.argv.includes("--production") ||
  !configured() ||
  !existsSync("dist/index.html")
)
  throw Error(
    "Build the app and configure the reusable address before running npm run hosted:pc.",
  );
// Freeze the tested UI for this process so later local builds cannot replace it.
const base = join(homedir(), ".study-duel", "public");
mkdirSync(base, { recursive: true });
const release = mkdtempSync(join(base, "ui-"));
process.on("exit", () => {
  process.chdir(base);
  rmSync(release, { recursive: true, force: true });
});
cpSync("dist", join(release, "dist"), { recursive: true });
process.chdir(release);
const gate = createServer();
const starting = (_, res) => res.writeHead(503).end();
gate.on("request", starting);
gate.listen(0, "127.0.0.1");
await once(gate, "listening");
let tunnel;
try {
  tunnel = await fixedTunnel(gate.address().port, () => {
    gate.close();
    process.exitCode = 1;
  });
  process.env.PUBLIC_ORIGIN = tunnel.origin;
  process.env.DUEL_DB = join(homedir(), ".study-duel", "public", "game.sqlite");
  const { app } = await import("./server.ts");
  gate.off("request", starting);
  gate.on("request", app);
  const response = await fetch(tunnel.origin + "/join", {
    redirect: "error",
    headers: { "ngrok-skip-browser-warning": "Study Duel" },
    signal: AbortSignal.timeout(15000),
  });
  if (
    !response.ok ||
    !(await response.text()).includes("<title>Study Duel</title>")
  )
    throw Error();
  console.log(
    "Study Duel is public at",
    tunnel.origin,
    "and",
    tunnel.origin + "/join",
  );
  console.log("Keep this process running. Press Ctrl+C to end hosting.");
} catch (err) {
  gate.close();
  tunnel?.stop();
  console.error(
    err instanceof JoinConnectionError
      ? err.message
      : "Public startup failed. Check the build, database and HTTPS connectivity.",
  );
  process.exitCode = 1;
}
