import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import {
  checkAccountFunded,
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
  inspectContractTtls,
  type LiveTtlSnapshot,
} from "./lib/ttlInspector";
import {
  playKickStrikeSound,
  playShotOutcomeSound,
  playWhistleSound,
} from "./lib/stadiumAudio";
import { useStellarWallet } from "./hooks/useStellarWallet";
import { PitchArena } from "./components/PitchArena";
import { TtlMonitorPanel } from "./components/TtlMonitorPanel";
import { CareerAndLeaderboard } from "./components/CareerAndLeaderboard";

type ArenaPlayMode = "warmup" | "free" | "pot";

interface UiNotice {
  kind: "success" | "error";
  text: string;
  txHash?: string;
}

interface WarmupSeriesState {
  kicks: RawKickRecord[];
  goals: number;
  score: number;
  streak: number;
}

function simulateWarmupKick(
  kickNumber: number,
  aim: AimZone,
  power: ShotPowerMode,
  currentStreak: number
): { record: RawKickRecord; nextStreak: number } {
  const keeperDive = Math.floor(Math.random() * 3) as AimZone;
  const roll = Math.floor(Math.random() * 100);

  let outcome: 0 | 1 | 2 = 1;
  let basePoints = 0;

  if (power === 0) {
    if (aim === keeperDive) {
      outcome = 1;
    } else {
      outcome = 0;
      basePoints = aim === 1 ? 120 : 100;
    }
  } else if (aim === keeperDive) {
    if (roll < 40) {
      outcome = 0;
      basePoints = 160;
    } else {
      outcome = 1;
    }
  } else if (roll < 85) {
    outcome = 0;
    basePoints = 160;
  } else {
    outcome = 2;
  }

  const pointsAwarded =
    outcome === 0 ? basePoints + currentStreak * 25 : 0;
  const nextStreak = outcome === 0 ? currentStreak + 1 : 0;

  return {
    record: {
      kick_number: kickNumber,
      aim,
      power,
      keeper_dive: keeperDive,
      outcome,
      points_awarded: pointsAwarded,
    },
    nextStreak,
  };
}

export function App() {
  const wallet = useStellarWallet();

  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("penales_cr_muted") === "1";
    } catch {
      return false;
    }
  });

  const [arenaMode, setArenaMode] = useState<ArenaPlayMode>("warmup");
  const [warmup, setWarmup] = useState<WarmupSeriesState>({
    kicks: [],
    goals: 0,
    score: 0,
    streak: 0,
  });

  // Honest unfetched defaults until Soroban Testnet RPC responds
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [prizePotXlm, setPrizePotXlm] = useState<number | null>(null);
  const [entryFeeXlm, setEntryFeeXlm] = useState<number>(1);
  const [totalSeries, setTotalSeries] = useState<number | null>(null);
  const [totalGoals, setTotalGoals] = useState<number | null>(null);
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
  const [shotSeq, setShotSeq] = useState<number>(0);

  const [selectedAim, setSelectedAim] = useState<AimZone>(2);
  const [selectedPower, setSelectedPower] = useState<ShotPowerMode>(0);

  const [accountFunded, setAccountFunded] = useState<boolean | null>(null);
  const [xlmBalance, setXlmBalance] = useState<number>(0);

  const [ttlSnapshot, setTtlSnapshot] = useState<LiveTtlSnapshot | null>(null);
  const [isLoadingTtl, setIsLoadingTtl] = useState(true);

  const [busyOp, setBusyOp] = useState<string | null>(null);
  const [notice, setNotice] = useState<UiNotice | null>(null);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("penales_cr_muted", next ? "1" : "0");
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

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
        setOverviewLoaded(true);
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

          if (pState.activeSeries) {
            setArenaMode(pState.activeSeries.with_pot ? "pot" : "free");
            if (pState.activeSeries.kicks.length > 0) {
              setLastKick(
                pState.activeSeries.kicks[pState.activeSeries.kicks.length - 1]
              );
            }
          }
        } else {
          setAccountFunded(null);
          setXlmBalance(0);
          setActiveSeries(null);
          setLastRecap(null);
          setCareer(null);
        }
      } catch {
        // Keep honest state when RPC is unreachable
      } finally {
        setIsLoadingTtl(false);
      }
    },
    [wallet.address]
  );

  useEffect(() => {
    void refreshAll(wallet.address);
  }, [refreshAll, wallet.address]);

  const handleResetWarmup = () => {
    playWhistleSound(muted);
    setWarmup({ kicks: [], goals: 0, score: 0, streak: 0 });
    setLastKick(null);
    setShotSeq(0);
  };

  const handleSelectMode = (nextMode: ArenaPlayMode) => {
    if (activeSeries && nextMode === "warmup") return;
    setArenaMode(nextMode);
    setNotice(null);
    setLastKick(null);
    setShotSeq(0);
  };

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
            : "No se pudo fondear la cuenta con Friendbot.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleStartSeries = async (withPot: boolean) => {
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
        withPot,
        wallet.signTransaction
      );
      playWhistleSound(muted);
      setActiveSeries(series);
      setArenaMode(withPot ? "pot" : "free");
      setLastKick(null);
      setShotSeq(0);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: withPot
          ? `¡Tanda por el Pozo iniciada (${entryFeeXlm.toFixed(2)} XLM en juego)! Arrastrá el balón hacia el arco para patear.`
          : "¡Tanda Oficial Libre iniciada! Arrastrá el balón hacia el ángulo que elijás.",
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo abrir la tanda en Stellar Testnet.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleShoot = async (
    aimOverride?: AimZone,
    powerOverride?: ShotPowerMode
  ) => {
    const aim = aimOverride ?? selectedAim;
    const power = powerOverride ?? selectedPower;
    setSelectedAim(aim);
    setSelectedPower(power);

    if (arenaMode === "warmup" && !activeSeries) {
      if (busyOp || warmup.kicks.length >= 5) return;
      setBusyOp("warmup-kick");
      playKickStrikeSound(muted, power === 1);

      const nextNum = warmup.kicks.length + 1;
      const { record, nextStreak } = simulateWarmupKick(
        nextNum,
        aim,
        power,
        warmup.streak
      );

      window.setTimeout(() => {
        setWarmup((prev) => ({
          kicks: [...prev.kicks, record],
          goals: prev.goals + (record.outcome === 0 ? 1 : 0),
          score: prev.score + record.points_awarded,
          streak: nextStreak,
        }));
        setLastKick(record);
        setShotSeq((n) => n + 1);
        playShotOutcomeSound(muted, record.outcome as 0 | 1 | 2);
        setBusyOp(null);
      }, 160);
      return;
    }

    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (!activeSeries || activeSeries.kicks_taken >= 5 || busyOp) return;

    setBusyOp("kick");
    setNotice(null);
    playKickStrikeSound(muted, power === 1);

    try {
      const { record, txHash } = await kickPenaltyTx(
        wallet.address,
        aim,
        power,
        wallet.signTransaction
      );
      setLastKick(record);
      setShotSeq((n) => n + 1);
      playShotOutcomeSound(muted, record.outcome as 0 | 1 | 2);
      await refreshAll(wallet.address);

      if (record.kick_number === 5) {
        setNotice({
          kind: "success",
          text: "¡Completaste los 5 penales! Cerrá la tanda abajo para guardar tus trofeos y cobrar tu premio XLM.",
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
      playWhistleSound(muted);
      setActiveSeries(null);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text:
          wonXlm > 0
            ? `¡Campeón ${summary.goals}/5! Cobraste ${wonXlm.toFixed(2)} XLM del pozo y tus trofeos quedaron guardados en cadena.`
            : `Tanda oficial registrada (${summary.goals}/5 goles · ${summary.score} pts). Tu historial renovó su vigencia a 120 días.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo cerrar la tanda en Soroban.",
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
      setShotSeq(0);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: "Tanda descartada y cancha liberada.",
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
            : "No se pudo aportar al pozo en XLM.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const isWarmupActive = arenaMode === "warmup" && !activeSeries;
  const displayedKicks = isWarmupActive
    ? warmup.kicks
    : (activeSeries?.kicks ?? []);
  const displayedGoals = isWarmupActive
    ? warmup.goals
    : (activeSeries?.goals ?? 0);
  const displayedScore = isWarmupActive
    ? warmup.score
    : (activeSeries?.score ?? 0);
  const displayedStreak = isWarmupActive
    ? warmup.streak
    : (activeSeries?.current_streak ?? 0);

  const warmupFinished = isWarmupActive && warmup.kicks.length >= 5;
  const onChainComplete = Boolean(activeSeries && activeSeries.kicks_taken >= 5);
  const canShootNow = isWarmupActive
    ? !warmupFinished
    : Boolean(activeSeries && !onChainComplete);

  const jackpotPreviewText =
    prizePotXlm !== null
      ? `${Math.max(entryFeeXlm * 2.5, prizePotXlm / 2).toFixed(2)} XLM`
      : "50% del pozo";

  const statusPrompt = isWarmupActive
    ? warmupFinished
      ? `¡Calentamiento terminado (${warmup.goals}/5 goles · ${warmup.score} pts)! Reiniciá o pasá a jugar por el Pozo XLM abajo`
      : "Presioná y arrastrá desde el balón hacia el arco para apuntar y soltá para patear"
    : activeSeries
      ? onChainComplete
        ? `¡Tanda 5/5 terminada (${activeSeries.goals}/5 goles)! Hacé clic abajo para cobrar y guardar tu récord`
        : `Penal #${activeSeries.kicks_taken + 1} de 5 · Arrastrá desde el balón hacia el arco y soltá`
      : arenaMode === "pot"
        ? `Hacé clic abajo para iniciar tu tanda por el Pozo (${entryFeeXlm.toFixed(0)} XLM) y habilitar los 5 tiros`
        : "Hacé clic abajo para iniciar tu tanda Oficial Libre (0 XLM) y habilitar los 5 tiros";

  return (
    <div className="game-page">
      {/* First Viewport: Full-Commitment 2.5D Flash Stadium Stage */}
      <section
        className="stadium-hero-shell"
        aria-label="Estadio de Tanda de Penales CR"
      >
        <header className="broadcast-bar">
          <div className="broadcast-brand">
            <h1 className="stadium-wordmark">Tanda de Penales CR</h1>
            <span
              className={`mode-live-tag mode-live-tag--${
                activeSeries
                  ? activeSeries.with_pot
                    ? "pot"
                    : "free"
                  : arenaMode
              }`}
            >
              {activeSeries
                ? activeSeries.with_pot
                  ? "Pozo en Juego"
                  : "Oficial Libre"
                : arenaMode === "warmup"
                  ? "Calentamiento"
                  : arenaMode === "pot"
                    ? "Modo Pozo"
                    : "Modo Libre"}
            </span>
          </div>

          <div
            className="broadcast-scorebug"
            aria-label="Marcador de la tanda de 5 penales"
          >
            <div className="scorebug-cell">
              <span className="scorebug-label">GOLES</span>
              <strong className="scorebug-val">
                {displayedGoals}
                <small>/5</small>
              </strong>
            </div>

            <div
              className="scorebug-balls"
              role="list"
              aria-label="Resultado de cada penal"
            >
              {[1, 2, 3, 4, 5].map((num) => {
                const kick = displayedKicks.find((k) => k.kick_number === num);
                const state = !kick
                  ? "pending"
                  : kick.outcome === 0
                    ? "goal"
                    : kick.outcome === 2
                      ? "post"
                      : "saved";
                const stateText = !kick
                  ? "pendiente"
                  : kick.outcome === 0
                    ? "gol"
                    : kick.outcome === 2
                      ? "travesaño"
                      : "atajada";
                return (
                  <span
                    key={num}
                    role="listitem"
                    title={`Penal ${num}: ${stateText}`}
                    aria-label={`Penal ${num}: ${stateText}`}
                    className={`ball-bulb ball-bulb--${state}`}
                  >
                    {num}
                  </span>
                );
              })}
            </div>

            <div className="scorebug-cell scorebug-cell--pts">
              <span className="scorebug-label">
                PTS{displayedStreak >= 2 ? ` · x${displayedStreak}` : ""}
              </span>
              <strong className="scorebug-val scorebug-val--gold">
                {displayedScore}
              </strong>
            </div>
          </div>

          <div className="broadcast-actions">
            <div className="pot-broadcast-pill" title="Pozo acumulado en Testnet">
              <Trophy size={16} strokeWidth={2.3} aria-hidden="true" />
              <span>
                {prizePotXlm !== null
                  ? `Pozo ${prizePotXlm.toFixed(2)} XLM`
                  : "Pozo Testnet"}
              </span>
            </div>

            <button
              type="button"
              className="btn-icon-stadium"
              aria-pressed={muted}
              aria-label={
                muted ? "Activar sonido de estadio" : "Silenciar sonido de estadio"
              }
              title={muted ? "Activar sonido" : "Silenciar sonido"}
              onClick={toggleMute}
            >
              {muted ? (
                <VolumeX size={18} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Volume2 size={18} strokeWidth={2.2} aria-hidden="true" />
              )}
            </button>

            {wallet.address && (
              <button
                type="button"
                className="btn-friendbot-pill"
                disabled={busyOp === "friendbot"}
                onClick={() => void handleFriendbot()}
              >
                <Sparkles size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>
                  {busyOp === "friendbot"
                    ? "Cargando…"
                    : accountFunded === false
                      ? "Activar XLM Gratis"
                      : `${xlmBalance.toFixed(0)} XLM · +Recargar`}
                </span>
              </button>
            )}

            <button
              type="button"
              className="btn-wallet-stadium"
              disabled={wallet.isConnecting}
              onClick={wallet.address ? wallet.disconnect : wallet.connect}
            >
              <Wallet size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>
                {wallet.address
                  ? shortenAddress(wallet.address, 5, 4)
                  : "Conectar Wallet"}
              </span>
            </button>
          </div>
        </header>

        {(wallet.error || notice) && (
          <div
            className={`stadium-toast${
              wallet.error || notice?.kind === "error"
                ? " stadium-toast--error"
                : ""
            }`}
            role={wallet.error || notice?.kind === "error" ? "alert" : "status"}
          >
            <div className="stadium-toast__body">
              <span>{wallet.error || notice?.text}</span>
              {notice?.txHash && (
                <a
                  href={`https://stellar.expert/explorer/testnet/tx/${notice.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="stadium-toast__tx"
                >
                  Ver transacción
                  <ArrowUpRight size={14} strokeWidth={2.3} aria-hidden="true" />
                </a>
              )}
            </div>
            <button
              type="button"
              className="stadium-toast__close"
              onClick={() => {
                wallet.clearError();
                setNotice(null);
              }}
            >
              Cerrar
            </button>
          </div>
        )}

        <PitchArena
          canShootNow={canShootNow}
          isWarmupMode={isWarmupActive}
          selectedAim={selectedAim}
          selectedPower={selectedPower}
          onSelectAim={setSelectedAim}
          onSelectPower={setSelectedPower}
          onShoot={(aim, power) => void handleShoot(aim, power)}
          isShooting={busyOp === "kick" || busyOp === "warmup-kick"}
          kicks={displayedKicks}
          lastKick={lastKick}
          shotSeq={shotSeq}
          muted={muted}
          prizePotXlm={prizePotXlm}
          statusPrompt={statusPrompt}
        />

        {/* Integrated Bottom Pitch Dock */}
        <div className="pitch-dock">
          <div
            className="dock-mode-tabs"
            role="tablist"
            aria-label="Seleccionar modo de juego"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isWarmupActive}
              disabled={Boolean(activeSeries)}
              className={`dock-tab${isWarmupActive ? " dock-tab--active" : ""}`}
              onClick={() => handleSelectMode("warmup")}
            >
              <strong>Calentamiento</strong>
              <span>Práctica sin wallet</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={
                activeSeries ? !activeSeries.with_pot : arenaMode === "free"
              }
              disabled={Boolean(activeSeries && activeSeries.with_pot)}
              className={`dock-tab${
                (activeSeries ? !activeSeries.with_pot : arenaMode === "free")
                  ? " dock-tab--active"
                  : ""
              }`}
              onClick={() => handleSelectMode("free")}
            >
              <strong>Libre (0 XLM)</strong>
              <span>Trofeos y Top 5</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={
                activeSeries ? activeSeries.with_pot : arenaMode === "pot"
              }
              disabled={Boolean(activeSeries && !activeSeries.with_pot)}
              className={`dock-tab dock-tab--pot${
                (activeSeries ? activeSeries.with_pot : arenaMode === "pot")
                  ? " dock-tab--active"
                  : ""
              }`}
              onClick={() => handleSelectMode("pot")}
            >
              <strong>Pozo ({entryFeeXlm.toFixed(0)} XLM)</strong>
              <span>5/5 gana {jackpotPreviewText}</span>
            </button>
          </div>

          <div className="dock-cta-zone">
            {onChainComplete && activeSeries ? (
              <button
                type="button"
                className="btn-primary-dock btn-primary-dock--settle"
                disabled={busyOp === "settle"}
                onClick={() => void handleSettle()}
              >
                <CheckCircle2 size={19} strokeWidth={2.3} aria-hidden="true" />
                <span>
                  {busyOp === "settle"
                    ? "Liquidando en Soroban…"
                    : activeSeries.with_pot && activeSeries.goals >= 3
                      ? `Cobrar Premio XLM (${activeSeries.goals}/5)`
                      : `Guardar Récord Oficial (${activeSeries.goals}/5)`}
                </span>
              </button>
            ) : activeSeries ? (
              <div className="active-series-controls">
                <span className="active-series-status">
                  <Flame size={16} strokeWidth={2.3} aria-hidden="true" />
                  <span>
                    Tanda en cancha ({activeSeries.kicks_taken}/5 tiros)
                  </span>
                </span>
                <button
                  type="button"
                  className="btn-primary-dock btn-primary-dock--subtle"
                  disabled={busyOp === "forfeit"}
                  onClick={() => void handleForfeit()}
                >
                  <RotateCcw size={15} strokeWidth={2.2} aria-hidden="true" />
                  <span>
                    {busyOp === "forfeit" ? "Saliendo…" : "Abandonar tanda"}
                  </span>
                </button>
              </div>
            ) : isWarmupActive ? (
              <div className="warmup-dock-actions">
                {warmup.kicks.length > 0 && (
                  <button
                    type="button"
                    className="btn-dock-ghost"
                    onClick={handleResetWarmup}
                  >
                    <RotateCcw size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>Reiniciar</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary-dock"
                  onClick={() => handleSelectMode("pot")}
                >
                  <span>
                    {prizePotXlm !== null
                      ? `Competir por ${prizePotXlm.toFixed(2)} XLM`
                      : "Competir por el Pozo XLM"}
                  </span>
                  <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="start-series-zone">
                {arenaMode === "pot" && (
                  <span className="payout-mini-legend">
                    3 goles: 1.0x · 4 goles: 1.5x · 5/5: 50% del pozo
                  </span>
                )}
                <button
                  type="button"
                  className="btn-primary-dock"
                  disabled={busyOp === "start"}
                  onClick={() => void handleStartSeries(arenaMode === "pot")}
                >
                  <Play size={18} strokeWidth={2.4} aria-hidden="true" />
                  <span>
                    {busyOp === "start"
                      ? "Abriendo tanda en Soroban…"
                      : !wallet.address
                        ? "Conectar Wallet para Jugar"
                        : arenaMode === "pot"
                          ? `Iniciar Tanda por el Pozo (${entryFeeXlm.toFixed(0)} XLM)`
                          : "Iniciar Tanda Oficial (0 XLM)"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Below the Fold: Warm Stadium Concrete Clubhouse & Collapsible Soroban TTL Inspector */}
      <main className="clubhouse-main">
        <div className="clubhouse-container">
          <CareerAndLeaderboard
            walletAddress={wallet.address}
            career={career}
            lastRecap={lastRecap}
            leaderboard={leaderboard}
            overviewLoaded={overviewLoaded}
            totalSeries={totalSeries}
            totalGoals={totalGoals}
            isSeedingPot={busyOp === "seed"}
            onSeedPot={() => void handleSeedPot()}
            onConnectWallet={() => void wallet.connect()}
          />

          <TtlMonitorPanel
            ttlSnapshot={ttlSnapshot}
            isLoading={isLoadingTtl}
            onRefresh={() => void refreshAll(wallet.address)}
          />
        </div>
      </main>

      <footer className="clubhouse-footer">
        <div className="clubhouse-container clubhouse-footer__inner">
          <span>
            <strong>Tanda de Penales CR</strong> · Juego de penales on-chain en
            Stellar Soroban Testnet.
          </span>
          <nav className="clubhouse-footer__links" aria-label="Enlaces externos">
            <a href={STELLAR_LAB_URL} target="_blank" rel="noreferrer">
              Stellar Lab
              <ExternalLink size={13} strokeWidth={2.2} aria-hidden="true" />
            </a>
            <a href={EXPLORER_CONTRACT_URL} target="_blank" rel="noreferrer">
              Stellar Expert
              <ExternalLink size={13} strokeWidth={2.2} aria-hidden="true" />
            </a>
            <a
              href="https://github.com/frarojas/penales-cr-soroban"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
              <ExternalLink size={13} strokeWidth={2.2} aria-hidden="true" />
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
