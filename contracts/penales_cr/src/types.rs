use soroban_sdk::{contracterror, contracttype, Address, BytesN, String, Vec};

pub const BADGE_FIRST_WIN: u32 = 1 << 0; // Ganar tanda (>= 3 goles)
pub const BADGE_PERFECT_FIVE: u32 = 1 << 1; // 5/5 Oro Perfecto
pub const BADGE_KEYLOR_SLAYER: u32 = 1 << 2; // Ganar tanda en Modo Keylor
pub const BADGE_PANENKA_ICE: u32 = 1 << 3; // Anotar gol Panenka al centro
pub const BADGE_DUEL_CHAMP: u32 = 1 << 4; // Ganar un Duelo 1v1 o Reto Keylor on-chain
pub const BADGE_POT_WINNER: u32 = 1 << 5; // Cobrar premio XLM del Pozo

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    ActiveSeriesExists = 1,
    NoActiveSeries = 2,
    SeriesAlreadyComplete = 3,
    SeriesIncomplete = 4,
    InvalidAim = 5,
    InvalidPower = 6,
    InvalidAmount = 7,
    InvalidDifficulty = 8,
    SessionExpired = 9,
    DuelNotFound = 10,
    DuelNotOpen = 11,
    CannotSelfDuel = 12,
    DuelNotCancellable = 13,
    Unauthorized = 14,
    InvalidNickname = 15,
    InvalidCommitReveal = 16,
    InvalidKeeperDives = 17,
    RevealTimeoutNotReached = 18,
    SeasonNotEnded = 19,
    NoSeasonChampion = 20,
}

/// 5 real target zones on the goalmouth:
/// 0 = TopLeft (Ángulo Izq), 1 = BottomLeft (Raso Izq), 2 = Center (Panenka),
/// 3 = TopRight (Ángulo Der), 4 = BottomRight (Raso Der).
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Aim {
    TopLeft = 0,
    BottomLeft = 1,
    Center = 2,
    TopRight = 3,
    BottomRight = 4,
}

impl Aim {
    pub fn from_u32(val: u32) -> Result<Self, Error> {
        match val {
            0 => Ok(Aim::TopLeft),
            1 => Ok(Aim::BottomLeft),
            2 => Ok(Aim::Center),
            3 => Ok(Aim::TopRight),
            4 => Ok(Aim::BottomRight),
            _ => Err(Error::InvalidAim),
        }
    }

    /// Lateral side bucket: 0 = Left, 1 = Center, 2 = Right.
    pub fn side(self) -> u32 {
        match self {
            Aim::TopLeft | Aim::BottomLeft => 0,
            Aim::Center => 1,
            Aim::TopRight | Aim::BottomRight => 2,
        }
    }

    pub fn is_top_corner(self) -> bool {
        matches!(self, Aim::TopLeft | Aim::TopRight)
    }
}

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum ShotPower {
    Placed = 0,
    Power = 1,
}

impl ShotPower {
    pub fn from_u32(val: u32) -> Result<Self, Error> {
        match val {
            0 => Ok(ShotPower::Placed),
            1 => Ok(ShotPower::Power),
            _ => Err(Error::InvalidPower),
        }
    }
}

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Difficulty {
    /// Classic friendly goalkeeper ("Mejenga").
    Mejenga = 0,
    /// Tactical adaptive goalkeeper ("Modo Keylor") awarding 1.5x points.
    Keylor = 1,
}

impl Difficulty {
    pub fn from_u32(val: u32) -> Result<Self, Error> {
        match val {
            0 => Ok(Difficulty::Mejenga),
            1 => Ok(Difficulty::Keylor),
            _ => Err(Error::InvalidDifficulty),
        }
    }
}

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum ShotOutcome {
    Goal = 0,
    Saved = 1,
    Post = 2,
}

/// Lifecycle state of an asynchronous 1v1 PvP duel stored in `temporary()` storage.
/// 0 = CreatorPlaying, 1 = WaitingChallenger, 2 = ChallengerPlaying, 3 = Completed, 4 = Cancelled
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum DuelStatus {
    CreatorPlaying = 0,
    WaitingChallenger = 1,
    ChallengerPlaying = 2,
    Completed = 3,
    Cancelled = 4,
}

/// Lifecycle state of a Commit-Reveal 1v1 Shooter-vs-Human-Keeper duel (`temporary()` storage).
/// 0 = WaitingKeeper, 1 = WaitingReveal, 2 = Resolved, 3 = Cancelled
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum KeeperDuelStatus {
    WaitingKeeper = 0,
    WaitingReveal = 1,
    Resolved = 2,
    Cancelled = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct KickRecord {
    pub kick_number: u32,
    pub aim: u32,
    pub power: u32,
    pub keeper_dive: u32,
    pub outcome: u32,
    pub points_awarded: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ActiveSeries {
    pub player: Address,
    pub session_key: Address,
    pub session_expires_ledger: u32,
    pub with_pot: bool,
    pub difficulty: u32,
    pub duel_id: u64,
    pub entry_paid: i128,
    pub kicks_taken: u32,
    pub goals: u32,
    pub current_streak: u32,
    pub score: u32,
    pub started_ledger: u32,
    pub kicks: Vec<KickRecord>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LastRecap {
    pub player: Address,
    pub with_pot: bool,
    pub difficulty: u32,
    pub duel_id: u64,
    pub goals: u32,
    pub score: u32,
    pub won: bool,
    pub payout: i128,
    pub settled_ledger: u32,
    pub kicks: Vec<KickRecord>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlayerCareer {
    pub player: Address,
    pub nickname: String,
    pub badges: u32,
    pub series_played: u32,
    pub series_won: u32,
    pub total_goals: u32,
    pub best_score: u32,
    pub perfect_fives: u32,
    pub total_xlm_won: i128,
    pub last_played_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LeaderboardEntry {
    pub player: Address,
    pub nickname: String,
    pub badges: u32,
    pub best_score: u32,
    pub total_goals: u32,
    pub series_won: u32,
    pub perfect_fives: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GlobalStats {
    pub total_series: u32,
    pub total_kicks: u32,
    pub total_goals: u32,
    pub prize_pot: i128,
    pub duel_escrow: i128,
    pub total_duels: u32,
    pub entry_fee: i128,
    pub token: Address,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SettleSummary {
    pub goals: u32,
    pub score: u32,
    pub difficulty: u32,
    pub won: bool,
    pub perfect: bool,
    pub payout: i128,
    pub career: PlayerCareer,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DuelMatch {
    pub duel_id: u64,
    pub creator: Address,
    pub challenger: Option<Address>,
    pub stake: i128,
    pub difficulty: u32,
    pub status: u32,
    pub creator_goals: u32,
    pub creator_score: u32,
    pub creator_kicks: Vec<KickRecord>,
    pub challenger_goals: u32,
    pub challenger_score: u32,
    pub challenger_kicks: Vec<KickRecord>,
    pub sudden_death_rounds: u32,
    pub creator_sd_goals: u32,
    pub challenger_sd_goals: u32,
    pub winner: Option<Address>,
    pub is_tie: bool,
    pub created_ledger: u32,
    pub resolved_ledger: u32,
}

/// Commit-Reveal 1v1 PvP where the challenger plays as the human goalkeeper ("¡Atajá vos como Keylor!").
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct KeeperDuel {
    pub kduel_id: u64,
    pub shooter: Address,
    pub keeper: Option<Address>,
    pub stake: i128,
    pub commit_hash: BytesN<32>,
    pub status: u32,
    pub keeper_dives: Vec<u32>,
    pub kicks: Vec<KickRecord>,
    pub shooter_goals: u32,
    pub keeper_saves: u32,
    pub winner: Option<Address>,
    pub created_ledger: u32,
    pub reveal_deadline_ledger: u32,
    pub resolved_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeasonInfo {
    pub season_id: u32,
    pub started_ledger: u32,
    pub ends_ledger: u32,
    pub series_count: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeasonChampion {
    pub season_id: u32,
    pub champion: Address,
    pub nickname: String,
    pub best_score: u32,
    pub prize_awarded: i128,
    pub closed_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct KickResult {
    pub record: KickRecord,
    pub auto_settled: bool,
    pub final_goals: u32,
    pub final_score: u32,
    pub final_won: bool,
    pub final_perfect: bool,
    pub final_payout: i128,
    pub duel_id: u64,
    pub duel_status: u32,
}
