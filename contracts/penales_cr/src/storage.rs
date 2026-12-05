use soroban_sdk::{Address, Env, String, Vec};

use crate::ttl::{
    DataKey, CAREER_TTL_EXTEND, CAREER_TTL_THRESHOLD, DUEL_TTL_EXTEND, DUEL_TTL_THRESHOLD,
    INSTANCE_TTL_EXTEND, INSTANCE_TTL_THRESHOLD, MAX_HALL_OF_FAME, MAX_OPEN_DUELS,
    RECAP_TTL_EXTEND, RECAP_TTL_THRESHOLD, SEASON_DURATION_LEDGERS, SERIES_TTL_EXTEND,
    SERIES_TTL_THRESHOLD,
};
use crate::types::{
    ActiveSeries, DuelMatch, GlobalStats, KeeperDuel, LastRecap, LeaderboardEntry, PlayerCareer,
    SeasonChampion, SeasonInfo,
};

pub fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND);
}

pub fn write_config(env: &Env, token: &Address, entry_fee: i128) {
    let now_seq = env.ledger().sequence();
    env.storage().instance().set(&DataKey::Token, token);
    env.storage().instance().set(&DataKey::EntryFee, &entry_fee);
    env.storage().instance().set(&DataKey::NextDuelId, &1u64);
    env.storage()
        .instance()
        .set(&DataKey::OpenDuels, &Vec::<u64>::new(env));
    env.storage()
        .instance()
        .set(&DataKey::NextKeeperDuelId, &1u64);
    env.storage()
        .instance()
        .set(&DataKey::OpenKeeperDuels, &Vec::<u64>::new(env));
    env.storage().instance().set(
        &DataKey::Season,
        &SeasonInfo {
            season_id: 1,
            started_ledger: now_seq,
            ends_ledger: now_seq.saturating_add(SEASON_DURATION_LEDGERS),
            series_count: 0,
        },
    );
    env.storage()
        .instance()
        .set(&DataKey::HallOfFame, &Vec::<SeasonChampion>::new(env));
}

pub fn read_token(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&DataKey::Token)
        .expect("contract initialized")
}

pub fn read_entry_fee(env: &Env) -> i128 {
    env.storage()
        .instance()
        .get(&DataKey::EntryFee)
        .unwrap_or(10_000_000)
}

pub fn next_duel_id(env: &Env) -> u64 {
    let current: u64 = env
        .storage()
        .instance()
        .get(&DataKey::NextDuelId)
        .unwrap_or(1);
    env.storage()
        .instance()
        .set(&DataKey::NextDuelId, &current.saturating_add(1));
    current
}

pub fn next_keeper_duel_id(env: &Env) -> u64 {
    let current: u64 = env
        .storage()
        .instance()
        .get(&DataKey::NextKeeperDuelId)
        .unwrap_or(1);
    env.storage()
        .instance()
        .set(&DataKey::NextKeeperDuelId, &current.saturating_add(1));
    current
}

pub fn read_open_duel_ids(env: &Env) -> Vec<u64> {
    env.storage()
        .instance()
        .get(&DataKey::OpenDuels)
        .unwrap_or_else(|| Vec::new(env))
}

pub fn add_open_duel_id(env: &Env, duel_id: u64) {
    let existing = read_open_duel_ids(env);
    let mut updated = Vec::new(env);
    updated.push_back(duel_id);
    for id in existing.iter() {
        if id != duel_id && updated.len() < MAX_OPEN_DUELS {
            updated.push_back(id);
        }
    }
    env.storage().instance().set(&DataKey::OpenDuels, &updated);
}

pub fn remove_open_duel_id(env: &Env, duel_id: u64) {
    let existing = read_open_duel_ids(env);
    let mut updated = Vec::new(env);
    for id in existing.iter() {
        if id != duel_id {
            updated.push_back(id);
        }
    }
    env.storage().instance().set(&DataKey::OpenDuels, &updated);
}

pub fn read_open_keeper_duel_ids(env: &Env) -> Vec<u64> {
    env.storage()
        .instance()
        .get(&DataKey::OpenKeeperDuels)
        .unwrap_or_else(|| Vec::new(env))
}

pub fn add_open_keeper_duel_id(env: &Env, kduel_id: u64) {
    let existing = read_open_keeper_duel_ids(env);
    let mut updated = Vec::new(env);
    updated.push_back(kduel_id);
    for id in existing.iter() {
        if id != kduel_id && updated.len() < MAX_OPEN_DUELS {
            updated.push_back(id);
        }
    }
    env.storage()
        .instance()
        .set(&DataKey::OpenKeeperDuels, &updated);
}

pub fn remove_open_keeper_duel_id(env: &Env, kduel_id: u64) {
    let existing = read_open_keeper_duel_ids(env);
    let mut updated = Vec::new(env);
    for id in existing.iter() {
        if id != kduel_id {
            updated.push_back(id);
        }
    }
    env.storage()
        .instance()
        .set(&DataKey::OpenKeeperDuels, &updated);
}

pub fn read_season(env: &Env) -> SeasonInfo {
    env.storage()
        .instance()
        .get(&DataKey::Season)
        .unwrap_or_else(|| {
            let now_seq = env.ledger().sequence();
            SeasonInfo {
                season_id: 1,
                started_ledger: now_seq,
                ends_ledger: now_seq.saturating_add(SEASON_DURATION_LEDGERS),
                series_count: 0,
            }
        })
}

pub fn write_season(env: &Env, season: &SeasonInfo) {
    env.storage().instance().set(&DataKey::Season, season);
}

pub fn read_hall_of_fame(env: &Env) -> Vec<SeasonChampion> {
    env.storage()
        .instance()
        .get(&DataKey::HallOfFame)
        .unwrap_or_else(|| Vec::new(env))
}

pub fn push_hall_of_fame(env: &Env, champ: SeasonChampion) {
    let existing = read_hall_of_fame(env);
    let mut updated = Vec::new(env);
    updated.push_back(champ);
    for entry in existing.iter() {
        if updated.len() < MAX_HALL_OF_FAME {
            updated.push_back(entry);
        }
    }
    env.storage().instance().set(&DataKey::HallOfFame, &updated);
}

pub fn read_stats(env: &Env) -> GlobalStats {
    env.storage()
        .instance()
        .get(&DataKey::Stats)
        .expect("stats initialized")
}

pub fn write_stats(env: &Env, stats: &GlobalStats) {
    env.storage().instance().set(&DataKey::Stats, stats);
}

pub fn read_board(env: &Env) -> Vec<LeaderboardEntry> {
    env.storage()
        .instance()
        .get(&DataKey::Board)
        .unwrap_or_else(|| Vec::new(env))
}

pub fn write_board(env: &Env, board: &Vec<LeaderboardEntry>) {
    env.storage().instance().set(&DataKey::Board, board);
}

pub fn read_active_series(env: &Env, player: &Address) -> Option<ActiveSeries> {
    let key = DataKey::Series(player.clone());
    env.storage().temporary().get(&key)
}

pub fn write_active_series(env: &Env, series: &ActiveSeries) {
    let key = DataKey::Series(series.player.clone());
    env.storage().temporary().set(&key, series);
    env.storage()
        .temporary()
        .extend_ttl(&key, SERIES_TTL_THRESHOLD, SERIES_TTL_EXTEND);
}

pub fn remove_active_series(env: &Env, player: &Address) {
    let key = DataKey::Series(player.clone());
    env.storage().temporary().remove(&key);
}

pub fn read_last_recap(env: &Env, player: &Address) -> Option<LastRecap> {
    let key = DataKey::Recap(player.clone());
    env.storage().temporary().get(&key)
}

pub fn write_last_recap(env: &Env, recap: &LastRecap) {
    let key = DataKey::Recap(recap.player.clone());
    env.storage().temporary().set(&key, recap);
    env.storage()
        .temporary()
        .extend_ttl(&key, RECAP_TTL_THRESHOLD, RECAP_TTL_EXTEND);
}

pub fn read_duel(env: &Env, duel_id: u64) -> Option<DuelMatch> {
    let key = DataKey::Duel(duel_id);
    env.storage().temporary().get(&key)
}

pub fn write_duel(env: &Env, duel: &DuelMatch) {
    let key = DataKey::Duel(duel.duel_id);
    env.storage().temporary().set(&key, duel);
    env.storage()
        .temporary()
        .extend_ttl(&key, DUEL_TTL_THRESHOLD, DUEL_TTL_EXTEND);
}

pub fn read_keeper_duel(env: &Env, kduel_id: u64) -> Option<KeeperDuel> {
    let key = DataKey::KeeperDuel(kduel_id);
    env.storage().temporary().get(&key)
}

pub fn write_keeper_duel(env: &Env, kduel: &KeeperDuel) {
    let key = DataKey::KeeperDuel(kduel.kduel_id);
    env.storage().temporary().set(&key, kduel);
    env.storage()
        .temporary()
        .extend_ttl(&key, DUEL_TTL_THRESHOLD, DUEL_TTL_EXTEND);
}

pub fn read_career(env: &Env, player: &Address) -> PlayerCareer {
    let key = DataKey::Career(player.clone());
    env.storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| PlayerCareer {
            player: player.clone(),
            nickname: String::from_str(env, ""),
            badges: 0,
            series_played: 0,
            series_won: 0,
            total_goals: 0,
            best_score: 0,
            perfect_fives: 0,
            total_xlm_won: 0,
            last_played_ledger: 0,
        })
}

pub fn write_career(env: &Env, career: &PlayerCareer) {
    let key = DataKey::Career(career.player.clone());
    env.storage().persistent().set(&key, career);
    env.storage()
        .persistent()
        .extend_ttl(&key, CAREER_TTL_THRESHOLD, CAREER_TTL_EXTEND);
}
