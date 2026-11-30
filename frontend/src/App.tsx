import { useCallback, useEffect, useId, useState } from "react";
import {
  ArrowUpRight,
  Coins,
  ExternalLink,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Wallet,
} from "lucide-react";
import {
  checkAccountFunded,
  CONTRACT_ID,
  EXPLORER_CONTRACT_URL,
  fetchArenaOverview,
  fetchPlayerState,
  forfeitSeriesTx,
  fundTestnetAccount,
  kickPenaltyTx,
  seedPrizePotTx,
  settleSeriesTx,
  shortenAddress,
  startSeriesTx,
  STELLAR_LAB_URL,
  stroopsToXlm,
  type AimZone,
  type RawActiveSeries,
  type RawKickRecord,
  type RawLastRecap,
  type RawPlayerCareer,
  type ShotPowerMode,
} from "./lib/penalesContract";
import {
  CAREER_MAX_LEDGERS,
  INSTANCE_MAX_LEDGERS,
  inspectContractTtls,
  RECAP_MAX_LEDGERS,
  SERIES_MAX_LEDGERS,
  type LiveTtlSnapshot,
} from "./lib/ttlInspector";
import { useStellarWallet } from "./hooks/useStellarWallet";
import { CopyIdButton } from "./components/CopyIdButton";
import { PitchArena } from "./components/PitchArena";
import { TtlMonitorPanel } from "./components/TtlMonitorPanel";
import { CareerAndLeaderboard } from "./components/CareerAndLeaderboard";

interface UiNotice {
  kind: "success" | "error";
  text: string;
  txHash?: string;
}

export function App() {
  const wallet = useStellarWallet();
  const contractCodeId = useId();

  const [prizePotXlm, setPrizePotXlm] = useState(15);
  const [entryFeeXlm, setEntryFeeXlm] = useState(1);
  const [totalSeries, setTotalSeries] = useState(1);
  const [totalGoals, setTotalGoals] = useState(2);
  const [leaderboard, setLeaderboard] = useState<
    Array<{
      player: string;
      bestScore: number;
      totalGoals: number;
      seriesWon: number;
      perfectFives: number;
    }>
  >([]);

  const [activeSeries, setActiveSeries] = useState<RawActiveSeries | null>(null);
  const [lastRecap, setLastRecap] = useState<RawLastRecap | null>(null);
  const [career, setCareer] = useState<RawPlayerCareer | null>(null);
  const [lastKick, setLastKick] = useState<RawKickRecord | null>(null);

  const [withPotMode, setWithPotMode] = useState<boolean>(false);
  const [selectedAim, setSelectedAim] = useState<AimZone>(0);
  const [selectedPower, setSelectedPower] = useState<ShotPowerMode>(0);

  const [accountFunded, setAccountFunded] = useState<boolean | null>(null);
  const [xlmBalance, setXlmBalance] = useState<number>(0);

  const [ttlSnapshot, setTtlSnapshot] = useState<LiveTtlSnapshot>({
    latestLedger: 0,
    inspectedPlayer: CONTRACT_ID,
    entries: [
      {
        id: "series",
        tier: "Temporary",
        keyLabel: "DataKey::Series(player) · Tanda en cancha",
        active: false,
        liveUntilLedger: null,
        remainingLedgers: 0,
        maxTargetLedgers: SERIES_MAX_LEDGERS,
        percentRemaining: 0,
        humanRemaining: "Sin tanda abierta",
        policyNote:
          "Se crea al abrir tanda, se extiende en cada kick() y se borra al liquidar o caducar sin costo de archivo.",
      },
      {
        id: "recap",
        tier: "Temporary",
        keyLabel: "DataKey::Recap(player) · Repetición 24h",
        active: true,
        liveUntilLedger: null,
        remainingLedgers: RECAP_MAX_LEDGERS,
        maxTargetLedgers: RECAP_MAX_LEDGERS,
        percentRemaining: 100,
        humanRemaining: "~24.0 horas",
        policyNote:
          "Guarda los 5 tiros recién jugados por ~24h (17,280 ledgers) y luego expira automáticamente.",
      },
      {
        id: "career",
        tier: "Persistent",
        keyLabel: "DataKey::Career(player) · Trofeos y carrera",
        active: true,
        liveUntilLedger: null,
        remainingLedgers: CAREER_MAX_LEDGERS,
        maxTargetLedgers: CAREER_MAX_LEDGERS,
        percentRemaining: 100,
        humanRemaining: "~120.0 días",
        policyNote:
          "Récord histórico irremplazable: cada settle_series() lo extiende a ~120 días (2,073,600 ledgers).",
      },
      {
        id: "instance",
        tier: "Instance",
        keyLabel: "ContractInstance · Pozo XLM y Top 5",
        active: true,
        liveUntilLedger: null,
        remainingLedgers: INSTANCE_MAX_LEDGERS,
        maxTargetLedgers: INSTANCE_MAX_LEDGERS,
        percentRemaining: 100,
        humanRemaining: "~30.0 días",
        policyNote:
          "Comparte 1 único TTL económico con el Wasm del contrato (~30 días = 518,400 ledgers).",
      },
    ],
  });
  const [isLoadingTtl, setIsLoadingTtl] = useState(false);

  const [busyOp, setBusyOp] = useState<string | null>(null);
  const [notice, setNotice] = useState<UiNotice | null>(null);

  const refreshAll = useCallback(
    async (playerAddr?: string | null) => {
      const addr = playerAddr ?? wallet.address;
      setIsLoadingTtl(true);
      try {
        const [arena, ttl] = await Promise.all([
          fetchArenaOverview(),
          inspectContractTtls(addr),
        ]);
        setPrizePotXlm(arena.prizePotXlm);
        setEntryFeeXlm(arena.entryFeeXlm);
        setTotalSeries(arena.totalSeries);
        setTotalGoals(arena.totalGoals);
        setLeaderboard(arena.leaderboard);
        setTtlSnapshot(ttl);

        if (addr) {
          const [acct, pState] = await Promise.all([
            checkAccountFunded(addr),
            fetchPlayerState(addr),
          ]);
          setAccountFunded(acct.funded);
          setXlmBalance(acct.xlmBalance);
          setActiveSeries(pState.activeSeries);
          setLastRecap(pState.lastRecap);
          setCareer(pState.career);
          if (pState.activeSeries && pState.activeSeries.kicks.length > 0) {
            setLastKick(
              pState.activeSeries.kicks[pState.activeSeries.kicks.length - 1]
            );
          }
        } else {
          setAccountFunded(null);
          setXlmBalance(0);
          setActiveSeries(null);
          setLastRecap(null);
          setCareer(null);
        }
      } catch {
        // Keep current snapshot if offline
      } finally {
        setIsLoadingTtl(false);
      }
    },
    [wallet.address]
  );

  useEffect(() => {
    void refreshAll(wallet.address);
  }, [refreshAll, wallet.address]);

  const handleFriendbot = async () => {
    if (!wallet.address || busyOp) return;
    setBusyOp("friendbot");
    setNotice(null);
    try {
      await fundTestnetAccount(wallet.address);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: "Friendbot acreditó 10,000 XLM de prueba en tu wallet Testnet.",
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo fondear con Friendbot.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleStartSeries = async () => {
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("start");
    setNotice(null);
    try {
      const { series, txHash } = await startSeriesTx(
        wallet.address,
        withPotMode,
        wallet.signTransaction
      );
      setActiveSeries(series);
      setLastKick(null);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: withPotMode
          ? `Tanda por el Pozo abierta (${entryFeeXlm.toFixed(2)} XLM aportado). ¡Pateá tus 5 penales!`
          : "Tanda Libre abierta en Temporary::Series. ¡Elegí ángulo y pateá!",
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo iniciar la tanda en Testnet.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleShoot = async () => {
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("kick");
    setNotice(null);
    try {
      const { record, txHash } = await kickPenaltyTx(
        wallet.address,
        selectedAim,
        selectedPower,
        wallet.signTransaction
      );
      setLastKick(record);
      await refreshAll(wallet.address);
      if (record.kick_number === 5) {
        setNotice({
          kind: "success",
          text: "¡Completaste los 5 penales! Liquidá la tanda para guardar tu récord en Persistent::Career y cobrar tu premio.",
          txHash,
        });
      }
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo ejecutar el penal en Soroban.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleSettle = async () => {
    if (!wallet.address || busyOp) return;
    setBusyOp("settle");
    setNotice(null);
    try {
      const { summary, txHash } = await settleSeriesTx(
        wallet.address,
        wallet.signTransaction
      );
      const wonXlm = stroopsToXlm(summary.payout);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text:
          wonXlm > 0
            ? `¡Victoria ${summary.goals}/5! Ganaste ${wonXlm.toFixed(2)} XLM del pozo y extendiste tu carrera a 120 días.`
            : `Tanda registrada (${summary.goals}/5 goles · ${summary.score} pts). Tu perfil Persistent::Career renovó su TTL a 120 días.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo liquidar la tanda.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleForfeit = async () => {
    if (!wallet.address || busyOp) return;
    setBusyOp("forfeit");
    setNotice(null);
    try {
      const txHash = await forfeitSeriesTx(
        wallet.address,
        wallet.signTransaction
      );
      setActiveSeries(null);
      setLastKick(null);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: "Tanda descartada y eliminada de Temporary::Series.",
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo descartar la tanda.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleSeedPot = async () => {
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("seed");
    setNotice(null);
    try {
      const { newPotXlm, txHash } = await seedPrizePotTx(
        wallet.address,
        5,
        wallet.signTransaction
      );
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: `¡Sumaste 5.00 XLM al pozo comunitario! Nuevo pozo: ${newPotXlm.toFixed(2)} XLM.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo nutrir el pozo en XLM.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const kicks = activeSeries?.kicks ?? [];
  const hasActiveSeries = Boolean(activeSeries);
  const seriesComplete = Boolean(activeSeries && activeSeries.kicks_taken >= 5);

  return (
    <div className="app-shell">
      <header className="stadium-header">
        <div className="container stadium-header__inner">
          <div className="brand-lockup">
            <h1 className="brand-title">Tanda de Penales CR</h1>
            <span className="brand-tag">Soroban Testnet</span>
          </div>

          <div className="header-actions">
            <div className="contract-chip">
              <span>Contrato:</span>
              <span id={contractCodeId} className="sr-only">
                {CONTRACT_ID}
              </span>
              <code>{shortenAddress(CONTRACT_ID, 6, 5)}</code>
              <CopyIdButton
                targetId={contractCodeId}
                ariaLabel="Copiar dirección del contrato en Testnet"
              />
            </div>

            {wallet.address && (
              <button
                type="button"
                className="btn-secondary-sm"
                disabled={busyOp === "friendbot"}
                onClick={() => void handleFriendbot()}
              >
                <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
                <span>
                  {busyOp === "friendbot"
                    ? "Fondeando…"
                    : accountFunded === false
                      ? "Activar con Friendbot"
                      : `${xlmBalance.toFixed(1)} XLM · +Friendbot`}
                </span>
              </button>
            )}

            <button
              type="button"
              className="btn-wallet"
              disabled={wallet.isConnecting}
              onClick={wallet.address ? wallet.disconnect : wallet.connect}
            >
              <Wallet size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>
                {wallet.address
                  ? `${wallet.walletName ? `${wallet.walletName}: ` : ""}${shortenAddress(wallet.address, 5, 4)}`
                  : "Conectar Wallet"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="container stadium-main">
        <p className="hero-pitch-tagline">
          Pateá una tanda de <strong>5 penales</strong> eligiendo ángulo y
          potencia contra el portero de Soroban: cada tiro vivo extiende el TTL
          de tu sesión <code>temporary()</code>, y al liquidar guardás tus
          trofeos en <code>persistent()</code> o cobrás el pozo acumulado en XLM.
        </p>

        {(wallet.error || notice) && (
          <div
            className={`tx-alert${
              wallet.error || notice?.kind === "error" ? " tx-alert--error" : ""
            }`}
            role={wallet.error || notice?.kind === "error" ? "alert" : "status"}
            aria-live={
              wallet.error || notice?.kind === "error" ? "assertive" : "polite"
            }
          >
            <div className="tx-alert__content">
              <strong>
                {wallet.error || notice?.kind === "error"
                  ? "Atención:"
                  : "En cancha:"}
              </strong>
              <span>{wallet.error || notice?.text}</span>
              {notice?.txHash && (
                <a
                  href={`https://stellar.expert/explorer/testnet/tx/${notice.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="tx-alert__link"
                >
                  Ver transacción en Stellar Expert
                  <ArrowUpRight size={15} strokeWidth={2.2} aria-hidden="true" />
                </a>
              )}
            </div>
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => {
                wallet.clearError();
                setNotice(null);
              }}
            >
              Cerrar
            </button>
          </div>
        )}

        <div className="arena-grid">
          <PitchArena
            selectedAim={selectedAim}
            selectedPower={selectedPower}
            onSelectAim={setSelectedAim}
            onSelectPower={setSelectedPower}
            onShoot={() => void handleShoot()}
            hasActiveSeries={hasActiveSeries}
            seriesComplete={seriesComplete}
            isShooting={busyOp === "kick"}
            kicks={kicks}
            lastKick={lastKick}
            currentGoals={activeSeries?.goals ?? 0}
            currentScore={activeSeries?.score ?? 0}
            currentStreak={activeSeries?.current_streak ?? 0}
          />

          <aside className="panel-card booth-stack" aria-label="Cabina de partido y pozo en XLM">
            <div className="pot-hero-box">
              <div>
                <span className="pot-hero-box__label">
                  POZO ACUMULADO EN TESTNET
                </span>
                <strong className="pot-hero-box__amount">
                  {prizePotXlm.toFixed(2)} XLM
                </strong>
              </div>
              <Trophy
                size={34}
                strokeWidth={1.9}
                color="#f5b82e"
                aria-hidden="true"
              />
            </div>

            {seriesComplete && activeSeries ? (
              <div className="settle-callout">
                <h3>
                  ¡Tanda completada: {activeSeries.goals}/5 goles (
                  {activeSeries.score} pts)!
                </h3>
                <p>
                  {activeSeries.with_pot && activeSeries.goals >= 3
                    ? "¡Ganaste premio del pozo en XLM! Firmá settle_series() para recibir tus XLM y grabar tu récord."
                    : "Firmá settle_series() para guardar tus estadísticas en Persistent::Career (120 días TTL) y liberar la sesión temporal."}
                </p>
                <button
                  type="button"
                  className="btn-settle"
                  disabled={busyOp === "settle"}
                  onClick={() => void handleSettle()}
                >
                  {busyOp === "settle" && (
                    <span className="spinner-dot" aria-hidden="true" />
                  )}
                  <span>
                    {busyOp === "settle"
                      ? "Liquidando tanda en Soroban…"
                      : activeSeries.with_pot && activeSeries.goals >= 3
                        ? "Cobrar premio XLM y guardar récord"
                        : "Guardar récord y cerrar tanda"}
                  </span>
                </button>
              </div>
            ) : !hasActiveSeries ? (
              <>
                <div
                  className="mode-selector"
                  role="radiogroup"
                  aria-label="Modo de juego"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!withPotMode}
                    className={`mode-card${!withPotMode ? " mode-card--selected" : ""}`}
                    onClick={() => setWithPotMode(false)}
                  >
                    <strong>Modo Libre (0 XLM)</strong>
                    <span>Jugá por puntos, trofeos y ranking sin entrada.</span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={withPotMode}
                    className={`mode-card${withPotMode ? " mode-card--selected" : ""}`}
                    onClick={() => setWithPotMode(true)}
                  >
                    <strong>Modo Pozo ({entryFeeXlm.toFixed(0)} XLM)</strong>
                    <span>Aportás al pozo y ganás XLM con 3, 4 o 5 goles.</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="btn-action-gold"
                  disabled={busyOp === "start"}
                  onClick={() => void handleStartSeries()}
                >
                  {busyOp === "start" ? (
                    <span className="spinner-dot" aria-hidden="true" />
                  ) : (
                    <Play size={18} strokeWidth={2.3} aria-hidden="true" />
                  )}
                  <span>
                    {busyOp === "start"
                      ? "Abriendo tanda en Soroban…"
                      : !wallet.address
                        ? "Conectar wallet para entrar a cancha"
                        : withPotMode
                          ? `Abrir tanda por el Pozo (${entryFeeXlm.toFixed(0)} XLM)`
                          : "Abrir tanda de 5 penales (Libre)"}
                  </span>
                </button>
              </>
            ) : (
              <div className="settle-callout">
                <h3>
                  <Flame
                    size={17}
                    strokeWidth={2.2}
                    style={{ verticalAlign: "-3px", marginRight: "6px" }}
                    aria-hidden="true"
                  />
                  Tanda en curso ({activeSeries?.kicks_taken}/5 tiros)
                </h3>
                <p>
                  Tu sesión vive en <code>Temporary::Series</code>. Elegí ángulo
                  en el arco y hacé clic en <strong>Patear penal</strong> para
                  anotar y renovar su TTL.
                </p>
              </div>
            )}

            <ul className="payout-rules-list" aria-label="Tabla de premios del Modo Pozo">
              <li>
                <span>3 goles (Bronce)</span>
                <strong>Recuperás 1.0x ({entryFeeXlm.toFixed(2)} XLM)</strong>
              </li>
              <li>
                <span>4 goles (Plata)</span>
                <strong>Ganás 1.5x ({(entryFeeXlm * 1.5).toFixed(2)} XLM)</strong>
              </li>
              <li>
                <span>5/5 goles (Oro Perfecto)</span>
                <strong>
                  50% del pozo ({Math.max(entryFeeXlm * 2.5, prizePotXlm / 2).toFixed(2)} XLM)
                </strong>
              </li>
              <li>
                <span>Partidas globales / goles</span>
                <strong>
                  {totalSeries} tandas · {totalGoals} goles
                </strong>
              </li>
            </ul>

            <div className="booth-footer-actions">
              <button
                type="button"
                className="btn-secondary-sm"
                disabled={busyOp === "seed"}
                onClick={() => void handleSeedPot()}
              >
                <Coins size={15} strokeWidth={2} aria-hidden="true" />
                <span>
                  {busyOp === "seed" ? "Enviando…" : "Patrocinar +5 XLM al pozo"}
                </span>
              </button>

              {hasActiveSeries && !seriesComplete && (
                <button
                  type="button"
                  className="btn-secondary-sm"
                  disabled={busyOp === "forfeit"}
                  onClick={() => void handleForfeit()}
                >
                  <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Descartar tanda</span>
                </button>
              )}
            </div>
          </aside>
        </div>

        <TtlMonitorPanel
          ttlSnapshot={ttlSnapshot}
          isLoading={isLoadingTtl}
          onRefresh={() => void refreshAll(wallet.address)}
        />

        <CareerAndLeaderboard
          walletAddress={wallet.address}
          career={career}
          lastRecap={lastRecap}
          leaderboard={leaderboard}
        />
      </main>

      <footer className="stadium-footer">
        <div className="container stadium-footer__inner">
          <span>
            <strong>Tanda de Penales CR</strong> · Minijuego on-chain con TTL de
            3 capas en Stellar Soroban Testnet.
          </span>
          <nav className="footer-links" aria-label="Enlaces del contrato">
            <a href={STELLAR_LAB_URL} target="_blank" rel="noreferrer">
              Inspeccionar en Stellar Lab{" "}
              <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
            </a>
            <a href={EXPLORER_CONTRACT_URL} target="_blank" rel="noreferrer">
              Historial en Stellar Expert{" "}
              <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
            </a>
            <a
              href="https://github.com/frarojas/penales-cr-soroban"
              target="_blank"
              rel="noreferrer"
            >
              Repositorio GitHub{" "}
              <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
