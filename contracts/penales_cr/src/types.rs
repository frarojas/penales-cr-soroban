use soroban_sdk::{contracterror, contracttype, Address, Vec};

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
}

#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Aim {
    Left = 0,
    Center = 1,
    Right = 2,
}

impl Aim {
    pub fn from_u32(val: u32) -> Result<Self, Error> {
        match val {
            0 => Ok(Aim::Left),
            1 => Ok(Aim::Center),
            2 => Ok(Aim::Right),
            _ => Err(Error::InvalidAim),
        }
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
    pub winner: Option<Address>,
    pub is_tie: bool,
    pub created_ledger: u32,
    pub resolved_ledger: u32,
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
