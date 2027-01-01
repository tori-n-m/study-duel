type CardResult = {
  title: string;
  score: number;
  opponentScore?: number;
  rival?: string;
  live?: {
    duel: boolean;
    casual: boolean;
    level: string;
    place: number;
    tied: boolean;
    players: number;
    questions: number;
  };
  delta?: number;
  streak?: number;
};
export function scoreLine(g: CardResult) {
  const headToHead = g.live ? g.live.duel : g.delta !== undefined;
  if (headToHead && g.opponentScore !== undefined) {
    return {
      label: g.live ? "Opponent" : (g.rival ?? "Opponent"),
      separator: "–",
      value: g.opponentScore,
    };
  }
  return { label: "Questions", separator: "/", value: g.live?.questions ?? 7 };
}
function resultLabels(g: CardResult) {
  const live = g.live;
  const solo = !live && g.delta === undefined;
  const outcome = live
    ? live.duel
      ? live.tied
        ? "DRAW"
        : live.place === 1
          ? "VICTORY"
          : "DEFEAT"
      : (live.tied ? "TIED FOR #" : "PLACE #") +
        live.place +
        " OF " +
        live.players
    : "";
  const elo =
    g.delta !== undefined ? (g.delta > 0 ? "+" : "") + g.delta + " Elo" : "";

  const format = live
    ? (live.duel ? "LIVE DUEL" : "KNOCKOUT") +
      "   •   " +
      live.level.toUpperCase()
    : "";
  const result = live
    ? outcome
    : solo
      ? "SOLO PRACTICE"
      : g.score === g.opponentScore
        ? "DRAW"
        : g.score > g.opponentScore!
          ? "VICTORY"
          : "DEFEAT";
  const details = live
    ? live.casual
      ? "Casual   •   No Elo change"
      : "Competitive   •   " + elo
    : solo
      ? Math.round((100 * g.score) / 7) + "% correct"
      : (g.delta! >= 0 ? "+" : "") +
        g.delta +
        " Elo" +
        (g.streak === undefined ? "" : "   •   " + g.streak + " win streak");
  return { format, result, details };
}

export function resultText(name: string, g: CardResult) {
  const { format, result, details } = resultLabels(g);
  const line = scoreLine(g);
  const score =
    line.separator === "/"
      ? name + " " + g.score + " of " + line.value + " correct"
      : name + " " + g.score + " – " + line.label + " " + line.value;
  return ["Study Duel", g.title, format, result, score, details]
    .filter(Boolean)
    .join(" · ")
    .replaceAll("   •   ", " · ");
}

export function renderResult(name: string, g: CardResult) {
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
  const { format, result, details } = resultLabels(g);
  label(format, 650, 95, 32, lime, 470);
  label(result, 76, 288, 34, lime);
  const line = scoreLine(g);
  label(name, 76, 377, 49, "white", 470);
  label(line.label, 660, 377, 49, "white", 460);
  label(String(g.score), 76, 544, 166);
  label(line.separator, 475, 534, 120, "#bcaafe");
  label(String(line.value), 660, 544, 166);
  label(details, 76, 645, 42, lime);
  return canvas;
}

export async function shareResult(name: string, g: CardResult) {
  const canvas = renderResult(name, g);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw Error("Card unavailable");
  const files = [new File([blob], "study-duel.png", { type: "image/png" })];
  if (!navigator.canShare({ files })) throw Error("File sharing unavailable");
  await navigator.share({ files });
}

export function resultImage(name: string, g: CardResult) {
  const image = renderResult(name, g).toDataURL("image/png");
  if (!image.startsWith("data:image/png;base64,"))
    throw Error("Card unavailable");
  return image;
}

export function downloadResult(name: string, g: CardResult) {
  const link = document.createElement("a");
  link.href = resultImage(name, g);
  link.download = "study-duel.png";
  link.click();
}
