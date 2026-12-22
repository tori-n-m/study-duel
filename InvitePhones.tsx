import { useState } from "react";
import { Smartphone } from "lucide-react";
export function InvitePhones({
  code,
  api,
}: {
  code: string;
  api: (op: string, body: object) => Promise<unknown>;
}) {
  const [info, set] = useState<{ url: string; pin: string; qr: string }>(),
    [status, tell] = useState("");
  async function enable() {
    tell("Connecting…");
    try {
      set(
        (await api("enablePhones", { code })) as {
          url: string;
          pin: string;
          qr: string;
        },
      );
      tell("");
    } catch {
      tell("Check your local network and make sure port 5175 is available.");
    }
  }
  return (
    <section className="phoneInvite">
      {info ? (
        <>
          <img
            src={info.qr}
            alt="Scan to join this game"
            width={156}
            height={156}
          />
          <div>
            <strong>Join on the same Wi-Fi</strong>
            <div>{info.url}</div>
            <small>Game code</small>
            <output>{info.pin}</output>
          </div>
        </>
      ) : (
        <div>
          <button className="primary" onClick={enable}>
            <Smartphone size={18} />
            Enable phone joining
          </button>
          <small>
            Share this lobby on trusted Wi-Fi. Local HTTP is unencrypted.
          </small>
          <span role="status">{status}</span>
        </div>
      )}
    </section>
  );
}
