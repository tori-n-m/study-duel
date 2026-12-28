import { useEffect, useState } from "react";
export function InviteTimer({ end }: { end: number }) {
  const [seconds, setSeconds] = useState(() =>
    Math.ceil((end - performance.now()) / 1000),
  );
  useEffect(() => {
    function tick() {
      const left = Math.ceil((end - performance.now()) / 1000);
      setSeconds(Math.max(0, left));
      if (left <= 0) window.clearInterval(timer);
    }
    const timer = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(timer);
  }, [end]);
  return (
    <small
      role="timer"
      aria-live="off"
      className={seconds <= 30 ? "block font-bold text-rose-800" : "block"}
    >
      {seconds > 0
        ? "Lobby closes in " +
          Math.floor(seconds / 60) +
          "m " +
          (seconds % 60) +
          "s"
        : "Lobby time elapsed"}
    </small>
  );
}
