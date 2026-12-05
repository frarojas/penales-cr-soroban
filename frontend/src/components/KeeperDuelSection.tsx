import { useState } from "react";
import {
  Check,
  Clock,
  Eye,
  Hand,
  KeyRound,
  Link2,
  Lock,
  Shield,
  Swords,
  Trophy,
  XCircle,
} from "lucide-react";
import {
  AIM_ZONE_LABELS,
  encodeKeeperDuelBackupCode,
  formatPlayerLabel,
  loadKeeperDuelSecret,
  parseKeeperDuelBackupCode,
  shortenAddress,
  stroopsToXlm,
  type AimZone,
  type RawKeeperDuel,
  type ShotPowerMode,
} from "../lib/penalesMeta";

interface KeeperDuelSectionProps {
  walletAddress: string | null;
  openKeeperDuels: RawKeeperDuel[];
  activeKeeperDuel: RawKeeperDuel | null;
  latestLedger: number | null;
  nicknameMap: Record<string, string>;
  isBusy: boolean;
  onCreateKeeperDuel: (
    aims: AimZone[],
    powers: ShotPowerMode[],
    stakeXlm: number
  ) => void;
  onAcceptKeeperDuel: (kduel: RawKeeperDuel, dives: AimZone[]) => void;
  onRevealKeeperDuel: (
    kduelId: bigint,
    backupOverride?: {
      aims: AimZone[];
      powers: ShotPowerMode[];
      saltHex: string;
    }
  ) => void;
  onCancelKeeperDuel: (kduelId: bigint) => void;
  onClaimKeeperDuelTimeout: (kduelId: bigint) => void;
  onSelectKeeperDuel: (kduel: RawKeeperDuel | null) => void;
}

const ZONE_LIST: AimZone[] = [0, 1, 2, 3, 4];

function buildKeeperDuelShareUrl(kduelId: bigint | number): string {
  if (typeof window === "undefined") {
    return `https://frarojas.github.io/penales-cr-soroban/?kduel=${kduelId}`;
  }
  const url = new URL(window.location.href);
  url.searchParams.delete("duel");
  url.searchParams.set("kduel", String(kduelId));
  return url.toString();
}

export function KeeperDuelSection({
  walletAddress,
  openKeeperDuels,
  activeKeeperDuel,
  latestLedger,
  nicknameMap,
  isBusy,
  onCreateKeeperDuel,
  onAcceptKeeperDuel,
  onRevealKeeperDuel,
  onCancelKeeperDuel,
  onClaimKeeperDuelTimeout,
  onSelectKeeperDuel,
}: KeeperDuelSectionProps) {
  const [aims, setAims] = useState<AimZone[]>([0, 3, 2, 1, 4]);
  const [powers, setPowers] = useState<ShotPowerMode[]>([0, 1, 0, 0, 1]);
  const [stakeXlm, setStakeXlm] = useState<number>(0);

  const [defendTarget, setDefendTarget] = useState<RawKeeperDuel | null>(null);
  const [dives, setDives] = useState<AimZone[]>([0, 2, 3, 1, 4]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [backupInput, setBackupInput] = useState("");

  const inspectedDuel = defendTarget ?? activeKeeperDuel;
  const savedSecret = inspectedDuel
    ? loadKeeperDuelSecret(inspectedDuel.kduel_id)
    : null;
  const parsedBackup = backupInput.trim()
    ? parseKeeperDuelBackupCode(backupInput)
    : null;

  const revealLedgersLeft =
    inspectedDuel &&
    inspectedDuel.status === 1 &&
    latestLedger &&
    inspectedDuel.reveal_deadline_ledger > 0
      ? Math.max(0, inspectedDuel.reveal_deadline_ledger - latestLedger)
      : null;
  const revealHoursLeft =
    revealLedgersLeft !== null ? (revealLedgersLeft * 5) / 3_600 : null;
  const canClaimTimeout = Boolean(
    inspectedDuel &&
      inspectedDuel.status === 1 &&
      walletAddress &&
      inspectedDuel.keeper === walletAddress &&
      latestLedger &&
      latestLedger > inspectedDuel.reveal_deadline_ledger
  );

  const handleCopyLink = async (id: bigint) => {
    try {
      await navigator.clipboard.writeText(buildKeeperDuelShareUrl(id));
      setCopiedId(String(id));
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyBackup = async () => {
    if (!savedSecret) return;
    try {
      await navigator.clipboard.writeText(
        encodeKeeperDuelBackupCode(savedSecret)
      );
      setCopiedBackup(true);
      window.setTimeout(() => setCopiedBackup(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      className="clubhouse-keeper-duel"
      aria-labelledby="keeper-duel-heading"
    >
      <div className="section-head">
        <div className="section-head__title-group">
          <h2 id="keeper-duel-heading" className="section-title">
            <Hand size={22} strokeWidth={2.2} aria-hidden="true" />
            <span>Reto Keylor 1v1 · ¡Atajá vos! (Commit-Reveal SHA-256)</span>
          </h2>
          <p className="section-desc">
            PvP real de mente contra mente en Soroban: el pateador sella sus 5
            tiros con hash <code>SHA-256</code>, el retador se pone los guantes
            y elige 5 vuelos, y al revelar gana el pateador con{" "}
            <strong>4+ goles</strong> o el portero con{" "}
            <strong>2+ atajadas</strong>.
          </p>
        </div>
        <span className="lobby-count-pill">
          {openKeeperDuels.length}{" "}
          {openKeeperDuels.length === 1 ? "abierto" : "abiertos"}
        </span>
      </div>

      {/* Active / Selected Keeper Duel Banner (from ?kduel=<id> or Lobby click) */}
      {inspectedDuel && (
        <div className="kduel-active-box">
          <div className="kduel-active-box__head">
            <div className="duel-lobby-row__top">
              <span className="duel-lobby-id">
                Reto Keylor #{String(inspectedDuel.kduel_id)}
              </span>
              <span className="duel-stake-tag">
                {inspectedDuel.stake > 0n
                  ? `${stroopsToXlm(inspectedDuel.stake).toFixed(2)} XLM`
                  : "Amistoso"}
              </span>
              <span className="duel-diff-pill duel-diff-pill--keylor">
                <Lock size={12} strokeWidth={2.3} aria-hidden="true" />
                <span>
                  {inspectedDuel.status === 0
                    ? "Esperando Portero"
                    : inspectedDuel.status === 1
                      ? "Esperando Revelación SHA-256"
                      : inspectedDuel.status === 2
                        ? "Resuelto On-Chain"
                        : "Cancelado"}
                </span>
              </span>
            </div>
            <button
              type="button"
              className="btn-lobby-cancel"
              onClick={() => {
                setDefendTarget(null);
                onSelectKeeperDuel(null);
              }}
            >
              Cerrar vista
            </button>
          </div>

          <p className="duel-lobby-row__meta">
            Pateador:{" "}
            <strong>
              {formatPlayerLabel(inspectedDuel.shooter, nicknameMap, 5, 4)}
            </strong>
            {inspectedDuel.keeper && (
              <>
                {" "}
                · Portero (Keylor):{" "}
                <strong>
                  {formatPlayerLabel(inspectedDuel.keeper, nicknameMap, 5, 4)}
                </strong>
              </>
            )}
          </p>

          {/* State 0: Waiting for human goalkeeper */}
          {inspectedDuel.status === 0 &&
            (walletAddress === inspectedDuel.shooter ? (
              <div className="kduel-action-row">
                <button
                  type="button"
                  className="btn-concrete-action"
                  style={{ marginTop: 0 }}
                  onClick={() => void handleCopyLink(inspectedDuel.kduel_id)}
                >
                  {copiedId === String(inspectedDuel.kduel_id) ? (
                    <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                  ) : (
                    <Link2 size={15} strokeWidth={2.3} aria-hidden="true" />
                  )}
                  <span>
                    {copiedId === String(inspectedDuel.kduel_id)
                      ? "¡Enlace copiado!"
                      : "Copiar enlace ?kduel"}
                  </span>
                </button>
                {savedSecret && (
                  <button
                    type="button"
                    className="btn-refresh-ttl"
                    onClick={() => void handleCopyBackup()}
                    title="Guardá este código si querés poder revelar desde otro navegador o dispositivo"
                  >
                    {copiedBackup ? (
                      <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                    ) : (
                      <KeyRound size={15} strokeWidth={2.2} aria-hidden="true" />
                    )}
                    <span>
                      {copiedBackup
                        ? "¡Código copiado!"
                        : "Copiar respaldo SHA-256"}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-lobby-cancel"
                  disabled={isBusy}
                  onClick={() => onCancelKeeperDuel(inspectedDuel.kduel_id)}
                >
                  <XCircle size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>Cancelar y recuperar XLM</span>
                </button>
              </div>
            ) : (
              <div className="kduel-planner">
                <h3 className="recap-band__title">
                  Elegí tus 5 vuelos como Portero Keylor (atajá 2+ para ganar):
                </h3>
                <div className="kduel-kicks-grid">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <div key={idx} className="kduel-kick-card">
                      <span className="kduel-kick-card__num">
                        Penal #{idx + 1}
                      </span>
                      <select
                        aria-label={`Vuelo del portero para penal ${idx + 1}`}
                        className="kduel-select"
                        value={dives[idx]}
                        onChange={(e) => {
                          const next = [...dives];
                          next[idx] = Number(e.target.value) as AimZone;
                          setDives(next);
                        }}
                      >
                        {ZONE_LIST.map((z) => (
                          <option key={z} value={z}>
                            {AIM_ZONE_LABELS[z]}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div className="kduel-action-row">
                  <button
                    type="button"
                    className="btn-lobby-accept"
                    disabled={isBusy}
                    onClick={() => onAcceptKeeperDuel(inspectedDuel, dives)}
                  >
                    <Shield size={16} strokeWidth={2.3} aria-hidden="true" />
                    <span>
                      {walletAddress
                        ? `Guardar 5 Atajadas (${
                            inspectedDuel.stake > 0n
                              ? `${stroopsToXlm(inspectedDuel.stake).toFixed(0)} XLM`
                              : "Amistoso"
                          })`
                        : "Conectar Wallet para Atajar"}
                    </span>
                  </button>
                </div>
              </div>
            ))}

          {/* State 1: Waiting for Shooter SHA-256 Reveal (with backup-code import + 24h keeper timeout claim) */}
          {inspectedDuel.status === 1 && (
            <div className="kduel-reveal-zone">
              {walletAddress === inspectedDuel.shooter ? (
                savedSecret ? (
                  <div className="kduel-action-row">
                    <button
                      type="button"
                      className="btn-lobby-accept"
                      disabled={isBusy}
                      onClick={() => onRevealKeeperDuel(inspectedDuel.kduel_id)}
                    >
                      <Eye size={16} strokeWidth={2.3} aria-hidden="true" />
                      <span>
                        Revelar mis 5 tiros (verificar SHA-256 y cobrar)
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn-refresh-ttl"
                      onClick={() => void handleCopyBackup()}
                    >
                      {copiedBackup ? (
                        <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                      ) : (
                        <KeyRound
                          size={15}
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {copiedBackup
                          ? "¡Código copiado!"
                          : "Copiar respaldo SHA-256"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="kduel-backup-import">
                    <p className="duel-lobby-row__meta">
                      ¿Creaste este reto desde otro dispositivo? Pegá tu código
                      de respaldo (<code>PCR5-…</code>) para revelar en cadena:
                    </p>
                    <div className="nickname-form__row" style={{ marginTop: "8px" }}>
                      <input
                        type="text"
                        className="nickname-form__input"
                        placeholder="PCR5-03214-01001-…"
                        aria-label="Código de respaldo SHA-256"
                        value={backupInput}
                        onChange={(e) => setBackupInput(e.target.value)}
                        disabled={isBusy}
                      />
                      <button
                        type="button"
                        className="btn-lobby-accept"
                        disabled={isBusy || !parsedBackup}
                        onClick={() => {
                          if (parsedBackup) {
                            onRevealKeeperDuel(
                              inspectedDuel.kduel_id,
                              parsedBackup
                            );
                          }
                        }}
                      >
                        <Eye size={15} strokeWidth={2.3} aria-hidden="true" />
                        <span>Revelar</span>
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="kduel-action-row">
                  <p className="duel-lobby-row__meta">
                    ¡Tus 5 vuelos quedaron grabados en Soroban! Esperando que{" "}
                    <strong>
                      {formatPlayerLabel(
                        inspectedDuel.shooter,
                        nicknameMap,
                        4,
                        4
                      )}
                    </strong>{" "}
                    revele sus tiros
                    {revealHoursLeft !== null
                      ? revealHoursLeft > 0
                        ? ` (quedan ~${revealHoursLeft.toFixed(1)} h).`
                        : " (¡plazo de 24 h vencido!)."
                      : "."}
                  </p>
                  {walletAddress === inspectedDuel.keeper && (
                    <button
                      type="button"
                      className="btn-lobby-accept"
                      disabled={isBusy || !canClaimTimeout}
                      onClick={() =>
                        onClaimKeeperDuelTimeout(inspectedDuel.kduel_id)
                      }
                      title={
                        canClaimTimeout
                          ? "El pateador no reveló en 24h: cobrá la victoria y la apuesta"
                          : "Se habilita automáticamente si el pateador no revela en 24h"
                      }
                    >
                      <Clock size={15} strokeWidth={2.3} aria-hidden="true" />
                      <span>
                        {canClaimTimeout
                          ? "Reclamar victoria por timeout"
                          : "Timeout 24h en espera"}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* State 2: Resolved Commit-Reveal Showdown */}
          {inspectedDuel.status === 2 && (
            <div className="kduel-resolved-box">
              <div className="summary-duel-box__head">
                <Trophy size={17} strokeWidth={2.2} aria-hidden="true" />
                <strong>
                  Ganador:{" "}
                  {formatPlayerLabel(inspectedDuel.winner, nicknameMap, 5, 4)} ·{" "}
                  {inspectedDuel.shooter_goals} goles /{" "}
                  {inspectedDuel.keeper_saves} atajadas
                </strong>
              </div>
              {inspectedDuel.kicks.length > 0 && (
                <div className="recap-chips" style={{ marginTop: "10px" }}>
                  {inspectedDuel.kicks.map((k) => (
                    <span
                      key={k.kick_number}
                      className={`recap-chip recap-chip--${
                        k.outcome === 0
                          ? "goal"
                          : k.outcome === 2
                            ? "post"
                            : "saved"
                      }`}
                    >
                      #{k.kick_number}{" "}
                      {AIM_ZONE_LABELS[k.aim as AimZone] ?? "?"} vs 🧤
                      {AIM_ZONE_LABELS[k.keeper_dive as AimZone] ?? "?"} →{" "}
                      {k.outcome === 0
                        ? "Gol"
                        : k.outcome === 2
                          ? "Palo"
                          : "Atajada"}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="kduel-two-col">
        {/* Column 1: Create new Commit-Reveal Shooter Challenge */}
        <div className="kduel-planner">
          <h3 className="recap-band__title">
            1. Sellá 5 tiros secretos como Pateador (ganás con 4+ goles)
          </h3>
          <div className="kduel-kicks-grid">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="kduel-kick-card">
                <span className="kduel-kick-card__num">Tiro #{idx + 1}</span>
                <select
                  aria-label={`Zona secreta tiro ${idx + 1}`}
                  className="kduel-select"
                  value={aims[idx]}
                  onChange={(e) => {
                    const next = [...aims];
                    next[idx] = Number(e.target.value) as AimZone;
                    setAims(next);
                  }}
                >
                  {ZONE_LIST.map((z) => (
                    <option key={z} value={z}>
                      {AIM_ZONE_LABELS[z]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`kduel-pow-toggle${
                    powers[idx] === 1 ? " kduel-pow-toggle--blast" : ""
                  }`}
                  onClick={() => {
                    const next = [...powers];
                    next[idx] = next[idx] === 1 ? 0 : 1;
                    setPowers(next);
                  }}
                >
                  {powers[idx] === 1 ? "Fierrazo" : "Colocado"}
                </button>
              </div>
            ))}
          </div>

          <div className="kduel-create-footer">
            <div
              className="kduel-stake-group"
              role="group"
              aria-label="Apuesta del Reto Keylor"
            >
              {[0, 1, 5].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`kduel-stake-btn${
                    stakeXlm === amt ? " kduel-stake-btn--active" : ""
                  }`}
                  onClick={() => setStakeXlm(amt)}
                >
                  {amt === 0 ? "Amistoso" : `${amt} XLM`}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn-concrete-action"
              style={{ marginTop: 0 }}
              disabled={isBusy}
              onClick={() => onCreateKeeperDuel(aims, powers, stakeXlm)}
            >
              <Lock size={15} strokeWidth={2.3} aria-hidden="true" />
              <span>
                {walletAddress
                  ? `Sellar SHA-256 (${stakeXlm === 0 ? "0 XLM" : `${stakeXlm} XLM`})`
                  : "Conectar para Sellar Reto"}
              </span>
            </button>
          </div>
        </div>

        {/* Column 2: Open Keeper Duels waiting for a human Goalkeeper */}
        <div className="kduel-open-col">
          <h3 className="recap-band__title">
            2. Retos abiertos esperando portero humano
          </h3>
          {openKeeperDuels.length === 0 ? (
            <div className="empty-locker">
              <p>
                No hay Retos Keylor abiertos ahora mismo. Sellá tus 5 tiros a la
                izquierda para crear el primero y desafiar a un amigo a
                atajártelos.
              </p>
            </div>
          ) : (
            <ul className="duel-lobby-list">
              {openKeeperDuels.map((kd) => {
                const isMine = walletAddress === kd.shooter;
                const stake = stroopsToXlm(kd.stake);
                return (
                  <li key={String(kd.kduel_id)} className="duel-lobby-row">
                    <div className="duel-lobby-row__info">
                      <div className="duel-lobby-row__top">
                        <span className="duel-lobby-id">
                          Reto #{String(kd.kduel_id)}
                        </span>
                        <span className="duel-stake-tag">
                          {stake > 0 ? `${stake.toFixed(2)} XLM` : "Amistoso"}
                        </span>
                      </div>
                      <p className="duel-lobby-row__meta">
                        Pateador:{" "}
                        <strong>
                          {formatPlayerLabel(kd.shooter, nicknameMap, 5, 4)}
                        </strong>{" "}
                        <code>({shortenAddress(kd.shooter, 4, 4)})</code>
                      </p>
                    </div>
                    <div className="duel-lobby-row__action">
                      {isMine ? (
                        <button
                          type="button"
                          className="btn-lobby-cancel"
                          onClick={() => setDefendTarget(kd)}
                        >
                          <Link2 size={15} strokeWidth={2.2} aria-hidden="true" />
                          <span>Gestionar</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-lobby-accept"
                          onClick={() => setDefendTarget(kd)}
                        >
                          <Swords size={15} strokeWidth={2.3} aria-hidden="true" />
                          <span>¡Atajar!</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
