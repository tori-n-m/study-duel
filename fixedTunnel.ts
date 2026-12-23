import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const path = join(homedir(), ".study-duel", "join-token.txt");
export function configured() {
  return (
    !process.env.DUEL_DB &&
    Boolean(
      process.env.STUDY_DUEL_NGROK_TOKEN ||
      (process.platform === "win32" && existsSync(path)),
    )
  );
}
// The credential travels over stdin, never command arguments or application logs.
function credential(script: string, input = "") {
  if (process.env.DUEL_DB || process.platform !== "win32")
    throw Error("Local Windows setup only.");
  return execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$ErrorActionPreference='Stop'; $env:PSModulePath=Join-Path $PSHOME 'Modules'; $file=Join-Path $HOME '.study-duel\\join-token.txt'; " +
        script,
    ],
    {
      input,
      encoding: "utf8",
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
      timeout: 10000,
    },
  ).trim();
}
export function configureJoin(token: string) {
  if (!/^[a-zA-Z0-9_.-]{20,200}$/.test(token))
    throw Error("Invalid token format.");
  credential(
    "$secure=ConvertTo-SecureString ([Console]::In.ReadToEnd()) -AsPlainText -Force; ConvertFrom-SecureString $secure | Set-Content -Encoding ascii -LiteralPath $file",
    token,
  );
}
export function forgetJoin() {
  credential(
    "if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file}",
  );
}

export class JoinConnectionError extends Error {
  constructor(reason: unknown) {
    const detail = String(reason);
    super(
      /tls handshake|certificate/i.test(detail)
        ? "ngrok: The secure connection failed before sign-in. Check HTTPS filtering or use a temporary link. Your token is still saved."
        : /ERR_NGROK_10[57]\b|invalid authtoken/i.test(detail)
          ? "ngrok: The token was rejected. Check your dashboard and save the current authtoken."
          : "ngrok: Could not connect. Retry or use a temporary link.",
    );
  }
}
function readToken() {
  if (!configured()) throw Error("No reusable address configured.");
  const authtoken =
    process.env.STUDY_DUEL_NGROK_TOKEN ||
    credential(
      "$secret=ConvertTo-SecureString (Get-Content -Raw -LiteralPath $file).Trim(); [Console]::Write([Net.NetworkCredential]::new('', $secret).Password)",
    );
  return authtoken;
}
export async function checkJoin() {
  const authtoken = readToken();
  const { SessionBuilder } = await import("@ngrok/ngrok");
  try {
    const session = await new SessionBuilder().authtoken(authtoken).connect();
    await session.close();
  } catch (error) {
    throw new JoinConnectionError(error);
  }
}
export async function fixedTunnel(port: number, disconnected: () => void) {
  const authtoken = readToken();
  const { forward } = await import("@ngrok/ngrok");
  let listener: Awaited<ReturnType<typeof forward>>;
  try {
    listener = await forward({
      addr: "127.0.0.1:" + port,
      authtoken,
      onStatusChange: (status) => {
        if (status === "closed") disconnected();
      },
    });
  } catch (error) {
    throw new JoinConnectionError(error);
  }
  const origin = listener.url();
  const stop = () => {
    void listener.close().catch(() => {});
  };
  if (!origin || !origin.startsWith("https://")) {
    stop();
    throw Error("HTTPS unavailable.");
  }
  return { origin: new URL(origin).origin, stop };
}
