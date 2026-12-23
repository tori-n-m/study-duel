import { useState, useEffect, useRef } from "react";
import { Smartphone, Globe } from "lucide-react";
export function InvitePhones({
  code,
  online = false,
  api,
}: {
  code: string;
  online?: boolean;
  api: (op: string, body: object) => Promise<unknown>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    api("enablePhones", { code, online, lookupOnly: true })
      .then((data) => {
        if (active && data)
          set(data as { url: string; pin: string; qr: string });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [code, api]);
  const [info, set] = useState<{ url: string; pin: string; qr: string }>(),
    [status, tell] = useState("");
  async function enable() {
    tell("Connecting…");
    try {
      set(
        (await api("enablePhones", { code, online })) as {
          url: string;
          pin: string;
          qr: string;
        },
      );
      tell("");
    } catch {
      tell(
        online
          ? "Online joining failed. Check your connection and try again."
          : "Check your local network and make sure port 5175 is available.",
      );
    }
  }
  return (
    <section className={"phoneInvite" + (info ? " enabled" : "")}>
      {info ? (
        <>
          <img
            src={info.qr}
            alt="Scan to join this game"
            width={156}
            height={156}
          />
          <div>
            <strong>
              {online ? "Join from anywhere" : "Join on the same Wi-Fi"}
            </strong>
            <div>{info.url}</div>
            {online && (
              <button
                className="underline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(info.url);
                    tell("Address copied");
                  } catch {
                    tell("Select the address above to copy it.");
                  }
                }}
              >
                Copy join address
              </button>
            )}
            <button
              className="block underline"
              onClick={async () => {
                try {
                  await api("enablePhones", { code, online, disable: true });
                  set(undefined);
                  tell("Invitation closed.");
                } catch {
                  tell(
                    "Phone guests need to leave the lobby before closing the invitation.",
                  );
                }
              }}
            >
              {online ? "Close online invitation" : "Close Wi-Fi invitation"}
            </button>
            <span role="status">{status}</span>
            <small>Game code</small>
            <output>{info.pin}</output>
            <button
              className="block underline"
              onClick={() => dialog.current?.showModal()}
            >
              Show large code
            </button>
            <dialog
              className="projectCode"
              ref={dialog}
              aria-label="Join Study Duel"
            >
              <button
                className="primary"
                onClick={() => dialog.current?.close()}
              >
                Back to lobby
              </button>
              <h2>Join Study Duel</h2>
              <img src={info.qr} alt="Scan to join" />
              <p>{info.url}</p>
              <strong aria-label={"Game code " + info.pin.split("").join(" ")}>
                {info.pin}
              </strong>
            </dialog>
          </div>
        </>
      ) : (
        <div>
          <button
            className="primary"
            disabled={status === "Connecting…"}
            onClick={enable}
          >
            {online ? <Globe size={20} /> : <Smartphone size={20} />}
            {online ? "Enable online joining" : "Enable phone joining"}
          </button>
          <small>
            {online
              ? "Any network · Temporary public link via Cloudflare. Keep this PC on."
              : "Same network · Use trusted Wi-Fi. Local HTTP is unencrypted."}
          </small>
          <span role="status">
            {online && status === "Connecting…"
              ? "Checking the HTTPS address. This can take about a minute."
              : status}
          </span>
        </div>
      )}
    </section>
  );
}
