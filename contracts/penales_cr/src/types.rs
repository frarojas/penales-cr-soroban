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
pub enum ShotOutcome {
    Goal = 0,
    Saved = 1,
    Post = 2,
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
    pub with_pot: bool,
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
    pub entry_fee: i128,
    pub token: Address,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SettleSummary {
    pub goals: u32,
    pub score: u32,
    pub won: bool,
    pub perfect: bool,
    pub payout: i128,
    pub career: PlayerCareer,
}
