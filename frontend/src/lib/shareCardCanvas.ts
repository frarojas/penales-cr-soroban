import {
  BADGE_CATALOG,
  formatPlayerLabel,
  formatPosterFilename,
  stroopsToXlm,
  type DifficultyMode,
  type RawDuelMatch,
  type RawKickRecord,
} from "./penalesMeta";

export interface PosterSummaryInput {
  mode: "warmup" | "free" | "pot" | "duel";
  difficulty: DifficultyMode;
  goals: number;
  score: number;
  won: boolean;
  perfect: boolean;
  payoutXlm: number;
  kicks: RawKickRecord[];
  duel?: RawDuelMatch | null;
  playerAddress?: string | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg: string
): number {
  ctx.font = "700 20px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  const textW = ctx.measureText(text).width;
  const padX = 18;
  const w = textW + padX * 2;
  const h = 38;
  drawRoundedRect(ctx, x, y, w, h, 19);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y + h / 2 + 1);
  return w;
}

/**
 * Renders a crisp 1200x630 night-stadium match poster onto an HTML5 Canvas
 * ready to share on WhatsApp, X, Discord, or Instagram Stories.
 */
export function renderMatchPosterCanvas(
  summary: PosterSummaryInput,
  nicknameMap: Record<string, string>,
  unlockedBadgesCount = 0
): HTMLCanvasElement {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D no está disponible en este navegador.");
  }

  // 1. Night stadium backdrop + floodlight radials
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, "#090f1d");
  bgGrad.addColorStop(0.62, "#13223b");
  bgGrad.addColorStop(1, "#0b2e1d");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const leftGlow = ctx.createRadialGradient(140, 60, 10, 140, 60, 380);
  leftGlow.addColorStop(0, "rgba(250, 204, 21, 0.22)");
  leftGlow.addColorStop(1, "rgba(250, 204, 21, 0)");
  ctx.fillStyle = leftGlow;
  ctx.fillRect(0, 0, W, H);

  const rightGlow = ctx.createRadialGradient(1060, 60, 10, 1060, 60, 380);
  rightGlow.addColorStop(0, "rgba(56, 189, 248, 0.18)");
  rightGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = rightGlow;
  ctx.fillRect(0, 0, W, H);

  // Subtle turf band at bottom
  ctx.fillStyle = "rgba(22, 163, 74, 0.22)";
  ctx.fillRect(0, H - 94, W, 94);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, H - 94);
  ctx.lineTo(W, H - 94);
  ctx.stroke();

  // Costa Rica tricolor top broadcast bar
  ctx.fillStyle = "#002b7f";
  ctx.fillRect(0, 0, W, 8);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 8, W, 4);
  ctx.fillStyle = "#ce1126";
  ctx.fillRect(0, 12, W, 8);

  // Outer card frame
  drawRoundedRect(ctx, 36, 40, W - 72, H - 80, 24);
  ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = summary.difficulty === 1 ? "#facc15" : "rgba(148, 163, 184, 0.45)";
  ctx.stroke();

  // Header chips
  const modeLabel =
    summary.mode === "duel"
      ? `DUELO 1V1 #${summary.duel?.duel_id ?? ""}`
      : summary.mode === "pot"
        ? "MODO POZO XLM"
        : summary.mode === "free"
          ? "TANDA OFICIAL"
          : "PRÁCTICA LIBRE";
  const diffLabel = summary.difficulty === 1 ? "MODO KEYLOR 1.5×" : "MEJENGA";

  let cursorX = 72;
  cursorX += drawPill(ctx, cursorX, 74, "TANDA DE PENALES CR", "#002b7f", "#ffffff") + 12;
  cursorX += drawPill(ctx, cursorX, 74, modeLabel, "#1e293b", "#e2e8f0") + 12;
  drawPill(
    ctx,
    cursorX,
    74,
    diffLabel,
    summary.difficulty === 1 ? "#facc15" : "#334155",
    summary.difficulty === 1 ? "#0f172a" : "#f8fafc"
  );

  // Player alias on top right
  const playerLabel = summary.playerAddress
    ? formatPlayerLabel(summary.playerAddress, nicknameMap, 5, 4)
    : "Invitado Testnet";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.font = "700 22px 'Archivo', system-ui, sans-serif";
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(playerLabel, W - 72, 98);
  if (unlockedBadgesCount > 0) {
    ctx.font = "600 17px 'Barlow Condensed', sans-serif";
    ctx.fillStyle = "#86efac";
    ctx.fillText(
      `★ ${unlockedBadgesCount}/${BADGE_CATALOG.length} LOGROS ON-CHAIN`,
      W - 72,
      124
    );
  }
  ctx.textAlign = "left";

  // Headline
  let headline = summary.perfect
    ? "¡5/5 ORO PERFECTO!"
    : summary.won
      ? "¡VICTORIA PURA VIDA!"
      : "TANDA COMPLETADA";
  if (summary.mode === "duel" && summary.duel) {
    if (summary.duel.status === 1) {
      headline = `¡DUELO #${summary.duel.duel_id} ABIERTO AL RETO!`;
    } else if (summary.duel.status === 3) {
      headline = summary.duel.is_tie
        ? "¡EMPATE EN EL DUELO 1V1!"
        : summary.duel.winner === summary.playerAddress
          ? "¡CAMPEÓN DEL DUELO 1V1!"
          : "DUELO 1V1 RESUELTO";
    }
  }

  ctx.font = "800 54px 'Jockey One', 'Impact', sans-serif";
  ctx.fillStyle = summary.perfect || summary.won ? "#facc15" : "#ffffff";
  ctx.fillText(headline, 72, 186);

  // 5 Kick tiles
  const tileGap = 18;
  const startX = 72;
  const tileW = (W - 144 - tileGap * 4) / 5;
  const tileY = 218;
  const tileH = 128;

  for (let i = 0; i < 5; i++) {
    const kick = summary.kicks[i];
    const x = startX + i * (tileW + tileGap);
    const isGoal = kick?.outcome === 0;
    const isPost = kick?.outcome === 2;

    drawRoundedRect(ctx, x, tileY, tileW, tileH, 16);
    ctx.fillStyle = isGoal
      ? "rgba(22, 163, 74, 0.25)"
      : isPost
        ? "rgba(217, 119, 6, 0.25)"
        : "rgba(206, 17, 38, 0.24)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isGoal ? "#4ade80" : isPost ? "#fbbf24" : "#fb7185";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = "700 18px 'Barlow Condensed', sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`PENAL #${i + 1}`, x + tileW / 2, tileY + 30);

    ctx.font = "800 30px 'Barlow Condensed', sans-serif";
    ctx.fillStyle = isGoal ? "#86efac" : isPost ? "#fde047" : "#fda4af";
    const statusTxt = !kick
      ? "—"
      : isGoal
        ? "⚽ GOL"
        : isPost
          ? "🪵 PALO"
          : "🧤 ATAJADA";
    ctx.fillText(statusTxt, x + tileW / 2, tileY + 76);

    ctx.font = "700 20px 'Archivo', sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(
      kick && kick.points_awarded > 0 ? `+${kick.points_awarded} pts` : "0 pts",
      x + tileW / 2,
      tileY + 109
    );
  }

  // Scoreboard metrics row
  const metricY = 372;
  const metricH = 112;
  const metricGap = 20;
  const metricW = (W - 144 - metricGap * 2) / 3;
  const metrics = [
    { label: "GOLES ANOTADOS", value: `${summary.goals} / 5`, accent: "#4ade80" },
    { label: "PUNTAJE OFICIAL", value: `${summary.score} PTS`, accent: "#facc15" },
    {
      label:
        summary.mode === "duel" && summary.duel
          ? "APUESTA / PREMIO"
          : "PREMIO COBRADO",
      value:
        summary.payoutXlm > 0
          ? `+${summary.payoutXlm.toFixed(2)} XLM`
          : summary.mode === "duel" && summary.duel && summary.duel.stake > 0n
            ? `${stroopsToXlm(summary.duel.stake).toFixed(2)} XLM`
            : "0.00 XLM",
      accent: "#38bdf8",
    },
  ];

  metrics.forEach((m, idx) => {
    const x = startX + idx * (metricW + metricGap);
    drawRoundedRect(ctx, x, metricY, metricW, metricH, 16);
    ctx.fillStyle = "rgba(30, 41, 59, 0.85)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = "700 18px 'Barlow Condensed', sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(m.label, x + metricW / 2, metricY + 36);

    ctx.font = "800 44px 'Jockey One', 'Impact', sans-serif";
    ctx.fillStyle = m.accent;
    ctx.fillText(m.value, x + metricW / 2, metricY + 88);
  });

  // Footer broadcast bar
  ctx.textAlign = "left";
  ctx.font = "700 20px 'Archivo', sans-serif";
  ctx.fillStyle = "#e2e8f0";
  let footerLeft = "Stellar Soroban Testnet · 5 Zonas · Auto-Cobro On-Chain";
  if (summary.mode === "duel" && summary.duel && summary.duel.status === 3) {
    const cLabel = formatPlayerLabel(summary.duel.creator, nicknameMap, 4, 4);
    const chLabel = formatPlayerLabel(summary.duel.challenger, nicknameMap, 4, 4);
    footerLeft = `⚔️ ${cLabel} (${summary.duel.creator_goals}/5) VS ${chLabel} (${summary.duel.challenger_goals}/5)`;
  }
  ctx.fillText(footerLeft, 72, 548);

  ctx.textAlign = "right";
  ctx.font = "700 20px 'Barlow Condensed', sans-serif";
  ctx.fillStyle = "#facc15";
  ctx.fillText("frarojas.github.io/penales-cr-soroban", W - 72, 548);

  return canvas;
}

export function downloadMatchPosterPng(
  summary: PosterSummaryInput,
  nicknameMap: Record<string, string>,
  unlockedBadgesCount = 0
): string {
  const canvas = renderMatchPosterCanvas(
    summary,
    nicknameMap,
    unlockedBadgesCount
  );
  const filename = formatPosterFilename(summary.goals, summary.score);
  const dataUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return filename;
}
