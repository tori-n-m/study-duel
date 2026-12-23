import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

export function openTunnel(port: number, disconnected: () => void) {
  return new Promise<{ origin: string; stop: () => void }>(
    (resolve, reject) => {
      const exe =
        process.platform === "win32"
          ? join(homedir(), ".study-duel", "cloudflared.exe")
          : "cloudflared";
      const child = spawn(
        exe,
        ["tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:" + port],
        { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
      );
      let origin = "",
        ready = false,
        logs = "";
      const stop = () => {
        if (!child.killed) child.kill();
      };
      const timer = setTimeout(() => {
        stop();
        reject(Error("Online connection timed out."));
      }, 35000);
      process.once("exit", stop);
      function ended() {
        clearTimeout(timer);
        process.off("exit", stop);
        if (ready) disconnected();
        else reject(Error("Could not start online joining."));
      }
      child.once("error", ended);
      child.once("exit", ended);
      function inspect(chunk: Buffer) {
        if (ready) return;
        logs = (logs + chunk.toString()).slice(-8000);
        origin =
          logs.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0] ??
          origin;
        if (origin && logs.includes("Registered tunnel connection")) {
          clearTimeout(timer);
          ready = true;
          resolve({ origin, stop });
        }
      }
      child.stdout.on("data", inspect);
      child.stderr.on("data", inspect);
    },
  );
}
