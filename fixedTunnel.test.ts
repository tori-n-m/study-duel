import { expect, it } from "vitest";
import { JoinConnectionError } from "./fixedTunnel";
it("distinguishes TLS failure from a rejected token without exposing provider details", () => {
  const secret = "synthetic-private-value";
  const tls = new JoinConnectionError(Error("tls handshake error " + secret));
  expect(tls.message).toContain("before sign-in");
  expect(
    new JoinConnectionError("invalid authtoken " + secret).message,
  ).toContain("rejected");
  for (const reason of ["certificate", "invalid authtoken", "unknown"])
    expect(new JoinConnectionError(reason + secret).message).not.toContain(
      secret,
    );
});
