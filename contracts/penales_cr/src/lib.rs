#![no_std]

pub mod engine;
pub mod leaderboard;
pub mod storage;
pub mod ttl;
pub mod types;

use soroban_sdk::{contract, contractevent, contractimpl, token, Address, Env, String, Vec};

use crate::engine::{compute_payout, evaluate_shot, pick_tactical_keeper_dive};
use crate::leaderboard::{sync_leaderboard, sync_leaderboard_profile};
use crate::storage::{
    add_open_duel_id, bump_instance, next_duel_id, read_active_series, read_board, read_career,
    read_duel, read_entry_fee, read_last_recap, read_open_duel_ids, read_stats, read_token,
    remove_active_series, remove_open_duel_id, write_active_series, write_board, write_career,
    write_config, write_duel, write_last_recap, write_stats,
};
use crate::ttl::{
    KICKS_PER_SERIES, MAX_NICKNAME_LEN, SERIES_SESSION_LEDGERS, SESSION_KEY_TTL_LEDGERS,
};
use crate::types::{
    ActiveSeries, Aim, Difficulty, DuelMatch, DuelStatus, Error, GlobalStats, KickRecord,
    KickResult, LastRecap, LeaderboardEntry, PlayerCareer, SettleSummary, ShotOutcome, ShotPower,
    BADGE_DUEL_CHAMP, BADGE_FIRST_WIN, BADGE_KEYLOR_SLAYER, BADGE_PANENKA_ICE, BADGE_PERFECT_FIVE,
    BADGE_POT_WINNER,
};

#[contractevent]
pub struct PotSeeded {
    #[topic]
    pub funder: Address,
    pub amount: i128,
    pub pot_total: i128,
}

#[contractevent]
pub struct NicknameUpdated {
    #[topic]
    pub player: Address,
    pub nickname: String,
}

#[contractevent]
pub struct SeriesStarted {
    #[topic]
    pub player: Address,
    pub with_pot: bool,
    pub difficulty: u32,
    pub session_key: Address,
    pub session_expires_ledger: u32,
    pub duel_id: u64,
}

#[contractevent]
pub struct SeriesForfeited {
    #[topic]
    pub player: Address,
    pub duel_id: u64,
}

#[contractevent]
pub struct KickTaken {
    #[topic]
    pub player: Address,
    pub record: KickRecord,
    pub difficulty: u32,
    pub auto_settled: bool,
}

#[contractevent]
pub struct SeriesSettled {
    #[topic]
    pub player: Address,
    pub goals: u32,
    pub score: u32,
    pub difficulty: u32,
    pub payout: i128,
}

#[contractevent]
pub struct DuelCreated {
    #[topic]
    pub duel_id: u64,
    pub creator: Address,
    pub stake: i128,
    pub difficulty: u32,
}

#[contractevent]
pub struct DuelReady {
    #[topic]
    pub duel_id: u64,
    pub creator: Address,
    pub creator_goals: u32,
    pub creator_score: u32,
    pub stake: i128,
}

#[contractevent]
pub struct DuelAccepted {
    #[topic]
    pub duel_id: u64,
    pub challenger: Address,
    pub stake: i128,
}

#[contractevent]
pub struct DuelResolved {
    #[topic]
    pub duel_id: u64,
    pub creator: Address,
    pub challenger: Address,
    pub winner: Option<Address>,
    pub is_tie: bool,
    pub total_payout: i128,
}

#[contractevent]
pub struct DuelCancelled {
    #[topic]
    pub duel_id: u64,
    pub creator: Address,
    pub refunded: i128,
}

fn ensure_no_blocking_series(env: &Env, player: &Address, now_seq: u32) -> Result<(), Error> {
    if let Some(existing) = read_active_series(env, player) {
        let still_fresh =
            now_seq.saturating_sub(existing.started_ledger) < SERIES_SESSION_LEDGERS;
        if existing.duel_id > 0 || existing.kicks_taken >= KICKS_PER_SERIES || still_fresh {
            return Err(Error::ActiveSeriesExists);
        }
    }
    Ok(())
}

/// Computes newly unlocked achievement badge bits from a completed 5-kick shootout.
fn compute_unlocked_badges(
    series: &ActiveSeries,
    won: bool,
    perfect: bool,
    pot_payout: i128,
    won_duel: bool,
) -> u32 {
    let mut bits: u32 = 0;
    if won {
        bits |= BADGE_FIRST_WIN;
    }
    if perfect {
        bits |= BADGE_PERFECT_FIVE;
    }
    if won && series.difficulty == Difficulty::Keylor as u32 {
        bits |= BADGE_KEYLOR_SLAYER;
    }
    if pot_payout > 0 {
        bits |= BADGE_POT_WINNER;
    }
    if won_duel {
        bits |= BADGE_DUEL_CHAMP;
    }
    for k in series.kicks.iter() {
        if k.aim == Aim::Center as u32
            && k.power == ShotPower::Placed as u32
            && k.outcome == ShotOutcome::Goal as u32
        {
            bits |= BADGE_PANENKA_ICE;
            break;
        }
    }
    bits
}

/// Internal settlement routine shared by inline auto-settle (0-XLM matches) and deterministic `settle_series`.
fn finalize_series_internal(
    env: &Env,
    series: ActiveSeries,
) -> (SettleSummary, Option<DuelMatch>) {
    let player = series.player.clone();
    let mut stats = read_stats(env);
    let pot_payout = compute_payout(
        series.goals,
        series.with_pot,
        series.entry_paid,
        stats.prize_pot,
    );
    let mut won = series.goals >= 3;
    let perfect = series.goals == KICKS_PER_SERIES;
    let now_seq = env.ledger().sequence();

    stats.total_series = stats.total_series.saturating_add(1);
    stats.prize_pot = stats.prize_pot.saturating_sub(pot_payout);

    remove_active_series(env, &player);

    // Handle 1v1 PvP Duel progression / instant resolution if this series belongs to a duel
    let mut updated_duel: Option<DuelMatch> = None;
    let mut duel_bonus_for_player: i128 = 0;
    let mut player_won_duel = false;

    if series.duel_id > 0 {
        if let Some(mut duel) = read_duel(env, series.duel_id) {
            if duel.status == DuelStatus::CreatorPlaying as u32 && duel.creator == player {
                duel.creator_goals = series.goals;
                duel.creator_score = series.score;
                duel.creator_kicks = series.kicks.clone();
                duel.status = DuelStatus::WaitingChallenger as u32;
                write_duel(env, &duel);
                add_open_duel_id(env, duel.duel_id);

                DuelReady {
                    duel_id: duel.duel_id,
                    creator: duel.creator.clone(),
                    creator_goals: duel.creator_goals,
                    creator_score: duel.creator_score,
                    stake: duel.stake,
                }
                .publish(env);

                updated_duel = Some(duel);
            } else if duel.status == DuelStatus::ChallengerPlaying as u32
                && duel.challenger.as_ref() == Some(&player)
            {
                duel.challenger_goals = series.goals;
                duel.challenger_score = series.score;
                duel.challenger_kicks = series.kicks.clone();
                duel.status = DuelStatus::Completed as u32;
                duel.resolved_ledger = now_seq;
                remove_open_duel_id(env, duel.duel_id);

                let total_pot = duel.stake.saturating_mul(2);
                let token_addr = read_token(env);
                let token_client = token::Client::new(env, &token_addr);
                let contract_addr = env.current_contract_address();

                let creator_wins = duel.creator_goals > duel.challenger_goals
                    || (duel.creator_goals == duel.challenger_goals
                        && duel.creator_score > duel.challenger_score);
                let challenger_wins = duel.challenger_goals > duel.creator_goals
                    || (duel.challenger_goals == duel.creator_goals
                        && duel.challenger_score > duel.creator_score);

                if creator_wins {
                    duel.winner = Some(duel.creator.clone());
                    duel.is_tie = false;
                    won = false;
                    if total_pot > 0 {
                        stats.duel_escrow = stats.duel_escrow.saturating_sub(total_pot);
                        token_client.transfer(&contract_addr, &duel.creator, &total_pot);
                        let mut creator_career = read_career(env, &duel.creator);
                        creator_career.total_xlm_won =
                            creator_career.total_xlm_won.saturating_add(total_pot);
                        creator_career.badges |= BADGE_DUEL_CHAMP;
                        write_career(env, &creator_career);
                        sync_leaderboard_profile(env, &creator_career);
                    }
                } else if challenger_wins {
                    duel.winner = Some(player.clone());
                    duel.is_tie = false;
                    won = true;
                    player_won_duel = true;
                    if total_pot > 0 {
                        stats.duel_escrow = stats.duel_escrow.saturating_sub(total_pot);
                        token_client.transfer(&contract_addr, &player, &total_pot);
                        duel_bonus_for_player = total_pot;
                    }
                } else {
                    // Exact tie on both goals AND score -> refund stake to both players
                    duel.winner = None;
                    duel.is_tie = true;
                    won = true;
                    if duel.stake > 0 {
                        stats.duel_escrow = stats.duel_escrow.saturating_sub(total_pot);
                        token_client.transfer(&contract_addr, &duel.creator, &duel.stake);
                        token_client.transfer(&contract_addr, &player, &duel.stake);
                        duel_bonus_for_player = duel.stake;
                    }
                }

                write_duel(env, &duel);

                DuelResolved {
                    duel_id: duel.duel_id,
                    creator: duel.creator.clone(),
                    challenger: player.clone(),
                    winner: duel.winner.clone(),
                    is_tie: duel.is_tie,
                    total_payout: total_pot,
                }
                .publish(env);

                updated_duel = Some(duel);
            }
        }
    }

    write_stats(env, &stats);

    // Solo Prize-Pot payout transfer
    if pot_payout > 0 {
        let token = read_token(env);
        token::Client::new(env, &token).transfer(
            &env.current_contract_address(),
            &player,
            &pot_payout,
        );
    }

    let total_payout = pot_payout.saturating_add(duel_bonus_for_player);
    let earned_badges =
        compute_unlocked_badges(&series, won, perfect, pot_payout, player_won_duel);

    let recap = LastRecap {
        player: player.clone(),
        with_pot: series.with_pot,
        difficulty: series.difficulty,
        duel_id: series.duel_id,
        goals: series.goals,
        score: series.score,
        won,
        payout: total_payout,
        settled_ledger: now_seq,
        kicks: series.kicks,
    };
    write_last_recap(env, &recap);

    let mut career = read_career(env, &player);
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
    career.total_xlm_won = career.total_xlm_won.saturating_add(total_payout);
    career.badges |= earned_badges;
    career.last_played_ledger = now_seq;
    write_career(env, &career);

    sync_leaderboard(env, &career);

    let summary = SettleSummary {
        goals: series.goals,
        score: series.score,
        difficulty: series.difficulty,
        won,
        perfect,
        payout: total_payout,
        career,
    };

    SeriesSettled {
        player,
        goals: series.goals,
        score: series.score,
        difficulty: series.difficulty,
        payout: total_payout,
    }
    .publish(env);

    (summary, updated_duel)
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
            duel_escrow: 0,
            total_duels: 0,
            entry_fee: valid_fee,
            token,
        };
        write_stats(&env, &stats);
        write_board(&env, &Vec::new(&env));
        bump_instance(&env);
    }

    /// Sets or updates a player's short Costa Rican alias (2..=16 bytes) stored in `Persistent::Career`.
    pub fn set_nickname(
        env: Env,
        player: Address,
        nickname: String,
    ) -> Result<PlayerCareer, Error> {
        player.require_auth();
        bump_instance(&env);

        let len = nickname.len();
        if len < 2 || len > MAX_NICKNAME_LEN {
            return Err(Error::InvalidNickname);
        }

        let mut career = read_career(&env, &player);
        career.nickname = nickname.clone();
        write_career(&env, &career);
        sync_leaderboard_profile(&env, &career);

        NicknameUpdated { player, nickname }.publish(&env);
        Ok(career)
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
            amount,
            pot_total: stats.prize_pot,
        }
        .publish(&env);

        Ok(stats.prize_pot)
    }

    /// Starts a new solo 5-kick penalty shootout stored in `temporary()` storage.
    pub fn start_series(
        env: Env,
        player: Address,
        with_pot: bool,
        difficulty: u32,
        session_key: Address,
    ) -> Result<ActiveSeries, Error> {
        player.require_auth();
        bump_instance(&env);
        let _diff = Difficulty::from_u32(difficulty)?;

        let now_seq = env.ledger().sequence();
        ensure_no_blocking_series(&env, &player, now_seq)?;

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

        let expires = now_seq.saturating_add(SESSION_KEY_TTL_LEDGERS);
        let series = ActiveSeries {
            player: player.clone(),
            session_key: session_key.clone(),
            session_expires_ledger: expires,
            with_pot,
            difficulty,
            duel_id: 0,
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
            difficulty,
            session_key,
            session_expires_ledger: expires,
            duel_id: 0,
        }
        .publish(&env);

        Ok(series)
    }

    /// Creates an asynchronous 1v1 PvP duel stored in `temporary()` storage (~48h TTL).
    pub fn create_duel(
        env: Env,
        creator: Address,
        stake: i128,
        difficulty: u32,
        session_key: Address,
    ) -> Result<DuelMatch, Error> {
        creator.require_auth();
        bump_instance(&env);
        if stake < 0 {
            return Err(Error::InvalidAmount);
        }
        let _diff = Difficulty::from_u32(difficulty)?;

        let now_seq = env.ledger().sequence();
        ensure_no_blocking_series(&env, &creator, now_seq)?;

        let duel_id = next_duel_id(&env);
        let mut stats = read_stats(&env);

        if stake > 0 {
            let token = read_token(&env);
            token::Client::new(&env, &token).transfer(
                &creator,
                &env.current_contract_address(),
                &stake,
            );
            stats.duel_escrow = stats.duel_escrow.saturating_add(stake);
        }
        stats.total_duels = stats.total_duels.saturating_add(1);
        write_stats(&env, &stats);

        let duel = DuelMatch {
            duel_id,
            creator: creator.clone(),
            challenger: None,
            stake,
            difficulty,
            status: DuelStatus::CreatorPlaying as u32,
            creator_goals: 0,
            creator_score: 0,
            creator_kicks: Vec::new(&env),
            challenger_goals: 0,
            challenger_score: 0,
            challenger_kicks: Vec::new(&env),
            winner: None,
            is_tie: false,
            created_ledger: now_seq,
            resolved_ledger: 0,
        };
        write_duel(&env, &duel);

        let expires = now_seq.saturating_add(SESSION_KEY_TTL_LEDGERS);
        let series = ActiveSeries {
            player: creator.clone(),
            session_key: session_key.clone(),
            session_expires_ledger: expires,
            with_pot: false,
            difficulty,
            duel_id,
            entry_paid: stake,
            kicks_taken: 0,
            goals: 0,
            current_streak: 0,
            score: 0,
            started_ledger: now_seq,
            kicks: Vec::new(&env),
        };
        write_active_series(&env, &series);

        DuelCreated {
            duel_id,
            creator: creator.clone(),
            stake,
            difficulty,
        }
        .publish(&env);

        SeriesStarted {
            player: creator,
            with_pot: false,
            difficulty,
            session_key,
            session_expires_ledger: expires,
            duel_id,
        }
        .publish(&env);

        Ok(duel)
    }

    /// Accepts an open 1v1 PvP duel (`status == WaitingChallenger`).
    pub fn accept_duel(
        env: Env,
        challenger: Address,
        duel_id: u64,
        session_key: Address,
    ) -> Result<DuelMatch, Error> {
        challenger.require_auth();
        bump_instance(&env);

        let mut duel = read_duel(&env, duel_id).ok_or(Error::DuelNotFound)?;
        if duel.status != DuelStatus::WaitingChallenger as u32 {
            return Err(Error::DuelNotOpen);
        }
        if duel.creator == challenger {
            return Err(Error::CannotSelfDuel);
        }

        let now_seq = env.ledger().sequence();
        ensure_no_blocking_series(&env, &challenger, now_seq)?;

        if duel.stake > 0 {
            let token = read_token(&env);
            let mut stats = read_stats(&env);
            token::Client::new(&env, &token).transfer(
                &challenger,
                &env.current_contract_address(),
                &duel.stake,
            );
            stats.duel_escrow = stats.duel_escrow.saturating_add(duel.stake);
            write_stats(&env, &stats);
        }

        duel.challenger = Some(challenger.clone());
        duel.status = DuelStatus::ChallengerPlaying as u32;
        write_duel(&env, &duel);
        remove_open_duel_id(&env, duel_id);

        let expires = now_seq.saturating_add(SESSION_KEY_TTL_LEDGERS);
        let series = ActiveSeries {
            player: challenger.clone(),
            session_key: session_key.clone(),
            session_expires_ledger: expires,
            with_pot: false,
            difficulty: duel.difficulty,
            duel_id,
            entry_paid: duel.stake,
            kicks_taken: 0,
            goals: 0,
            current_streak: 0,
            score: 0,
            started_ledger: now_seq,
            kicks: Vec::new(&env),
        };
        write_active_series(&env, &series);

        DuelAccepted {
            duel_id,
            challenger: challenger.clone(),
            stake: duel.stake,
        }
        .publish(&env);

        SeriesStarted {
            player: challenger,
            with_pot: false,
            difficulty: duel.difficulty,
            session_key,
            session_expires_ledger: expires,
            duel_id,
        }
        .publish(&env);

        Ok(duel)
    }

    /// Cancels an unaccepted duel (`status == WaitingChallenger`) and refunds the creator's stake.
    pub fn cancel_duel(env: Env, creator: Address, duel_id: u64) -> Result<DuelMatch, Error> {
        creator.require_auth();
        bump_instance(&env);

        let mut duel = read_duel(&env, duel_id).ok_or(Error::DuelNotFound)?;
        if duel.creator != creator {
            return Err(Error::Unauthorized);
        }
        if duel.status != DuelStatus::WaitingChallenger as u32 {
            return Err(Error::DuelNotCancellable);
        }

        let refunded = duel.stake;
        if refunded > 0 {
            let mut stats = read_stats(&env);
            stats.duel_escrow = stats.duel_escrow.saturating_sub(refunded);
            write_stats(&env, &stats);

            let token = read_token(&env);
            token::Client::new(&env, &token).transfer(
                &env.current_contract_address(),
                &creator,
                &refunded,
            );
        }

        duel.status = DuelStatus::Cancelled as u32;
        duel.resolved_ledger = env.ledger().sequence();
        write_duel(&env, &duel);
        remove_open_duel_id(&env, duel_id);

        DuelCancelled {
            duel_id,
            creator,
            refunded,
        }
        .publish(&env);

        Ok(duel)
    }

    /// Voluntarily discards an open shootout from `temporary()` storage.
    pub fn forfeit_series(env: Env, player: Address) -> Result<(), Error> {
        player.require_auth();
        bump_instance(&env);

        let series = read_active_series(&env, &player).ok_or(Error::NoActiveSeries)?;
        remove_active_series(&env, &player);

        if series.duel_id > 0 {
            if let Some(mut duel) = read_duel(&env, series.duel_id) {
                let token_addr = read_token(&env);
                let token_client = token::Client::new(&env, &token_addr);
                let contract_addr = env.current_contract_address();

                if duel.status == DuelStatus::CreatorPlaying as u32 && duel.creator == player {
                    if duel.stake > 0 {
                        let mut stats = read_stats(&env);
                        stats.duel_escrow = stats.duel_escrow.saturating_sub(duel.stake);
                        write_stats(&env, &stats);
                        token_client.transfer(&contract_addr, &player, &duel.stake);
                    }
                    duel.status = DuelStatus::Cancelled as u32;
                    duel.resolved_ledger = env.ledger().sequence();
                    write_duel(&env, &duel);
                    remove_open_duel_id(&env, duel.duel_id);

                    DuelCancelled {
                        duel_id: duel.duel_id,
                        creator: player.clone(),
                        refunded: duel.stake,
                    }
                    .publish(&env);
                } else if duel.status == DuelStatus::ChallengerPlaying as u32
                    && duel.challenger.as_ref() == Some(&player)
                {
                    let total_pot = duel.stake.saturating_mul(2);
                    if total_pot > 0 {
                        let mut stats = read_stats(&env);
                        stats.duel_escrow = stats.duel_escrow.saturating_sub(total_pot);
                        write_stats(&env, &stats);
                        token_client.transfer(&contract_addr, &duel.creator, &total_pot);
                    }
                    duel.winner = Some(duel.creator.clone());
                    duel.is_tie = false;
                    duel.status = DuelStatus::Completed as u32;
                    duel.resolved_ledger = env.ledger().sequence();
                    write_duel(&env, &duel);
                    remove_open_duel_id(&env, duel.duel_id);

                    DuelResolved {
                        duel_id: duel.duel_id,
                        creator: duel.creator.clone(),
                        challenger: player.clone(),
                        winner: duel.winner.clone(),
                        is_tie: false,
                        total_payout: total_pot,
                    }
                    .publish(&env);
                }
            }
        }

        SeriesForfeited {
            player,
            duel_id: series.duel_id,
        }
        .publish(&env);
        Ok(())
    }

    /// Takes one 5-zone penalty kick (`aim`: 0..=4; `power`: 0=Placed, 1=Power).
    pub fn kick(env: Env, player: Address, aim: u32, power: u32) -> Result<KickResult, Error> {
        let mut series = read_active_series(&env, &player).ok_or(Error::NoActiveSeries)?;
        series.session_key.require_auth();
        bump_instance(&env);

        let now_seq = env.ledger().sequence();
        if now_seq > series.session_expires_ledger {
            return Err(Error::SessionExpired);
        }

        let aim_zone = Aim::from_u32(aim)?;
        let shot_power = ShotPower::from_u32(power)?;
        let difficulty = Difficulty::from_u32(series.difficulty)?;

        if series.kicks_taken >= KICKS_PER_SERIES {
            return Err(Error::SeriesAlreadyComplete);
        }

        let read_roll_pct = env.prng().gen_range::<u64>(1..=100) as u32;
        let fallback_zone = env.prng().gen_range::<u64>(0..=4) as u32;
        let keeper_dive = pick_tactical_keeper_dive(
            &series.kicks,
            difficulty,
            read_roll_pct,
            fallback_zone,
        );
        let roll_pct = env.prng().gen_range::<u64>(1..=100) as u32;

        let (outcome, points, next_streak) = evaluate_shot(
            aim_zone,
            shot_power,
            keeper_dive,
            difficulty,
            roll_pct,
            series.current_streak,
        );

        series.kicks_taken = series.kicks_taken.saturating_add(1);
        if outcome == ShotOutcome::Goal {
            series.goals = series.goals.saturating_add(1);
        }
        series.current_streak = next_streak;
        series.score = series.score.saturating_add(points);
        series.started_ledger = now_seq;
        series.session_expires_ledger = now_seq.saturating_add(SESSION_KEY_TTL_LEDGERS);

        let record = KickRecord {
            kick_number: series.kicks_taken,
            aim,
            power,
            keeper_dive: keeper_dive as u32,
            outcome: outcome as u32,
            points_awarded: points,
        };
        series.kicks.push_back(record.clone());

        let mut stats = read_stats(&env);
        stats.total_kicks = stats.total_kicks.saturating_add(1);
        if outcome == ShotOutcome::Goal {
            stats.total_goals = stats.total_goals.saturating_add(1);
        }
        write_stats(&env, &stats);

        let is_fifth_kick = series.kicks_taken >= KICKS_PER_SERIES;
        let has_conditional_xlm =
            series.with_pot || (series.duel_id > 0 && series.entry_paid > 0);
        let auto_settled = is_fifth_kick && !has_conditional_xlm;

        KickTaken {
            player: player.clone(),
            record: record.clone(),
            difficulty: series.difficulty,
            auto_settled,
        }
        .publish(&env);

        if auto_settled {
            let duel_id = series.duel_id;
            let (summary, duel) = finalize_series_internal(&env, series);
            let duel_status = duel.as_ref().map(|d| d.status).unwrap_or(0);
            Ok(KickResult {
                record,
                auto_settled: true,
                final_goals: summary.goals,
                final_score: summary.score,
                final_won: summary.won,
                final_perfect: summary.perfect,
                final_payout: summary.payout,
                duel_id,
                duel_status,
            })
        } else {
            let duel_id = series.duel_id;
            write_active_series(&env, &series);
            Ok(KickResult {
                record,
                auto_settled: false,
                final_goals: 0,
                final_score: 0,
                final_won: false,
                final_perfect: false,
                final_payout: 0,
                duel_id,
                duel_status: 0,
            })
        }
    }

    /// Deterministic settlement for completed 5-kick XLM Prize-Pot & staked 1v1 Duel matches.
    pub fn settle_series(env: Env, player: Address) -> Result<SettleSummary, Error> {
        let series = read_active_series(&env, &player).ok_or(Error::NoActiveSeries)?;
        series.session_key.require_auth();
        bump_instance(&env);

        if env.ledger().sequence() > series.session_expires_ledger {
            return Err(Error::SessionExpired);
        }
        if series.kicks_taken < KICKS_PER_SERIES {
            return Err(Error::SeriesIncomplete);
        }

        let (summary, _duel) = finalize_series_internal(&env, series);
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

    pub fn get_duel(env: Env, duel_id: u64) -> Option<DuelMatch> {
        read_duel(&env, duel_id)
    }

    /// Returns up to 5 currently open (`WaitingChallenger`) 1v1 PvP duels for the live lobby.
    pub fn get_open_duels(env: Env) -> Vec<DuelMatch> {
        let ids = read_open_duel_ids(&env);
        let mut live = Vec::new(&env);
        for id in ids.iter() {
            if let Some(duel) = read_duel(&env, id) {
                if duel.status == DuelStatus::WaitingChallenger as u32 {
                    live.push_back(duel);
                }
            }
        }
        live
    }
}

#[cfg(test)]
mod test;
