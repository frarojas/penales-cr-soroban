use soroban_sdk::{contracttype, Address};

/// Approximate ledgers per day on Stellar (~5 seconds per ledger).
pub const DAY_IN_LEDGERS: u32 = 17_280;

/// Instance storage holds bounded global config, prize pot counter, Top-5 leaderboard,
/// active Season metadata, Hall of Fame (last 5 champions), and Open-Duels lobbies.
/// Shared single TTL with the contract Wasm/instance: extend to 30 days whenever < 7 days remain.
pub const INSTANCE_TTL_THRESHOLD: u32 = 7 * DAY_IN_LEDGERS; // 120,960 ledgers
pub const INSTANCE_TTL_EXTEND: u32 = 30 * DAY_IN_LEDGERS; // 518,400 ledgers

/// Persistent storage holds irreplaceable player career stats, nickname, and achievement badges.
/// Active players extend their own career record to 120 days whenever < 30 days remain.
pub const CAREER_TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS; // 518,400 ledgers
pub const CAREER_TTL_EXTEND: u32 = 120 * DAY_IN_LEDGERS; // 2,073,600 ledgers

/// Temporary storage for an in-progress 5-kick shootout.
pub const SERIES_TTL_THRESHOLD: u32 = DAY_IN_LEDGERS; // 17,280 ledgers
pub const SERIES_TTL_EXTEND: u32 = 2 * DAY_IN_LEDGERS; // 34,560 ledgers

/// Explicit session-key validity window in ledgers (~1 hour = 720 ledgers), extended on every kick.
pub const SESSION_KEY_TTL_LEDGERS: u32 = 720;

/// Logical inactivity window in ledgers (~30 minutes = 360 ledgers) after which a player
/// may also start a fresh solo series even before network background deletion sweeps the key.
pub const SERIES_SESSION_LEDGERS: u32 = 360;

/// Temporary storage for the last completed 5-kick replay (~6h threshold -> ~24h extend).
pub const RECAP_TTL_THRESHOLD: u32 = DAY_IN_LEDGERS / 4; // 4,320 ledgers
pub const RECAP_TTL_EXTEND: u32 = DAY_IN_LEDGERS; // 17,280 ledgers

/// Temporary storage for asynchronous 1v1 PvP duels & Commit-Reveal Keeper Duels (~24h -> ~48h).
pub const DUEL_TTL_THRESHOLD: u32 = DAY_IN_LEDGERS; // 17,280 ledgers
pub const DUEL_TTL_EXTEND: u32 = 2 * DAY_IN_LEDGERS; // 34,560 ledgers

/// Commit-Reveal shooter reveal deadline (~24h after keeper submits dives).
pub const REVEAL_WINDOW_LEDGERS: u32 = DAY_IN_LEDGERS; // 17,280 ledgers

/// Weekly Copa Pura Vida season duration (~7 days).
pub const SEASON_DURATION_LEDGERS: u32 = 7 * DAY_IN_LEDGERS; // 120,960 ledgers

pub const KICKS_PER_SERIES: u32 = 5;
pub const MAX_LEADERBOARD_SIZE: u32 = 5;
pub const MAX_OPEN_DUELS: u32 = 5;
pub const MAX_HALL_OF_FAME: u32 = 5;
pub const MAX_NICKNAME_LEN: u32 = 16;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    // Instance storage keys (shared contract TTL, strictly bounded)
    Token,
    EntryFee,
    Stats,
    Board,
    NextDuelId,
    OpenDuels,
    NextKeeperDuelId,
    OpenKeeperDuels,
    Season,
    HallOfFame,

    // Persistent storage keys (long-lived per-player career, nickname & badges)
    Career(Address),

    // Temporary storage keys (ephemeral session, recent match recap & async 1v1 duels)
    Series(Address),
    Recap(Address),
    Duel(u64),
    KeeperDuel(u64),
}
