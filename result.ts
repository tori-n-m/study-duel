export function downloadResult(
  name: string,
  g: {
    title: string;
    score: number;
    opponentScore?: number;
    rival: string;
    delta?: number;
    streak?: number;
  },
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const bg = ctx.createLinearGradient(0, 0, 1150, 720);
  bg.addColorStop(0, "#221744");
  bg.addColorStop(1, "#5a39cf");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 720);
  ctx.strokeStyle = "#ffffff20";
  ctx.lineWidth = 4;
  for (let r = 100; r < 800; r += 58) {
    ctx.beginPath();
    ctx.arc(1110, 70, r, 0, 2 * Math.PI);
    ctx.stroke();
  }
  function label(
    s: string,
    x: number,
    y: number,
    size: number,
    color = "white",
    max = 1030,
  ) {
    ctx.fillStyle = color;
    ctx.font = "800 " + size + 'px "DM Sans Variable", sans-serif';
    ctx.fillText(s, x, y, max);
  }
  const lime = "#c7f976";
  label("STUDY DUEL", 76, 95, 38, lime);
  label(g.title, 76, 195, 64);
  const solo = g.delta === undefined;
  label(
    solo
      ? "SOLO PRACTICE"
      : g.score === g.opponentScore
        ? "DRAW"
        : g.score > g.opponentScore!
          ? "VICTORY"
          : "DEFEAT",
    76,
    288,
    34,
    lime,
  );
  label(name, 76, 377, 49, "white", 470);
  label(solo ? "Questions" : g.rival, 660, 377, 49, "white", 460);
  label(String(g.score), 76, 544, 166);
  label(" / ", 475, 534, 120, "#bcaafe");
  label(String(g.opponentScore ?? 7), 660, 544, 166);
  label(
    solo
      ? Math.round((100 * g.score) / 7) + "% correct"
      : (g.delta! >= 0 ? "+" : "") +
          g.delta +
          " Elo" +
          (g.streak === undefined ? "" : "   •   " + g.streak + " win streak"),
    76,
    645,
    42,
    lime,
  );
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = "study-duel.png";
  link.click();
}
