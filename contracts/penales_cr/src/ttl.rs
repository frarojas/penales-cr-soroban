use soroban_sdk::{contracttype, Address};

/// Approximate ledgers per day on Stellar (~5 seconds per ledger).
pub const DAY_IN_LEDGERS: u32 = 17_280;

/// Instance storage holds bounded global config, prize pot counter, duel counter, and Top-5 leaderboard.
/// Shared single TTL with the contract Wasm/instance: extend to 30 days whenever < 7 days remain.
pub const INSTANCE_TTL_THRESHOLD: u32 = 7 * DAY_IN_LEDGERS; // 120,960 ledgers
pub const INSTANCE_TTL_EXTEND: u32 = 30 * DAY_IN_LEDGERS; // 518,400 ledgers

/// Persistent storage holds irreplaceable player career stats and trophies.
/// Active players extend their own career record to 120 days whenever < 30 days remain.
pub const CAREER_TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS; // 518,400 ledgers
pub const CAREER_TTL_EXTEND: u32 = 120 * DAY_IN_LEDGERS; // 2,073,600 ledgers

/// Temporary storage for an in-progress 5-kick shootout.
/// Kept short (~1 day threshold -> ~2 days extend, matching network temporary floor)
/// and refreshed on every kick. Abandoned series self-delete permanently with zero archival cost.
pub const SERIES_TTL_THRESHOLD: u32 = DAY_IN_LEDGERS; // 17,280 ledgers
pub const SERIES_TTL_EXTEND: u32 = 2 * DAY_IN_LEDGERS; // 34,560 ledgers

/// Explicit session-key validity window in ledgers (~1 hour = 720 ledgers), extended on every kick.
/// Enforced strictly on-chain via `env.ledger().sequence() <= series.session_expires_ledger`.
pub const SESSION_KEY_TTL_LEDGERS: u32 = 720;

/// Logical inactivity window in ledgers (~30 minutes = 360 ledgers) after which a player
/// may also start a fresh solo series even before network background deletion sweeps the key.
pub const SERIES_SESSION_LEDGERS: u32 = 360;

/// Temporary storage for the last completed 5-kick replay (~6h threshold -> ~24h extend).
pub const RECAP_TTL_THRESHOLD: u32 = DAY_IN_LEDGERS / 4; // 4,320 ledgers
pub const RECAP_TTL_EXTEND: u32 = DAY_IN_LEDGERS; // 17,280 ledgers

/// Temporary storage for asynchronous 1v1 PvP duels (~24h threshold -> ~48h extend).
pub const DUEL_TTL_THRESHOLD: u32 = DAY_IN_LEDGERS; // 17,280 ledgers
pub const DUEL_TTL_EXTEND: u32 = 2 * DAY_IN_LEDGERS; // 34,560 ledgers

pub const KICKS_PER_SERIES: u32 = 5;
pub const MAX_LEADERBOARD_SIZE: u32 = 5;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    // Instance storage keys (shared contract TTL)
    Token,
    EntryFee,
    Stats,
    Board,
    NextDuelId,

    // Persistent storage keys (long-lived per-player career, restorable if archived)
    Career(Address),

    // Temporary storage keys (ephemeral session, recent match recap & async 1v1 duels)
    Series(Address),
    Recap(Address),
    Duel(u64),
}
