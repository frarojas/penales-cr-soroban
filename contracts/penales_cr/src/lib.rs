#![no_std]

pub mod engine;
pub mod leaderboard;
pub mod storage;
pub mod ttl;
pub mod types;

use soroban_sdk::{contract, contractevent, contractimpl, token, Address, Env, Vec};

use crate::engine::{compute_payout, evaluate_shot};
use crate::leaderboard::sync_leaderboard;
use crate::storage::{
    bump_instance, read_active_series, read_board, read_career, read_entry_fee, read_last_recap,
    read_stats, read_token, remove_active_series, write_active_series, write_board, write_career,
    write_config, write_last_recap, write_stats,
};
use crate::ttl::{KICKS_PER_SERIES, SERIES_SESSION_LEDGERS};
use crate::types::{
    ActiveSeries, Aim, Error, GlobalStats, KickRecord, LastRecap, LeaderboardEntry, PlayerCareer,
    SettleSummary, ShotOutcome, ShotPower,
};

#[contractevent]
pub struct PotSeeded {
    #[topic]
    pub funder: Address,
    pub pot_total: i128,
}

#[contractevent]
pub struct SeriesStarted {
    #[topic]
    pub player: Address,
    pub with_pot: bool,
    pub session_key: Address,
}

#[contractevent]
pub struct SeriesForfeited {
    #[topic]
    pub player: Address,
}

#[contractevent]
pub struct KickTaken {
    #[topic]
    pub player: Address,
    pub record: KickRecord,
}

#[contractevent]
pub struct SeriesSettled {
    #[topic]
    pub player: Address,
    pub goals: u32,
    pub payout: i128,
}

#[contract]
pub struct PenalesCrContract;

#[contractimpl]
impl PenalesCrContract {
    /// Initializes the contract instance atomically at deploy time with the XLM SAC token
    /// and the Prize-Pot mode entry fee (in stroops).
    pub fn __constructor(env: Env, token: Address, entry_fee: i128) {
        let valid_fee = if entry_fee > 0 { entry_fee } else { 10_000_000 };
        write_config(&env, &token, valid_fee);

        let stats = GlobalStats {
            total_series: 0,
            total_kicks: 0,
            total_goals: 0,
            prize_pot: 0,
            entry_fee: valid_fee,
            token,
        };
        write_stats(&env, &stats);
        write_board(&env, &Vec::new(&env));
        bump_instance(&env);
    }

    /// Adds XLM to the community prize pot so winners earn bonus rewards.
    pub fn seed_pot(env: Env, funder: Address, amount: i128) -> Result<i128, Error> {
        funder.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        bump_instance(&env);
        let token = read_token(&env);
        let mut stats = read_stats(&env);

        token::Client::new(&env, &token).transfer(
            &funder,
            &env.current_contract_address(),
            &amount,
        );

        stats.prize_pot = stats.prize_pot.saturating_add(amount);
        write_stats(&env, &stats);

        PotSeeded {
            funder,
            pot_total: stats.prize_pot,
        }
        .publish(&env);

        Ok(stats.prize_pot)
    }

    /// Starts a new 5-kick penalty shootout stored in `temporary()` storage.
    /// The player signs once to open the match, pay the optional XLM pot entry, and delegate
    /// kick + settlement execution to an ephemeral `session_key` whose authority automatically
    /// expires with `Temporary::Series(player)`.
    pub fn start_series(
        env: Env,
        player: Address,
        with_pot: bool,
        session_key: Address,
    ) -> Result<ActiveSeries, Error> {
        player.require_auth();
        bump_instance(&env);

        let now_seq = env.ledger().sequence();
        if let Some(existing) = read_active_series(&env, &player) {
            let still_fresh =
                now_seq.saturating_sub(existing.started_ledger) < SERIES_SESSION_LEDGERS;
            if existing.kicks_taken >= KICKS_PER_SERIES || still_fresh {
                return Err(Error::ActiveSeriesExists);
            }
        }

        let mut entry_paid: i128 = 0;
        if with_pot {
            let token = read_token(&env);
            let fee = read_entry_fee(&env);
            let mut stats = read_stats(&env);

            token::Client::new(&env, &token).transfer(
                &player,
                &env.current_contract_address(),
                &fee,
            );

            stats.prize_pot = stats.prize_pot.saturating_add(fee);
            write_stats(&env, &stats);
            entry_paid = fee;
        }

        let series = ActiveSeries {
            player: player.clone(),
            session_key: session_key.clone(),
            with_pot,
            entry_paid,
            kicks_taken: 0,
            goals: 0,
            current_streak: 0,
            score: 0,
            started_ledger: now_seq,
            kicks: Vec::new(&env),
        };

        write_active_series(&env, &series);
        SeriesStarted {
            player,
            with_pot,
            session_key,
        }
        .publish(&env);

        Ok(series)
    }

    /// Voluntarily discards an open shootout from `temporary()` storage so the player
    /// can start fresh immediately. Any entry already paid stays in the community pot.
    pub fn forfeit_series(env: Env, player: Address) -> Result<(), Error> {
        player.require_auth();
        bump_instance(&env);

        if read_active_series(&env, &player).is_none() {
            return Err(Error::NoActiveSeries);
        }

        remove_active_series(&env, &player);
        SeriesForfeited { player }.publish(&env);
        Ok(())
    }

    /// Takes one penalty kick (`aim`: 0=Left, 1=Center, 2=Right; `power`: 0=Placed, 1=Power).
    /// Authorized by the match's ephemeral `session_key` inside `Temporary::Series(player)`,
    /// enabling popup-free kicks while preserving deterministic Read-Write footprints and
    /// extending the `temporary()` TTL on every kick.
    pub fn kick(env: Env, player: Address, aim: u32, power: u32) -> Result<KickRecord, Error> {
        let mut series = read_active_series(&env, &player).ok_or(Error::NoActiveSeries)?;
        series.session_key.require_auth();
        bump_instance(&env);

        let aim_zone = Aim::from_u32(aim)?;
        let shot_power = ShotPower::from_u32(power)?;

        if series.kicks_taken >= KICKS_PER_SERIES {
            return Err(Error::SeriesAlreadyComplete);
        }

        let keeper_raw = env.prng().gen_range::<u64>(0..=2) as u32;
        let keeper_dive = Aim::from_u32(keeper_raw).unwrap_or(Aim::Center);
        let roll_pct = env.prng().gen_range::<u64>(1..=100) as u32;

        let (outcome, points, next_streak) = evaluate_shot(
            aim_zone,
            shot_power,
            keeper_dive,
            roll_pct,
            series.current_streak,
        );

        series.kicks_taken = series.kicks_taken.saturating_add(1);
        if outcome == ShotOutcome::Goal {
            series.goals = series.goals.saturating_add(1);
        }
        series.current_streak = next_streak;
        series.score = series.score.saturating_add(points);
        series.started_ledger = env.ledger().sequence();

        let record = KickRecord {
            kick_number: series.kicks_taken,
            aim,
            power,
            keeper_dive: keeper_raw,
            outcome: outcome as u32,
            points_awarded: points,
        };
        series.kicks.push_back(record.clone());

        write_active_series(&env, &series);

        let mut stats = read_stats(&env);
        stats.total_kicks = stats.total_kicks.saturating_add(1);
        if outcome == ShotOutcome::Goal {
            stats.total_goals = stats.total_goals.saturating_add(1);
        }
        write_stats(&env, &stats);

        KickTaken {
            player,
            record: record.clone(),
        }
        .publish(&env);

        Ok(record)
    }

    /// Finalizes a completed 5-kick shootout:
    /// - Authorized by `series.session_key` (always pays winnings and career stats strictly to `player`).
    /// - Removes `ActiveSeries` (and its ephemeral `session_key`) from `temporary()` storage.
    /// - Writes `LastRecap` in `temporary()` storage (~24h TTL).
    /// - Updates `PlayerCareer` in `persistent()` storage (extending TTL to ~120 days).
    /// - Updates Top-5 `Leaderboard` in `instance()` storage (extending shared TTL to ~30 days).
    /// - Transfers XLM prize from the pot strictly to `player` when `with_pot == true` and `goals >= 3`.
    pub fn settle_series(env: Env, player: Address) -> Result<SettleSummary, Error> {
        let series = read_active_series(&env, &player).ok_or(Error::NoActiveSeries)?;
        series.session_key.require_auth();
        bump_instance(&env);

        if series.kicks_taken < KICKS_PER_SERIES {
            return Err(Error::SeriesIncomplete);
        }

        let mut stats = read_stats(&env);
        let payout = compute_payout(
            series.goals,
            series.with_pot,
            series.entry_paid,
            stats.prize_pot,
        );
        let won = series.goals >= 3;
        let perfect = series.goals == KICKS_PER_SERIES;
        let now_seq = env.ledger().sequence();

        stats.total_series = stats.total_series.saturating_add(1);
        stats.prize_pot = stats.prize_pot.saturating_sub(payout);
        write_stats(&env, &stats);

        remove_active_series(&env, &player);

        let recap = LastRecap {
            player: player.clone(),
            with_pot: series.with_pot,
            goals: series.goals,
            score: series.score,
            won,
            payout,
            settled_ledger: now_seq,
            kicks: series.kicks,
        };
        write_last_recap(&env, &recap);

        let mut career = read_career(&env, &player);
        career.series_played = career.series_played.saturating_add(1);
        if won {
            career.series_won = career.series_won.saturating_add(1);
        }
        career.total_goals = career.total_goals.saturating_add(series.goals);
        if series.score > career.best_score {
            career.best_score = series.score;
        }
        if perfect {
            career.perfect_fives = career.perfect_fives.saturating_add(1);
        }
        career.total_xlm_won = career.total_xlm_won.saturating_add(payout);
        career.last_played_ledger = now_seq;
        write_career(&env, &career);

        sync_leaderboard(&env, &career);

        if payout > 0 {
            let token = read_token(&env);
            token::Client::new(&env, &token).transfer(
                &env.current_contract_address(),
                &player,
                &payout,
            );
        }

        let summary = SettleSummary {
            goals: series.goals,
            score: series.score,
            won,
            perfect,
            payout,
            career,
        };

        SeriesSettled {
            player,
            goals: series.goals,
            payout,
        }
        .publish(&env);

        Ok(summary)
    }

    pub fn get_global_state(env: Env) -> GlobalStats {
        read_stats(&env)
    }

    pub fn get_leaderboard(env: Env) -> Vec<LeaderboardEntry> {
        read_board(&env)
    }

    pub fn get_active_series(env: Env, player: Address) -> Option<ActiveSeries> {
        read_active_series(&env, &player)
    }

    pub fn get_last_recap(env: Env, player: Address) -> Option<LastRecap> {
        read_last_recap(&env, &player)
    }

    pub fn get_career(env: Env, player: Address) -> PlayerCareer {
        read_career(&env, &player)
    }
}

#[cfg(test)]
mod test;
