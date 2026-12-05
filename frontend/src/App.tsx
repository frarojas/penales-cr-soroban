import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CloudRain,
  ExternalLink,
  Flame,
  Moon,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import {
  buildNicknameMap,
  bytesToHex,
  computeKeeperDuelCommitHash,
  countUnlockedBadges,
  EXPLORER_CONTRACT_URL,
  formatPlayerLabel,
  hexToBytes,
  loadKeeperDuelSecret,
  saveKeeperDuelSecret,
  shortenAddress,
  STELLAR_LAB_URL,
  stroopsToXlm,
  type AimZone,
  type DifficultyMode,
  type OnChainActivityItem,
  type RawActiveSeries,
  type RawDuelMatch,
  type RawKeeperDuel,
  type RawKickRecord,
  type RawLastRecap,
  type RawPlayerCareer,
  type RawSeasonChampion,
  type RawSeasonInfo,
  type ShotPowerMode,
} from "./lib/penalesMeta";
import type { LiveTtlSnapshot } from "./lib/ttlInspector";
import {
  installGlobalAudioUnlock,
  playKickStrikeSound,
  playShotOutcomeSound,
  playWhistleSound,
  setRainAmbience,
  setStadiumAmbience,
  triggerHaptic,
  unlockStadiumAudio,
} from "./lib/stadiumAudio";

type ContractModule = typeof import("./lib/penalesContract");
type ActivityModule = typeof import("./lib/activityFeed");
type TtlModule = typeof import("./lib/ttlInspector");

let contractModPromise: Promise<ContractModule> | null = null;
let activityModPromise: Promise<ActivityModule> | null = null;
let ttlModPromise: Promise<TtlModule> | null = null;

function loadContractMod(): Promise<ContractModule> {
  if (!contractModPromise) {
    contractModPromise = import("./lib/penalesContract");
  }
  return contractModPromise;
}

function loadActivityMod(): Promise<ActivityModule> {
  if (!activityModPromise) {
    activityModPromise = import("./lib/activityFeed");
  }
  return activityModPromise;
}

function loadTtlMod(): Promise<TtlModule> {
  if (!ttlModPromise) {
    ttlModPromise = import("./lib/ttlInspector");
  }
  return ttlModPromise;
}
import { useStellarWallet } from "./hooks/useStellarWallet";
import { PitchArena } from "./components/PitchArena";
import { TtlMonitorPanel } from "./components/TtlMonitorPanel";
import {
  CareerAndLeaderboard,
  type LeaderboardRow,
} from "./components/CareerAndLeaderboard";
import { LiveClubhouseFeed } from "./components/LiveClubhouseFeed";
import { KeeperDuelSection } from "./components/KeeperDuelSection";
import {
  MatchSummaryModal,
  type MatchSummaryData,
} from "./components/MatchSummaryModal";

type ArenaPlayMode = "warmup" | "free" | "pot" | "duel";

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

function aimSide(aim: number): 0 | 1 | 2 {
  if (aim === 0 || aim === 1) return 0; // Left
  if (aim === 2) return 1; // Center
  return 2; // Right (3, 4)
}

/**
 * Mirrors the on-chain Soroban v4 `engine.rs` 5-zone physics, adaptive tactical keeper reads,
 * and Modo Keylor (1.5x score) rules for instant Práctica Libre play.
 */
function simulateWarmupKick(
  priorKicks: RawKickRecord[],
  aim: AimZone,
  power: ShotPowerMode,
  difficulty: DifficultyMode,
  currentStreak: number
): { record: RawKickRecord; nextStreak: number } {
  const kickNumber = priorKicks.length + 1;
  const readRoll = Math.floor(Math.random() * 100) + 1;
  const fallback = Math.floor(Math.random() * 5);

  let keeperDive = fallback as AimZone;
  if (priorKicks.length >= 2) {
    const last = priorKicks[priorKicks.length - 1].aim;
    const prev = priorKicks[priorKicks.length - 2].aim;
    if (last === prev) {
      const readPct = difficulty === 1 ? 70 : 52;
      keeperDive = (
        readRoll <= readPct ? last : (last + 1 + (fallback % 4)) % 5
      ) as AimZone;
    }
  } else if (difficulty === 1 && priorKicks.length >= 1) {
    const last = priorKicks[priorKicks.length - 1].aim;
    keeperDive = (
      readRoll <= 42 ? last : (last + 1 + (fallback % 4)) % 5
    ) as AimZone;
  }

  const roll = Math.floor(Math.random() * 100) + 1;
  const exactMatch = aim === keeperDive;
  const sameSideDiffHeight = !exactMatch && aimSide(aim) === aimSide(keeperDive);
  const placedBase = aim === 2 ? 125 : aim === 0 || aim === 3 ? 115 : 100;
  let outcome: 0 | 1 | 2 = 1;
  let basePoints = 0;

  if (power === 0) {
    if (exactMatch) {
      outcome = 1;
    } else if (sameSideDiffHeight) {
      const stretchSave = difficulty === 1 ? 34 : 22;
      if (roll <= stretchSave) {
        outcome = 1;
      } else {
        outcome = 0;
        basePoints = placedBase;
      }
    } else if (difficulty === 1 && roll > 92) {
      outcome = 1;
    } else {
      outcome = 0;
      basePoints = placedBase;
    }
  } else {
    if (exactMatch) {
      const handBreak = difficulty === 1 ? 24 : 38;
      if (roll <= handBreak) {
        outcome = 0;
        basePoints = 160;
      } else {
        outcome = 1;
      }
    } else if (sameSideDiffHeight) {
      const saveCut = difficulty === 1 ? 18 : 10;
      const postCut = difficulty === 1 ? 88 : 90;
      if (roll <= saveCut) {
        outcome = 1;
      } else if (roll > postCut) {
        outcome = 2;
      } else {
        outcome = 0;
        basePoints = 160;
      }
    } else {
      const onTarget = difficulty === 1 ? 82 : 86;
      if (roll <= onTarget) {
        outcome = 0;
        basePoints = 160;
      } else {
        outcome = 2;
      }
    }
  }

  const rawPts = outcome === 0 ? basePoints + currentStreak * 25 : 0;
  const pointsAwarded =
    difficulty === 1 ? Math.floor((rawPts * 3) / 2) : rawPts;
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

function readDuelIdFromUrl(): bigint | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("duel");
  if (!raw || !/^\d+$/.test(raw)) return null;
  try {
    const val = BigInt(raw);
    return val > 0n ? val : null;
  } catch {
    return null;
  }
}

function readKeeperDuelIdFromUrl(): bigint | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("kduel");
  if (!raw || !/^\d+$/.test(raw)) return null;
  try {
    const val = BigInt(raw);
    return val > 0n ? val : null;
  } catch {
    return null;
  }
}

export function App() {
  const wallet = useStellarWallet();
  const sessionKpRef = useRef<
    Awaited<ReturnType<ContractModule["getOrCreateFundedSessionKeypair"]>> | null
  >(null);
  const summaryTimerRef = useRef<number | null>(null);

  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("penales_cr_muted") === "1";
    } catch {
      return false;
    }
  });
  const [ambienceOn, setAmbienceOn] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("penales_cr_ambience") !== "0";
    } catch {
      return true;
    }
  });
  const [nightRain, setNightRain] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("penales_cr_rain") === "1";
    } catch {
      return false;
    }
  });
  const [sunsetMode, setSunsetMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("penales_cr_sunset") === "1";
    } catch {
      return false;
    }
  });

  const [arenaMode, setArenaMode] = useState<ArenaPlayMode>(() =>
    readDuelIdFromUrl() ? "duel" : "warmup"
  );
  const [difficulty, setDifficulty] = useState<DifficultyMode>(0);
  const [duelStakeXlm, setDuelStakeXlm] = useState<number>(1);
  const [activeDuel, setActiveDuel] = useState<RawDuelMatch | null>(null);
  const [urlDuelId, setUrlDuelId] = useState<bigint | null>(() =>
    readDuelIdFromUrl()
  );
  const [summaryModal, setSummaryModal] = useState<MatchSummaryData | null>(
    null
  );
  const [recentFinishedSnap, setRecentFinishedSnap] = useState<{
    kicks: RawKickRecord[];
    goals: number;
    score: number;
  } | null>(null);

  const [warmup, setWarmup] = useState<WarmupSeriesState>({
    kicks: [],
    goals: 0,
    score: 0,
    streak: 0,
  });

  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [prizePotXlm, setPrizePotXlm] = useState<number | null>(null);
  const [entryFeeXlm, setEntryFeeXlm] = useState<number>(1);
  const [totalSeries, setTotalSeries] = useState<number | null>(null);
  const [totalGoals, setTotalGoals] = useState<number | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [openDuels, setOpenDuels] = useState<RawDuelMatch[]>([]);
  const [openKeeperDuels, setOpenKeeperDuels] = useState<RawKeeperDuel[]>([]);
  const [activeKeeperDuel, setActiveKeeperDuel] =
    useState<RawKeeperDuel | null>(null);
  const [urlKeeperDuelId, setUrlKeeperDuelId] = useState<bigint | null>(() =>
    readKeeperDuelIdFromUrl()
  );
  const [clubhouseTab, setClubhouseTab] = useState<"lobby" | "keeper">(() =>
    readKeeperDuelIdFromUrl() ? "keeper" : "lobby"
  );
  const [season, setSeason] = useState<RawSeasonInfo | null>(null);
  const [hallOfFame, setHallOfFame] = useState<RawSeasonChampion[]>([]);
  const [activityItems, setActivityItems] = useState<OnChainActivityItem[]>([]);
  const [nicknameMap, setNicknameMap] = useState<Record<string, string>>({});
  const [localSessionPubKey, setLocalSessionPubKey] = useState<string | null>(
    null
  );
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);

  const [activeSeries, setActiveSeries] = useState<RawActiveSeries | null>(null);
  const [lastRecap, setLastRecap] = useState<RawLastRecap | null>(null);
  const [career, setCareer] = useState<RawPlayerCareer | null>(null);
  const [lastKick, setLastKick] = useState<RawKickRecord | null>(null);
  const [shotSeq, setShotSeq] = useState<number>(0);

  const [selectedAim, setSelectedAim] = useState<AimZone>(3);
  const [selectedPower, setSelectedPower] = useState<ShotPowerMode>(0);

  const [accountFunded, setAccountFunded] = useState<boolean | null>(null);
  const [xlmBalance, setXlmBalance] = useState<number>(0);

  const [ttlSnapshot, setTtlSnapshot] = useState<LiveTtlSnapshot | null>(null);
  const [isLoadingTtl, setIsLoadingTtl] = useState(true);

  const [busyOp, setBusyOp] = useState<string | null>(null);
  const [notice, setNotice] = useState<UiNotice | null>(null);

  const syncAmbienceRef = useRef<() => void>(() => {});
  syncAmbienceRef.current = () => {
    setStadiumAmbience(ambienceOn && !muted);
    setRainAmbience(nightRain && !muted);
  };

  useEffect(() => {
    installGlobalAudioUnlock(() => {
      syncAmbienceRef.current();
    });
    return () => {
      setStadiumAmbience(false);
      setRainAmbience(false);
      if (summaryTimerRef.current) {
        window.clearTimeout(summaryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (muted) {
      setStadiumAmbience(false);
      setRainAmbience(false);
    } else {
      if (!ambienceOn) setStadiumAmbience(false);
      if (!nightRain) setRainAmbience(false);
    }
  }, [muted, ambienceOn, nightRain]);

  const scheduleSummaryModal = useCallback((data: MatchSummaryData) => {
    if (summaryTimerRef.current) {
      window.clearTimeout(summaryTimerRef.current);
    }
    summaryTimerRef.current = window.setTimeout(() => {
      setSummaryModal(data);
    }, 1850);
  }, []);

  const toggleMute = () => {
    unlockStadiumAudio();
    setMuted((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("penales_cr_muted", next ? "1" : "0");
      } catch {
        // Ignore storage restrictions
      }
      if (!next) {
        if (ambienceOn) setStadiumAmbience(true);
        if (nightRain) setRainAmbience(true);
        playWhistleSound(false);
      } else {
        setStadiumAmbience(false);
        setRainAmbience(false);
      }
      return next;
    });
  };

  const toggleAmbience = () => {
    unlockStadiumAudio();
    setAmbienceOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("penales_cr_ambience", next ? "1" : "0");
      } catch {
        // Ignore storage restrictions
      }
      setStadiumAmbience(next && !muted);
      return next;
    });
  };

  const toggleNightRain = () => {
    unlockStadiumAudio();
    setNightRain((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("penales_cr_rain", next ? "1" : "0");
      } catch {
        // Ignore storage restrictions
      }
      setRainAmbience(next && !muted);
      return next;
    });
  };

  const toggleSunsetMode = () => {
    setSunsetMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("penales_cr_sunset", next ? "1" : "0");
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const refreshFeed = useCallback(async () => {
    setIsLoadingFeed(true);
    try {
      const [activityMod, contractMod] = await Promise.all([
        loadActivityMod(),
        loadContractMod(),
      ]);
      const items = await activityMod.fetchRecentOnChainActivity(8);
      setActivityItems(items);
      const actorAddrs = items
        .map((it) => it.actorAddress)
        .filter((a): a is string => Boolean(a));
      if (actorAddrs.length > 0) {
        const fetchedNicks = await contractMod.fetchPlayerNicknames(actorAddrs);
        setNicknameMap((prev) => ({ ...prev, ...fetchedNicks }));
      }
    } catch {
      // Keep last known feed items if RPC fails
    } finally {
      setIsLoadingFeed(false);
    }
  }, []);

  const refreshAll = useCallback(
    async (
      playerAddr?: string | null,
      duelToLoad?: bigint | null,
      keeperDuelToLoad?: bigint | null
    ) => {
      const addr = playerAddr ?? wallet.address;
      const targetDuelId = duelToLoad ?? urlDuelId;
      const targetKDuelId = keeperDuelToLoad ?? urlKeeperDuelId;
      setIsLoadingTtl(true);
      setIsLoadingFeed(true);
      try {
        const [contractMod, ttlMod, activityMod] = await Promise.all([
          loadContractMod(),
          loadTtlMod(),
          loadActivityMod(),
        ]);

        const [arena, ttl, fetchedDuel, fetchedKDuel, recentEvents] =
          await Promise.all([
            contractMod.fetchArenaOverview(),
            ttlMod.inspectContractTtls(addr),
            targetDuelId
              ? contractMod.fetchDuel(targetDuelId).catch(() => null)
              : Promise.resolve(null),
            targetKDuelId
              ? contractMod.fetchKeeperDuel(targetKDuelId).catch(() => null)
              : Promise.resolve(null),
            activityMod
              .fetchRecentOnChainActivity(8)
              .catch(() => [] as OnChainActivityItem[]),
          ]);
        setPrizePotXlm(arena.prizePotXlm);
        setEntryFeeXlm(arena.entryFeeXlm);
        setTotalSeries(arena.totalSeries);
        setTotalGoals(arena.totalGoals);
        setLeaderboard(arena.leaderboard);
        setOpenDuels(arena.openDuels);
        setOpenKeeperDuels(arena.openKeeperDuels);
        setSeason(arena.season);
        setHallOfFame(arena.hallOfFame);
        setActivityItems(recentEvents);
        setOverviewLoaded(true);
        setTtlSnapshot(ttl);
        if (fetchedDuel) {
          setActiveDuel(fetchedDuel);
        }
        if (fetchedKDuel) {
          setActiveKeeperDuel(fetchedKDuel);
        }

        const baseNickMap = buildNicknameMap(arena.leaderboard);
        const addrPool: string[] = [];
        for (const d of arena.openDuels) {
          addrPool.push(d.creator);
          if (d.challenger) addrPool.push(d.challenger);
        }
        for (const kd of arena.openKeeperDuels) {
          addrPool.push(kd.shooter);
          if (kd.keeper) addrPool.push(kd.keeper);
        }
        if (fetchedDuel) {
          addrPool.push(fetchedDuel.creator);
          if (fetchedDuel.challenger) addrPool.push(fetchedDuel.challenger);
        }
        if (fetchedKDuel) {
          addrPool.push(fetchedKDuel.shooter);
          if (fetchedKDuel.keeper) addrPool.push(fetchedKDuel.keeper);
        }
        for (const ev of recentEvents) {
          if (ev.actorAddress) addrPool.push(ev.actorAddress);
        }

        let playerCareerNick: { player: string; nickname: string } | null = null;

        if (addr) {
          const storedKp = contractMod.getStoredSessionKeypair(addr);
          sessionKpRef.current = storedKp;
          setLocalSessionPubKey(storedKp ? storedKp.publicKey() : null);

          const [acct, pState] = await Promise.all([
            contractMod.checkAccountFunded(addr),
            contractMod.fetchPlayerState(addr),
          ]);
          setAccountFunded(acct.funded);
          setXlmBalance(acct.xlmBalance);
          setActiveSeries(pState.activeSeries);
          setLastRecap(pState.lastRecap);
          setCareer(pState.career);
          if (pState.career.nickname) {
            playerCareerNick = {
              player: addr,
              nickname: pState.career.nickname,
            };
            contractMod.cachePlayerNickname(addr, pState.career.nickname);
          }

          if (pState.activeSeries) {
            setDifficulty(
              (pState.activeSeries.difficulty === 1 ? 1 : 0) as DifficultyMode
            );
            if (pState.activeSeries.duel_id > 0n) {
              setArenaMode("duel");
              const d = await contractMod
                .fetchDuel(pState.activeSeries.duel_id)
                .catch(() => null);
              if (d) {
                setActiveDuel(d);
                setUrlDuelId(d.duel_id);
                addrPool.push(d.creator);
                if (d.challenger) addrPool.push(d.challenger);
              }
            } else {
              setArenaMode(pState.activeSeries.with_pot ? "pot" : "free");
            }
          }
        } else {
          sessionKpRef.current = null;
          setLocalSessionPubKey(null);
          setAccountFunded(null);
          setXlmBalance(0);
          setActiveSeries(null);
          setLastRecap(null);
          setCareer(null);
        }

        const mergedInitial = {
          ...baseNickMap,
          ...(playerCareerNick
            ? { [playerCareerNick.player]: playerCareerNick.nickname }
            : {}),
        };
        setNicknameMap((prev) => ({ ...prev, ...mergedInitial }));

        const missingAddrs = addrPool.filter((a) => !mergedInitial[a]);
        if (missingAddrs.length > 0) {
          const extraNicks = await contractMod.fetchPlayerNicknames(missingAddrs);
          if (Object.keys(extraNicks).length > 0) {
            setNicknameMap((prev) => ({ ...prev, ...extraNicks }));
          }
        }
      } catch {
        // Keep honest state when RPC is unreachable
      } finally {
        setIsLoadingTtl(false);
        setIsLoadingFeed(false);
      }
    },
    [wallet.address, urlDuelId, urlKeeperDuelId]
  );

  useEffect(() => {
    void refreshAll(wallet.address);
  }, [refreshAll, wallet.address]);

  const resolveMatchSigner = useCallback(
    async (
      series: RawActiveSeries,
      playerAddr: string
    ): Promise<{
      signerPublicKey: string;
      signTransaction: typeof wallet.signTransaction;
      isSessionKey: boolean;
    } | null> => {
      const contractMod = await loadContractMod();
      const storedKp =
        sessionKpRef.current ?? contractMod.getStoredSessionKeypair(playerAddr);
      if (storedKp && storedKp.publicKey() === series.session_key) {
        sessionKpRef.current = storedKp;
        setLocalSessionPubKey(storedKp.publicKey());
        return {
          signerPublicKey: storedKp.publicKey(),
          signTransaction: contractMod.makeKeypairSigner(storedKp),
          isSessionKey: true,
        };
      }
      if (series.session_key === playerAddr) {
        return {
          signerPublicKey: playerAddr,
          signTransaction: wallet.signTransaction,
          isSessionKey: false,
        };
      }
      return null;
    },
    [wallet]
  );

  const handleResetWarmup = () => {
    unlockStadiumAudio();
    playWhistleSound(muted);
    setWarmup({ kicks: [], goals: 0, score: 0, streak: 0 });
    setLastKick(null);
    setShotSeq(0);
    setSummaryModal(null);
  };

  const handleSelectMode = (nextMode: ArenaPlayMode) => {
    unlockStadiumAudio();
    if (activeSeries && nextMode === "warmup") return;
    setArenaMode(nextMode);
    setNotice(null);
    setLastKick(null);
    setShotSeq(0);
    setRecentFinishedSnap(null);
  };

  const handleFriendbotFund = async () => {
    if (!wallet.address || busyOp) return;
    setBusyOp("friendbot");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      await contractMod.fundTestnetAccount(wallet.address);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: "¡Listo! Friendbot acreditó 10,000 XLM de prueba en tu wallet Testnet.",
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
    unlockStadiumAudio();
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("start");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const sessionKp = await contractMod.getOrCreateFundedSessionKeypair(
        wallet.address
      );
      sessionKpRef.current = sessionKp;
      setLocalSessionPubKey(sessionKp.publicKey());

      const { series, txHash } = await contractMod.startSeriesTx(
        wallet.address,
        withPot,
        difficulty,
        sessionKp.publicKey(),
        wallet.signTransaction
      );
      playWhistleSound(muted);
      setActiveSeries(series);
      setArenaMode(withPot ? "pot" : "free");
      setLastKick(null);
      setShotSeq(0);
      setRecentFinishedSnap(null);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: withPot
          ? `¡Tanda por el Pozo lista (${entryFeeXlm.toFixed(2)} XLM · ${difficulty === 1 ? "Modo Keylor 1.5×" : "Mejenga"})! Pateá los 5 penales SIN volver a firmar — el 5.º liquida automáticamente.`
          : `¡Tanda Oficial lista (${difficulty === 1 ? "Modo Keylor 1.5×" : "Mejenga"})! Pateá los 5 penales seguidos SIN volver a firmar.`,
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

  const handleCreateDuel = async () => {
    unlockStadiumAudio();
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("duel-create");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const sessionKp = await contractMod.getOrCreateFundedSessionKeypair(
        wallet.address
      );
      sessionKpRef.current = sessionKp;
      setLocalSessionPubKey(sessionKp.publicKey());

      const { duel, txHash } = await contractMod.createDuelTx(
        wallet.address,
        duelStakeXlm,
        difficulty,
        sessionKp.publicKey(),
        wallet.signTransaction
      );
      playWhistleSound(muted);
      setActiveDuel(duel);
      setUrlDuelId(duel.duel_id);
      if (typeof window !== "undefined") {
        const u = new URL(window.location.href);
        u.searchParams.set("duel", String(duel.duel_id));
        window.history.replaceState({}, "", u.toString());
      }
      setArenaMode("duel");
      setLastKick(null);
      setShotSeq(0);
      setRecentFinishedSnap(null);
      await refreshAll(wallet.address, duel.duel_id);
      setNotice({
        kind: "success",
        text: `¡Duelo 1v1 #${String(duel.duel_id)} creado (${duelStakeXlm.toFixed(0)} XLM)! Pateá tus 5 penales sin popups y al terminar recibirás tu enlace para retar a un amigo.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo crear el Duelo 1v1 en Testnet.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleAcceptDuel = async (duelToAccept: RawDuelMatch) => {
    unlockStadiumAudio();
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("duel-accept");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const sessionKp = await contractMod.getOrCreateFundedSessionKeypair(
        wallet.address
      );
      sessionKpRef.current = sessionKp;
      setLocalSessionPubKey(sessionKp.publicKey());

      const { duel, txHash } = await contractMod.acceptDuelTx(
        wallet.address,
        duelToAccept.duel_id,
        sessionKp.publicKey(),
        wallet.signTransaction
      );
      playWhistleSound(muted);
      setActiveDuel(duel);
      setDifficulty((duel.difficulty === 1 ? 1 : 0) as DifficultyMode);
      setArenaMode("duel");
      setLastKick(null);
      setShotSeq(0);
      setRecentFinishedSnap(null);
      await refreshAll(wallet.address, duel.duel_id);
      setNotice({
        kind: "success",
        text: `¡Reto aceptado (Duelo #${String(duel.duel_id)})! Superá ${duel.creator_goals} goles (${duel.creator_score} pts) en 5 penales sin popups.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo aceptar el Duelo 1v1.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleCancelDuel = async (duelId: bigint) => {
    unlockStadiumAudio();
    if (!wallet.address || busyOp) return;
    setBusyOp("duel-cancel");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { duel, txHash } = await contractMod.cancelDuelTx(
        wallet.address,
        duelId,
        wallet.signTransaction
      );
      setActiveDuel(duel);
      await refreshAll(wallet.address, duelId);
      setNotice({
        kind: "success",
        text: `Duelo #${String(duelId)} cancelado y apuesta devuelta a tu wallet.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo cancelar el duelo.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleShoot = async (
    aimOverride?: AimZone,
    powerOverride?: ShotPowerMode
  ) => {
    unlockStadiumAudio();
    if (!muted && ambienceOn) setStadiumAmbience(true);
    const aim = aimOverride ?? selectedAim;
    const power = powerOverride ?? selectedPower;
    setSelectedAim(aim);
    setSelectedPower(power);

    if (arenaMode === "warmup" && !activeSeries) {
      if (busyOp || warmup.kicks.length >= 5) return;
      setBusyOp("warmup-kick");

      const { record, nextStreak } = simulateWarmupKick(
        warmup.kicks,
        aim,
        power,
        difficulty,
        warmup.streak
      );

      const nextKicks = [...warmup.kicks, record];
      const nextGoals = warmup.goals + (record.outcome === 0 ? 1 : 0);
      const nextScore = warmup.score + record.points_awarded;

      window.setTimeout(() => {
        setWarmup({
          kicks: nextKicks,
          goals: nextGoals,
          score: nextScore,
          streak: nextStreak,
        });
        setLastKick(record);
        setShotSeq((n) => n + 1);
        setBusyOp(null);

        if (nextKicks.length >= 5) {
          scheduleSummaryModal({
            mode: "warmup",
            difficulty,
            goals: nextGoals,
            score: nextScore,
            won: nextGoals >= 3,
            perfect: nextGoals === 5,
            payoutXlm: 0,
            kicks: nextKicks,
          });
        }
      }, 50);
      return;
    }

    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (!activeSeries || activeSeries.kicks_taken >= 5 || busyOp) return;

    const signer = await resolveMatchSigner(activeSeries, wallet.address);
    if (!signer) {
      setNotice({
        kind: "error",
        text: "Esta tanda se abrió en otro navegador o sesión. Tocá 'Abandonar tanda' abajo para abrir una nueva con llave rápida aquí.",
      });
      return;
    }

    const priorKicksSnapshot = [...activeSeries.kicks];
    const seriesWithPot = activeSeries.with_pot;
    const seriesDifficulty = (
      activeSeries.difficulty === 1 ? 1 : 0
    ) as DifficultyMode;

    setBusyOp("kick");
    setNotice(null);

    try {
      const contractMod = await loadContractMod();
      const { result, txHash } = await contractMod.kickPenaltyTx(
        wallet.address,
        aim,
        power,
        signer.signerPublicKey,
        signer.signTransaction
      );
      setLastKick(result.record);
      setShotSeq((n) => n + 1);

      const resolvedDuel =
        result.duel_id > 0n
          ? await contractMod.fetchDuel(result.duel_id).catch(() => null)
          : null;
      if (resolvedDuel) {
        setActiveDuel(resolvedDuel);
      }

      await refreshAll(wallet.address, result.duel_id > 0n ? result.duel_id : null);

      if (result.auto_settled) {
        const payoutXlm = stroopsToXlm(result.final_payout);
        const allFiveKicks = [...priorKicksSnapshot, result.record];
        const summaryMode: MatchSummaryData["mode"] =
          result.duel_id > 0n ? "duel" : seriesWithPot ? "pot" : "free";

        setRecentFinishedSnap({
          kicks: allFiveKicks,
          goals: result.final_goals,
          score: result.final_score,
        });

        scheduleSummaryModal({
          mode: summaryMode,
          difficulty: seriesDifficulty,
          goals: result.final_goals,
          score: result.final_score,
          won: result.final_won,
          perfect: result.final_perfect,
          payoutXlm,
          kicks: allFiveKicks,
          txHash,
          duel: resolvedDuel,
          playerAddress: wallet.address,
        });

        setNotice({
          kind: "success",
          text:
            result.duel_id > 0n
              ? result.duel_status === 1
                ? `¡5 penales completados! Duelo #${String(result.duel_id)} listo para compartir (${result.final_goals}/5 goles · ${result.final_score} pts).`
                : `¡Duelo #${String(result.duel_id)} resuelto automáticamente en Soroban!`
              : payoutXlm > 0
                ? `¡Auto-liquidado en el 5.º penal! Ganaste ${payoutXlm.toFixed(2)} XLM (${result.final_goals}/5 goles · ${result.final_score} pts).`
                : `¡Tanda auto-liquidada en el 5.º penal! Récord guardado (${result.final_goals}/5 goles · ${result.final_score} pts).`,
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

  const handleSettleFallback = async () => {
    unlockStadiumAudio();
    if (!wallet.address || !activeSeries || busyOp) return;

    const signer = await resolveMatchSigner(activeSeries, wallet.address);
    if (!signer) {
      setNotice({
        kind: "error",
        text: "La llave efímera de esta tanda pertenece a otro navegador. Podés abandonarla con tu wallet principal abajo.",
      });
      return;
    }

    setBusyOp("settle");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { summary, txHash } = await contractMod.settleSeriesTx(
        wallet.address,
        signer.signerPublicKey,
        signer.signTransaction
      );
      const payoutXlm = stroopsToXlm(summary.payout);
      setActiveSeries(null);
      setLastKick(null);
      setShotSeq(0);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text:
          payoutXlm > 0
            ? `¡Tanda liquidada! Ganaste ${payoutXlm.toFixed(2)} XLM.`
            : `¡Tanda liquidada! ${summary.goals}/5 goles (${summary.score} pts).`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo liquidar la tanda en Soroban.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleForfeit = async () => {
    unlockStadiumAudio();
    if (!wallet.address || busyOp) return;
    setBusyOp("forfeit");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const txHash = await contractMod.forfeitSeriesTx(
        wallet.address,
        wallet.signTransaction
      );
      setActiveSeries(null);
      setLastKick(null);
      setShotSeq(0);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: "Tanda descartada y llave de sesión temporal revocada en cadena.",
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
    unlockStadiumAudio();
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("seed");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { newPotXlm, txHash } = await contractMod.seedPrizePotTx(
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

  const handleSetNickname = async (nickname: string) => {
    unlockStadiumAudio();
    if (!wallet.address || busyOp) return;
    setBusyOp("nickname");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { career: updatedCareer, txHash } = await contractMod.setNicknameTx(
        wallet.address,
        nickname,
        wallet.signTransaction
      );
      contractMod.cachePlayerNickname(wallet.address, updatedCareer.nickname);
      setNicknameMap((prev) => ({
        ...prev,
        [wallet.address!]: updatedCareer.nickname,
      }));
      setCareer(updatedCareer);
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: `¡Apodo "${updatedCareer.nickname}" guardado on-chain en Stellar Testnet!`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo guardar el apodo en Soroban.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleJoinLobbyDuel = (duel: RawDuelMatch) => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    void handleAcceptDuel(duel);
  };

  const handleRequestRematch = (
    stakeXlm: number,
    rematchDifficulty: DifficultyMode
  ) => {
    setActiveDuel(null);
    setUrlDuelId(null);
    setRecentFinishedSnap(null);
    setDuelStakeXlm(stakeXlm);
    setDifficulty(rematchDifficulty);
    setArenaMode("duel");
    if (typeof window !== "undefined") {
      const u = new URL(window.location.href);
      u.searchParams.delete("duel");
      window.history.replaceState({}, "", u.toString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    setNotice({
      kind: "success",
      text: `¡Revancha lista (${stakeXlm === 0 ? "Amistoso" : `${stakeXlm} XLM`} · ${rematchDifficulty === 1 ? "Modo Keylor 1.5×" : "Mejenga"})! Tocá "Crear Duelo 1v1" abajo para abrir la nueva serie.`,
    });
  };

  const handleCreateKeeperDuel = async (
    aims: AimZone[],
    powers: ShotPowerMode[],
    stakeXlm: number
  ) => {
    unlockStadiumAudio();
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("kduel-create");
    setNotice(null);
    try {
      const salt = new Uint8Array(16);
      globalThis.crypto.getRandomValues(salt);
      const commitHash = await computeKeeperDuelCommitHash(aims, powers, salt);
      const contractMod = await loadContractMod();
      const { kduel, txHash } = await contractMod.createKeeperDuelTx(
        wallet.address,
        stakeXlm,
        commitHash,
        wallet.signTransaction
      );
      saveKeeperDuelSecret({
        kduelId: String(kduel.kduel_id),
        shooter: wallet.address,
        aims,
        powers,
        saltHex: bytesToHex(salt),
      });
      setActiveKeeperDuel(kduel);
      setUrlKeeperDuelId(kduel.kduel_id);
      if (typeof window !== "undefined") {
        const u = new URL(window.location.href);
        u.searchParams.delete("duel");
        u.searchParams.set("kduel", String(kduel.kduel_id));
        window.history.replaceState({}, "", u.toString());
      }
      await refreshAll(wallet.address, null, kduel.kduel_id);
      setNotice({
        kind: "success",
        text: `¡Reto Keylor #${String(kduel.kduel_id)} sellado con SHA-256 en Soroban! Compartí el enlace ?kduel=${String(kduel.kduel_id)} para que un amigo intente atajarte.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo sellar el Reto Keylor.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleAcceptKeeperDuel = async (
    kduel: RawKeeperDuel,
    dives: AimZone[]
  ) => {
    unlockStadiumAudio();
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("kduel-accept");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { kduel: updated, txHash } = await contractMod.acceptKeeperDuelTx(
        wallet.address,
        kduel.kduel_id,
        dives,
        wallet.signTransaction
      );
      setActiveKeeperDuel(updated);
      setUrlKeeperDuelId(updated.kduel_id);
      await refreshAll(wallet.address, null, updated.kduel_id);
      setNotice({
        kind: "success",
        text: `¡Tus 5 vuelos como Keylor quedaron grabados en el Reto #${String(updated.kduel_id)}! Ahora el pateador debe revelar su hash SHA-256.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudieron guardar tus 5 atajadas.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleRevealKeeperDuel = async (
    kduelId: bigint,
    backupOverride?: {
      aims: AimZone[];
      powers: ShotPowerMode[];
      saltHex: string;
    }
  ) => {
    unlockStadiumAudio();
    if (!wallet.address || busyOp) return;
    const secret = backupOverride ?? loadKeeperDuelSecret(kduelId);
    if (!secret) {
      setNotice({
        kind: "error",
        text: "No encontramos el secreto local para revelar este Reto Keylor. Pegá tu código de respaldo PCR5-… si lo creaste en otro navegador.",
      });
      return;
    }
    setBusyOp("kduel-reveal");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { kduel: resolved, txHash } = await contractMod.revealKeeperDuelTx(
        wallet.address,
        kduelId,
        secret.aims,
        secret.powers,
        hexToBytes(secret.saltHex),
        wallet.signTransaction
      );
      setActiveKeeperDuel(resolved);
      await refreshAll(wallet.address, null, kduelId);
      setNotice({
        kind: "success",
        text: `¡Hash SHA-256 verificado! Reto Keylor #${String(kduelId)} resuelto: ${resolved.shooter_goals} goles vs ${resolved.keeper_saves} atajadas.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo revelar el Reto Keylor.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleClaimKeeperDuelTimeout = async (kduelId: bigint) => {
    unlockStadiumAudio();
    if (!wallet.address || busyOp) return;
    setBusyOp("kduel-timeout");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { kduel: resolved, txHash } =
        await contractMod.claimKeeperDuelTimeoutTx(
          wallet.address,
          kduelId,
          wallet.signTransaction
        );
      setActiveKeeperDuel(resolved);
      await refreshAll(wallet.address, null, kduelId);
      setNotice({
        kind: "success",
        text: `¡Victoria reclamada por timeout de 24 h en Reto Keylor #${String(kduelId)}!`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo reclamar el timeout del Reto Keylor.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleCancelKeeperDuel = async (kduelId: bigint) => {
    unlockStadiumAudio();
    if (!wallet.address || busyOp) return;
    setBusyOp("kduel-cancel");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { kduel: cancelled, txHash } = await contractMod.cancelKeeperDuelTx(
        wallet.address,
        kduelId,
        wallet.signTransaction
      );
      setActiveKeeperDuel(cancelled);
      await refreshAll(wallet.address, null, kduelId);
      setNotice({
        kind: "success",
        text: `Reto Keylor #${String(kduelId)} cancelado y apuesta devuelta.`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo cancelar el Reto Keylor.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const handleAdvanceSeason = async () => {
    unlockStadiumAudio();
    if (!wallet.address) {
      await wallet.connect();
      return;
    }
    if (busyOp) return;
    setBusyOp("season");
    setNotice(null);
    try {
      const contractMod = await loadContractMod();
      const { champion, txHash } = await contractMod.advanceSeasonTx(
        wallet.address,
        wallet.signTransaction
      );
      await refreshAll(wallet.address);
      setNotice({
        kind: "success",
        text: `¡Copa Pura Vida #${champion.season_id} cerrada! Campeón: ${champion.nickname || shortenAddress(champion.champion, 4, 4)} (+${stroopsToXlm(champion.prize_awarded).toFixed(2)} XLM).`,
        txHash,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "No se pudo cerrar la temporada actual.",
      });
    } finally {
      setBusyOp(null);
    }
  };

  const isWarmupActive = arenaMode === "warmup" && !activeSeries;
  const displayedDifficulty: DifficultyMode = activeSeries
    ? ((activeSeries.difficulty === 1 ? 1 : 0) as DifficultyMode)
    : arenaMode === "duel" && activeDuel && activeDuel.status === 1
      ? ((activeDuel.difficulty === 1 ? 1 : 0) as DifficultyMode)
      : difficulty;

  const displayedKicks = isWarmupActive
    ? warmup.kicks
    : activeSeries
      ? activeSeries.kicks
      : (recentFinishedSnap?.kicks ?? []);
  const displayedGoals = isWarmupActive
    ? warmup.goals
    : activeSeries
      ? activeSeries.goals
      : (recentFinishedSnap?.goals ?? 0);
  const displayedScore = isWarmupActive
    ? warmup.score
    : activeSeries
      ? activeSeries.score
      : (recentFinishedSnap?.score ?? 0);
  const displayedStreak = isWarmupActive
    ? warmup.streak
    : (activeSeries?.current_streak ?? 0);

  const warmupFinished = isWarmupActive && warmup.kicks.length >= 5;
  const onChainComplete = Boolean(activeSeries && activeSeries.kicks_taken >= 5);
  const canShootNow = isWarmupActive
    ? !warmupFinished
    : Boolean(activeSeries && !onChainComplete);

  const hasLocalSessionKey = Boolean(
    activeSeries &&
      localSessionPubKey &&
      localSessionPubKey === activeSeries.session_key
  );

  const isIncomingOpenDuel = Boolean(
    arenaMode === "duel" &&
      !activeSeries &&
      activeDuel &&
      activeDuel.status === 1
  );
  const isOwnOpenDuel = Boolean(
    isIncomingOpenDuel && wallet.address && activeDuel?.creator === wallet.address
  );

  const jackpotPreviewText =
    prizePotXlm !== null
      ? `${Math.max(entryFeeXlm * 2.5, prizePotXlm / 2).toFixed(2)} XLM`
      : "50% del pozo";

  const statusPrompt = isWarmupActive
    ? warmupFinished
      ? `¡Calentamiento terminado (${warmup.goals}/5 goles · ${warmup.score} pts)! Reiniciá o pasá a jugar en Stellar Testnet`
      : displayedDifficulty === 1
        ? "Modo Keylor (1.5× pts): el portero lee patrones repetidos · Arrastrá el balón y variá las esquinas"
        : "Presioná y arrastrá desde el balón hacia el arco para apuntar y soltá para patear"
    : activeSeries
      ? activeSeries.duel_id > 0n
        ? `Duelo 1v1 #${String(activeSeries.duel_id)} · Penal #${activeSeries.kicks_taken + 1} de 5 (Sin popups · 5.º resuelve automático)`
        : hasLocalSessionKey
          ? `Penal #${activeSeries.kicks_taken + 1} de 5 (Sin popups · el 5.º liquida y paga solo) · Arrastrá y soltá`
          : `Penal #${activeSeries.kicks_taken + 1} de 5 · Arrastrá desde el balón hacia el arco y soltá`
      : arenaMode === "duel"
        ? isIncomingOpenDuel && activeDuel
          ? isOwnOpenDuel
            ? `Tu Duelo #${String(activeDuel.duel_id)} espera rival (${activeDuel.creator_goals}/5 · ${activeDuel.creator_score} pts). Copiá el enlace o cancelalo abajo`
            : `¡Te retó ${formatPlayerLabel(activeDuel.creator, nicknameMap, 4, 4)}! Meta: ${activeDuel.creator_goals}/5 (${activeDuel.creator_score} pts) · Apuesta: ${stroopsToXlm(activeDuel.stake).toFixed(2)} XLM`
          : "Creá un Duelo 1v1 on-chain, pateá tus 5 penales y compartí el enlace para retar a un amigo"
        : arenaMode === "pot"
          ? `Firmás 1 sola vez abajo (${entryFeeXlm.toFixed(0)} XLM) · Pateás los 5 penales sin popups y cobrás automático en el 5.º`
          : "Firmás 1 sola vez abajo (0 XLM) · Pateás los 5 penales sin popups y tu récord se guarda solo en el 5.º";

  const activeModeTagClass = activeSeries
    ? activeSeries.duel_id > 0n
      ? "duel"
      : activeSeries.with_pot
        ? "pot"
        : "free"
    : arenaMode;

  const activeModeTagLabel = activeSeries
    ? activeSeries.duel_id > 0n
      ? `Duelo #${String(activeSeries.duel_id)} · Sin Popups`
      : activeSeries.with_pot
        ? "Pozo · Auto-Cobro"
        : "Libre · Auto-Cierre"
    : arenaMode === "warmup"
      ? "Calentamiento"
      : arenaMode === "duel"
        ? "Duelo 1v1"
        : arenaMode === "pot"
          ? "Modo Pozo"
          : "Modo Libre";

  return (
    <div className="game-page">
      <section
        className="stadium-hero-shell"
        aria-label="Estadio de Tanda de Penales CR"
      >
        <header className="broadcast-bar">
          <div className="broadcast-brand">
            <h1 className="stadium-wordmark">Tanda de Penales CR</h1>
            <span className={`mode-live-tag mode-live-tag--${activeModeTagClass}`}>
              {activeModeTagLabel}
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

          <div
            className="stadium-audio-cluster"
            role="group"
            aria-label="Controles de ambiente y audio del estadio"
          >
            <button
              type="button"
              className={`btn-cluster-icon${
                sunsetMode ? " btn-cluster-icon--active" : ""
              }`}
              onClick={toggleSunsetMode}
              aria-pressed={sunsetMode}
              aria-label={
                sunsetMode
                  ? "Cambiar a noche cerrada en el estadio"
                  : "Cambiar a atardecer en La Sabana"
              }
              title={
                sunsetMode
                  ? "Iluminación: Atardecer en La Sabana"
                  : "Iluminación: Noche Cerrada"
              }
            >
              {sunsetMode ? (
                <Sun size={17} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Moon size={17} strokeWidth={2.2} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className={`btn-cluster-icon${
                nightRain ? " btn-cluster-icon--active" : ""
              }`}
              onClick={toggleNightRain}
              aria-pressed={nightRain}
              aria-label={
                nightRain
                  ? "Desactivar lluvia nocturna en el estadio"
                  : "Activar lluvia nocturna en el estadio"
              }
              title={
                nightRain
                  ? "Lluvia nocturna (visual + audio): ON"
                  : "Lluvia nocturna (visual + audio): OFF"
              }
            >
              <CloudRain size={17} strokeWidth={2.2} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={`btn-cluster-icon${
                ambienceOn && !muted ? " btn-cluster-icon--active" : ""
              }`}
              onClick={toggleAmbience}
              disabled={muted}
              aria-pressed={ambienceOn && !muted}
              aria-label={
                ambienceOn
                  ? "Silenciar sonido de la grada"
                  : "Activar sonido de la grada"
              }
              title={
                ambienceOn
                  ? "Sonido de la grada (murmullo de afición): ON"
                  : "Sonido de la grada (murmullo de afición): OFF"
              }
            >
              <Users size={17} strokeWidth={2.2} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={`btn-cluster-icon${
                !muted ? " btn-cluster-icon--sound-on" : " btn-cluster-icon--muted"
              }`}
              onClick={toggleMute}
              aria-pressed={!muted}
              aria-label={
                muted ? "Activar efectos de sonido" : "Silenciar efectos de sonido"
              }
              title={muted ? "Sonido general: OFF" : "Sonido general: ON"}
            >
              {muted ? (
                <VolumeX size={17} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Volume2 size={17} strokeWidth={2.2} aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="broadcast-actions">
            <div className="pot-broadcast-pill" title="Pozo acumulado en Testnet">
              <Trophy size={15} strokeWidth={2.3} aria-hidden="true" />
              <span>
                {prizePotXlm !== null
                  ? `${prizePotXlm.toFixed(0)} XLM`
                  : "Pozo"}
              </span>
            </div>

            {wallet.address && (accountFunded === false || xlmBalance < 5) && (
              <button
                type="button"
                className="btn-friendbot-pill"
                disabled={busyOp === "friendbot"}
                onClick={() => void handleFriendbotFund()}
              >
                <Sparkles size={14} strokeWidth={2.3} aria-hidden="true" />
                <span>
                  {busyOp === "friendbot" ? "Fondeando…" : "+10,000 XLM"}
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
                {wallet.isConnecting
                  ? "Cargando…"
                  : wallet.address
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
          difficulty={displayedDifficulty}
          selectedAim={selectedAim}
          selectedPower={selectedPower}
          onSelectAim={setSelectedAim}
          onSelectPower={setSelectedPower}
          onShoot={(aim, power) => void handleShoot(aim, power)}
          onShotLaunch={(kick) => {
            playKickStrikeSound(muted, kick.power === 1);
            triggerHaptic("kick");
          }}
          onShotImpact={(kick) => {
            playShotOutcomeSound(muted, kick.outcome as 0 | 1 | 2);
            triggerHaptic(
              kick.outcome === 0 ? "goal" : kick.outcome === 2 ? "post" : "saved"
            );
          }}
          isShooting={busyOp === "kick" || busyOp === "warmup-kick"}
          kicks={displayedKicks}
          lastKick={lastKick}
          shotSeq={shotSeq}
          muted={muted}
          nightRain={nightRain}
          sunsetMode={sunsetMode}
          prizePotXlm={prizePotXlm}
          statusPrompt={statusPrompt}
        />

        <div className="pitch-dock">
          <div className="dock-left-cluster">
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
                <strong>Práctica</strong>
                <span>Sin wallet</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={
                  activeSeries
                    ? !activeSeries.with_pot && activeSeries.duel_id === 0n
                    : arenaMode === "free"
                }
                disabled={Boolean(
                  activeSeries &&
                    (activeSeries.with_pot || activeSeries.duel_id > 0n)
                )}
                className={`dock-tab${
                  (
                    activeSeries
                      ? !activeSeries.with_pot && activeSeries.duel_id === 0n
                      : arenaMode === "free"
                  )
                    ? " dock-tab--active"
                    : ""
                }`}
                onClick={() => handleSelectMode("free")}
              >
                <strong>Libre (0 XLM)</strong>
                <span>1 firma · auto</span>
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
                <span>5/5: {jackpotPreviewText}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={
                  activeSeries
                    ? activeSeries.duel_id > 0n
                    : arenaMode === "duel"
                }
                disabled={Boolean(activeSeries && activeSeries.duel_id === 0n)}
                className={`dock-tab dock-tab--duel${
                  (
                    activeSeries
                      ? activeSeries.duel_id > 0n
                      : arenaMode === "duel"
                  )
                    ? " dock-tab--active"
                    : ""
                }`}
                onClick={() => handleSelectMode("duel")}
              >
                <strong>Duelo 1v1</strong>
                <span>Reto con link</span>
              </button>
            </div>

            {/* Difficulty Toggle: Mejenga vs Modo Keylor (1.5x pts) */}
            <div
              className="difficulty-toggle"
              role="group"
              aria-label="Dificultad del arquero"
            >
              <button
                type="button"
                disabled={Boolean(activeSeries) || isIncomingOpenDuel}
                className={`difficulty-btn${
                  displayedDifficulty === 0 ? " difficulty-btn--active" : ""
                }`}
                onClick={() => setDifficulty(0)}
              >
                Mejenga
              </button>
              <button
                type="button"
                disabled={Boolean(activeSeries) || isIncomingOpenDuel}
                className={`difficulty-btn difficulty-btn--keylor${
                  displayedDifficulty === 1 ? " difficulty-btn--active" : ""
                }`}
                onClick={() => setDifficulty(1)}
                title="Portero táctico que lee patrones repetidos y premia con 1.5× puntaje"
              >
                <Shield size={13} strokeWidth={2.4} aria-hidden="true" />
                <span>Keylor 1.5×</span>
              </button>
            </div>
          </div>

          <div className="dock-cta-zone">
            {onChainComplete && activeSeries ? (
              <button
                type="button"
                className="btn-primary-dock btn-primary-dock--settle"
                disabled={busyOp === "settle"}
                onClick={() => void handleSettleFallback()}
              >
                <CheckCircle2 size={19} strokeWidth={2.3} aria-hidden="true" />
                <span>
                  {busyOp === "settle"
                    ? "Liquidando…"
                    : `Cobrar y Guardar (${activeSeries.goals}/5)`}
                </span>
              </button>
            ) : activeSeries ? (
              <div className="active-series-controls">
                <span className="active-series-status">
                  <Flame size={16} strokeWidth={2.3} aria-hidden="true" />
                  <span>
                    {hasLocalSessionKey
                      ? `Sesión rápida (${activeSeries.kicks_taken}/5)`
                      : `Tanda en cancha (${activeSeries.kicks_taken}/5)`}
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
                    {busyOp === "forfeit" ? "Saliendo…" : "Abandonar"}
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
                      ? `Jugar Pozo (${prizePotXlm.toFixed(0)} XLM)`
                      : "Competir por el Pozo"}
                  </span>
                  <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </div>
            ) : arenaMode === "duel" ? (
              <div className="start-series-zone">
                {isIncomingOpenDuel && activeDuel ? (
                  isOwnOpenDuel ? (
                    <>
                      <button
                        type="button"
                        className="btn-primary-dock"
                        onClick={() =>
                          setSummaryModal({
                            mode: "duel",
                            difficulty: (activeDuel.difficulty === 1 ? 1 : 0) as DifficultyMode,
                            goals: activeDuel.creator_goals,
                            score: activeDuel.creator_score,
                            won: activeDuel.creator_goals >= 3,
                            perfect: activeDuel.creator_goals === 5,
                            payoutXlm: 0,
                            kicks: activeDuel.creator_kicks,
                            duel: activeDuel,
                            playerAddress: wallet.address,
                          })
                        }
                      >
                        <Swords size={17} strokeWidth={2.3} aria-hidden="true" />
                        <span>Compartir Duelo #{String(activeDuel.duel_id)}</span>
                      </button>
                      <button
                        type="button"
                        className="btn-dock-ghost"
                        disabled={busyOp === "duel-cancel"}
                        onClick={() => void handleCancelDuel(activeDuel.duel_id)}
                      >
                        <span>
                          {busyOp === "duel-cancel"
                            ? "Cancelando…"
                            : "Cancelar y recuperar XLM"}
                        </span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-primary-dock btn-primary-dock--settle"
                        disabled={busyOp === "duel-accept"}
                        onClick={() => void handleAcceptDuel(activeDuel)}
                      >
                        <Swords size={18} strokeWidth={2.4} aria-hidden="true" />
                        <span>
                          {busyOp === "duel-accept"
                            ? "Aceptando reto…"
                            : !wallet.address
                              ? "Conectar para Aceptar Duelo"
                              : `Aceptar Duelo #${String(activeDuel.duel_id)} (${stroopsToXlm(activeDuel.stake).toFixed(0)} XLM)`}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn-dock-ghost"
                        onClick={() => {
                          setActiveDuel(null);
                          setUrlDuelId(null);
                          if (typeof window !== "undefined") {
                            const u = new URL(window.location.href);
                            u.searchParams.delete("duel");
                            window.history.replaceState({}, "", u.toString());
                          }
                        }}
                      >
                        <span>Crear nuevo</span>
                      </button>
                    </>
                  )
                ) : (
                  <>
                    <div
                      className="duel-stake-pills"
                      role="group"
                      aria-label="Apuesta del duelo"
                    >
                      {[0, 1, 5].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          className={`duel-stake-pill${
                            duelStakeXlm === amt ? " duel-stake-pill--active" : ""
                          }`}
                          onClick={() => setDuelStakeXlm(amt)}
                        >
                          {amt === 0 ? "Amistoso" : `${amt} XLM`}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="btn-primary-dock"
                      disabled={busyOp === "duel-create"}
                      onClick={() => void handleCreateDuel()}
                    >
                      <Swords size={18} strokeWidth={2.4} aria-hidden="true" />
                      <span>
                        {busyOp === "duel-create"
                          ? "Creando Duelo…"
                          : !wallet.address
                            ? "Conectar para Retar"
                            : `Crear Duelo 1v1 (${duelStakeXlm} XLM)`}
                      </span>
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="start-series-zone">
                <button
                  type="button"
                  className="btn-primary-dock"
                  disabled={busyOp === "start"}
                  onClick={() => void handleStartSeries(arenaMode === "pot")}
                >
                  <Play size={18} strokeWidth={2.4} aria-hidden="true" />
                  <span>
                    {busyOp === "start"
                      ? "Preparando sesión…"
                      : !wallet.address
                        ? "Conectar Wallet para Jugar"
                        : arenaMode === "pot"
                          ? `Iniciar Pozo (${entryFeeXlm.toFixed(0)} XLM · 1 firma)`
                          : "Iniciar Oficial (0 XLM · 1 firma)"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <main className="clubhouse-main">
        <div className="clubhouse-container">
          <CareerAndLeaderboard
            walletAddress={wallet.address}
            career={career}
            lastRecap={lastRecap}
            leaderboard={leaderboard}
            season={season}
            hallOfFame={hallOfFame}
            latestLedger={ttlSnapshot?.latestLedger ?? null}
            overviewLoaded={overviewLoaded}
            totalSeries={totalSeries}
            totalGoals={totalGoals}
            isSeedingPot={busyOp === "seed"}
            isSavingNickname={busyOp === "nickname"}
            isAdvancingSeason={busyOp === "season"}
            onSeedPot={() => void handleSeedPot()}
            onSaveNickname={(nick) => void handleSetNickname(nick)}
            onAdvanceSeason={() => void handleAdvanceSeason()}
            onConnectWallet={() => void wallet.connect()}
          />

          <div
            className="clubhouse-social-tabs"
            role="tablist"
            aria-label="Secciones sociales del Clubhouse"
          >
            <button
              type="button"
              role="tab"
              aria-selected={clubhouseTab === "lobby"}
              className={`clubhouse-social-tab${
                clubhouseTab === "lobby" ? " clubhouse-social-tab--active" : ""
              }`}
              onClick={() => setClubhouseTab("lobby")}
            >
              <span>Lobby 1v1 &amp; Actividad en Cadena</span>
              <span className="clubhouse-tab-badge">{openDuels.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={clubhouseTab === "keeper"}
              className={`clubhouse-social-tab${
                clubhouseTab === "keeper" ? " clubhouse-social-tab--active" : ""
              }`}
              onClick={() => setClubhouseTab("keeper")}
            >
              <span>Reto Keylor 1v1 (Commit-Reveal)</span>
              <span className="clubhouse-tab-badge">
                {openKeeperDuels.length}
              </span>
            </button>
          </div>

          {clubhouseTab === "keeper" ? (
            <KeeperDuelSection
              walletAddress={wallet.address}
              openKeeperDuels={openKeeperDuels}
              activeKeeperDuel={activeKeeperDuel}
              latestLedger={ttlSnapshot?.latestLedger ?? null}
              nicknameMap={nicknameMap}
              isBusy={Boolean(busyOp)}
              onCreateKeeperDuel={(a, p, s) =>
                void handleCreateKeeperDuel(a, p, s)
              }
              onAcceptKeeperDuel={(kd, d) =>
                void handleAcceptKeeperDuel(kd, d)
              }
              onRevealKeeperDuel={(id, backup) =>
                void handleRevealKeeperDuel(id, backup)
              }
              onCancelKeeperDuel={(id) => void handleCancelKeeperDuel(id)}
              onClaimKeeperDuelTimeout={(id) =>
                void handleClaimKeeperDuelTimeout(id)
              }
              onSelectKeeperDuel={(kd) => setActiveKeeperDuel(kd)}
            />
          ) : (
            <LiveClubhouseFeed
              openDuels={openDuels}
              activityItems={activityItems}
              nicknameMap={nicknameMap}
              walletAddress={wallet.address}
              isBusy={Boolean(busyOp)}
              isLoadingFeed={isLoadingFeed}
              onAcceptDuel={handleJoinLobbyDuel}
              onCancelDuel={(duelId) => void handleCancelDuel(duelId)}
              onRefreshFeed={() => void refreshFeed()}
            />
          )}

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
            Stellar Soroban Testnet (v5: Commit-Reveal 1v1 · Muerte Súbita ·
            Copas · 5 Zonas · PWA Offline).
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

      <MatchSummaryModal
        summary={summaryModal}
        nicknameMap={nicknameMap}
        unlockedBadgesCount={career ? countUnlockedBadges(career.badges) : 0}
        onClose={() => setSummaryModal(null)}
        onRequestRematch={handleRequestRematch}
        onPlayAgain={() => {
          setRecentFinishedSnap(null);
          if (arenaMode === "warmup") {
            handleResetWarmup();
          } else {
            setLastKick(null);
            setShotSeq(0);
          }
        }}
      />
    </div>
  );
}
