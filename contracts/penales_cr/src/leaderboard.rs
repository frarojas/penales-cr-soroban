use soroban_sdk::{Env, Vec};

use crate::storage::{read_board, write_board};
use crate::ttl::MAX_LEADERBOARD_SIZE;
use crate::types::{LeaderboardEntry, PlayerCareer};

fn is_better(a: &LeaderboardEntry, b: &LeaderboardEntry) -> bool {
    if a.best_score != b.best_score {
        return a.best_score > b.best_score;
    }
    if a.total_goals != b.total_goals {
        return a.total_goals > b.total_goals;
    }
    a.series_won > b.series_won
}

pub fn sync_leaderboard(env: &Env, career: &PlayerCareer) {
    let current = read_board(env);
    let candidate = LeaderboardEntry {
        player: career.player.clone(),
        nickname: career.nickname.clone(),
        badges: career.badges,
        best_score: career.best_score,
        total_goals: career.total_goals,
        series_won: career.series_won,
        perfect_fives: career.perfect_fives,
    };

    let mut filtered: Vec<LeaderboardEntry> = Vec::new(env);
    for entry in current.iter() {
        if entry.player != candidate.player {
            filtered.push_back(entry);
        }
    }

    let mut updated: Vec<LeaderboardEntry> = Vec::new(env);
    let mut inserted = false;

    for entry in filtered.iter() {
        if !inserted && is_better(&candidate, &entry) {
            if updated.len() < MAX_LEADERBOARD_SIZE {
                updated.push_back(candidate.clone());
            }
            inserted = true;
        }
        if updated.len() < MAX_LEADERBOARD_SIZE {
            updated.push_back(entry);
        }
    }

    if !inserted && updated.len() < MAX_LEADERBOARD_SIZE {
        updated.push_back(candidate);
    }

    write_board(env, &updated);
}

/// Refreshes a player's nickname & badges in the Top-5 board ONLY if they already rank on it.
pub fn sync_leaderboard_profile(env: &Env, career: &PlayerCareer) {
    let current = read_board(env);
    let mut changed = false;
    let mut updated: Vec<LeaderboardEntry> = Vec::new(env);
    for mut entry in current.iter() {
        if entry.player == career.player {
            entry.nickname = career.nickname.clone();
            entry.badges = career.badges;
            changed = true;
        }
        updated.push_back(entry);
    }
    if changed {
        write_board(env, &updated);
    }
}
