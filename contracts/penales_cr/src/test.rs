use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _, Temporary as _},
        Address as _, Events as _, Ledger as _,
    },
    token, Address, Env, Vec,
};

use crate::{
    engine::{compute_payout, evaluate_shot, pick_tactical_keeper_dive},
    ttl::{
        DataKey, CAREER_TTL_EXTEND, DUEL_TTL_EXTEND, INSTANCE_TTL_EXTEND, KICKS_PER_SERIES,
        MAX_LEADERBOARD_SIZE, RECAP_TTL_EXTEND, SERIES_SESSION_LEDGERS, SERIES_TTL_EXTEND,
        SESSION_KEY_TTL_LEDGERS,
    },
    types::{Aim, Difficulty, DuelStatus, Error, KickRecord, ShotOutcome, ShotPower},
    PenalesCrContract, PenalesCrContractClient,
};

fn setup_game<'a>(
    env: &'a Env,
) -> (
    PenalesCrContractClient<'a>,
    Address,
    token::Client<'a>,
    token::StellarAssetClient<'a>,
) {
    env.mock_all_auths();
    let token_admin = Address::generate(env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_addr = sac.address();
    let token_client = token::Client::new(env, &token_addr);
    let token_sac = token::StellarAssetClient::new(env, &token_addr);

    let entry_fee: i128 = 10_000_000; // 1 XLM
    let contract_id = env.register(PenalesCrContract, (&token_addr, &entry_fee));
    let client = PenalesCrContractClient::new(env, &contract_id);

    (client, contract_id, token_client, token_sac)
}

fn assert_accounting_invariant(
    client: &PenalesCrContractClient,
    token_client: &token::Client,
    contract_id: &Address,
) {
    let stats = client.get_global_state();
    let on_chain_balance = token_client.balance(contract_id);
    assert_eq!(
        on_chain_balance,
        stats.prize_pot + stats.duel_escrow,
        "Contract XLM balance must ALWAYS equal prize_pot + duel_escrow"
    );
}

// =========================================================================
// 1. ENGINE PHYSICS, DIFFICULTY BOUNDARIES & PAYOUT MATH
// =========================================================================

#[test]
fn test_shot_physics_difficulty_tactical_reads_and_payout_math() {
    let env = Env::default();

    // Mejenga: Panenka into open center = 120 pts
    let (outcome, pts, streak) = evaluate_shot(
        Aim::Center,
        ShotPower::Placed,
        Aim::Left,
        Difficulty::Mejenga,
        50,
        0,
    );
    assert_eq!(outcome, ShotOutcome::Goal);
    assert_eq!(pts, 120);
    assert_eq!(streak, 1);

    // Keylor mode: same Panenka awards 1.5x = 180 pts!
    let (outcome_k, pts_k, streak_k) = evaluate_shot(
        Aim::Center,
        ShotPower::Placed,
        Aim::Left,
        Difficulty::Keylor,
        50,
        0,
    );
    assert_eq!(outcome_k, ShotOutcome::Goal);
    assert_eq!(pts_k, 180);
    assert_eq!(streak_k, 1);

    // Keylor mode: roll > 90 triggers acrobatic fingertip save even when diving wrong!
    let (finger_out, finger_pts, _) = evaluate_shot(
        Aim::Right,
        ShotPower::Placed,
        Aim::Left,
        Difficulty::Keylor,
        95,
        2,
    );
    assert_eq!(finger_out, ShotOutcome::Saved);
    assert_eq!(finger_pts, 0);

    // Power shot vs guessing keeper: breaks hands <= 40 in Mejenga, only <= 25 in Keylor
    let (pow_m, _, _) = evaluate_shot(
        Aim::Left,
        ShotPower::Power,
        Aim::Left,
        Difficulty::Mejenga,
        35,
        0,
    );
    let (pow_k, _, _) = evaluate_shot(
        Aim::Left,
        ShotPower::Power,
        Aim::Left,
        Difficulty::Keylor,
        35,
        0,
    );
    assert_eq!(pow_m, ShotOutcome::Goal);
    assert_eq!(pow_k, ShotOutcome::Saved);

    // Tactical keeper reads 2 repeated corners (aim = 2 twice)
    let mut history = Vec::new(&env);
    for n in 1..=2 {
        history.push_back(KickRecord {
            kick_number: n,
            aim: 2,
            power: 0,
            keeper_dive: 0,
            outcome: 0,
            points_awarded: 100,
        });
    }
    assert_eq!(
        pick_tactical_keeper_dive(&history, Difficulty::Keylor, 68, 0),
        Aim::Right
    );
    assert_eq!(
        pick_tactical_keeper_dive(&history, Difficulty::Mejenga, 50, 0),
        Aim::Right
    );
    assert_ne!(
        pick_tactical_keeper_dive(&history, Difficulty::Mejenga, 80, 0),
        Aim::Right
    );
}

#[test]
fn test_evaluate_shot_exact_probability_boundaries_and_streaks() {
    // Mejenga Placed: open corner never misses even at roll = 100
    assert_eq!(
        evaluate_shot(Aim::Left, ShotPower::Placed, Aim::Right, Difficulty::Mejenga, 100, 3),
        (ShotOutcome::Goal, 175, 4)
    );
    // Mejenga Placed: same zone always saved and resets streak to 0
    assert_eq!(
        evaluate_shot(Aim::Left, ShotPower::Placed, Aim::Left, Difficulty::Mejenga, 1, 4),
        (ShotOutcome::Saved, 0, 0)
    );

    // Keylor Placed: fingertip boundary at roll 90 (Goal) vs 91 (Saved)
    assert_eq!(
        evaluate_shot(Aim::Left, ShotPower::Placed, Aim::Right, Difficulty::Keylor, 90, 2),
        (ShotOutcome::Goal, 225, 3) // (100 + 50) * 3 / 2 = 225
    );
    assert_eq!(
        evaluate_shot(Aim::Left, ShotPower::Placed, Aim::Right, Difficulty::Keylor, 91, 2),
        (ShotOutcome::Saved, 0, 0)
    );

    // Mejenga Power vs guessing keeper: boundary 40 (Goal) vs 41 (Saved)
    assert_eq!(
        evaluate_shot(Aim::Center, ShotPower::Power, Aim::Center, Difficulty::Mejenga, 40, 1),
        (ShotOutcome::Goal, 185, 2)
    );
    assert_eq!(
        evaluate_shot(Aim::Center, ShotPower::Power, Aim::Center, Difficulty::Mejenga, 41, 1),
        (ShotOutcome::Saved, 0, 0)
    );

    // Keylor Power vs guessing keeper: boundary 25 (Goal) vs 26 (Saved)
    assert_eq!(
        evaluate_shot(Aim::Center, ShotPower::Power, Aim::Center, Difficulty::Keylor, 25, 1),
        (ShotOutcome::Goal, 277, 2) // (160 + 25) * 3 / 2 = 277
    );
    assert_eq!(
        evaluate_shot(Aim::Center, ShotPower::Power, Aim::Center, Difficulty::Keylor, 26, 1),
        (ShotOutcome::Saved, 0, 0)
    );

    // Power open goal crossbar boundary: Mejenga 85 vs 86, Keylor 82 vs 83
    assert_eq!(
        evaluate_shot(Aim::Right, ShotPower::Power, Aim::Left, Difficulty::Mejenga, 85, 0),
        (ShotOutcome::Goal, 160, 1)
    );
    assert_eq!(
        evaluate_shot(Aim::Right, ShotPower::Power, Aim::Left, Difficulty::Mejenga, 86, 0),
        (ShotOutcome::Post, 0, 0)
    );
    assert_eq!(
        evaluate_shot(Aim::Right, ShotPower::Power, Aim::Left, Difficulty::Keylor, 82, 0),
        (ShotOutcome::Goal, 240, 1)
    );
    assert_eq!(
        evaluate_shot(Aim::Right, ShotPower::Power, Aim::Left, Difficulty::Keylor, 83, 0),
        (ShotOutcome::Post, 0, 0)
    );
}

#[test]
fn test_tactical_keeper_single_repeat_double_repeat_and_empty_history() {
    let env = Env::default();

    // Empty history -> uniform fallback zone
    let empty = Vec::new(&env);
    assert_eq!(pick_tactical_keeper_dive(&empty, Difficulty::Mejenga, 1, 0), Aim::Left);
    assert_eq!(pick_tactical_keeper_dive(&empty, Difficulty::Keylor, 1, 2), Aim::Right);

    // 1 kick history: Keylor reads at <= 46%, Mejenga ignores single kick and uses fallback
    let mut one = Vec::new(&env);
    one.push_back(KickRecord {
        kick_number: 1,
        aim: 0,
        power: 0,
        keeper_dive: 2,
        outcome: 0,
        points_awarded: 100,
    });
    assert_eq!(pick_tactical_keeper_dive(&one, Difficulty::Keylor, 46, 2), Aim::Left);
    assert_ne!(pick_tactical_keeper_dive(&one, Difficulty::Keylor, 47, 2), Aim::Left);
    assert_eq!(pick_tactical_keeper_dive(&one, Difficulty::Mejenga, 1, 2), Aim::Right);

    // 2 identical kicks: Mejenga threshold 52, Keylor threshold 70
    let mut two_same = Vec::new(&env);
    for n in 1..=2 {
        two_same.push_back(KickRecord {
            kick_number: n,
            aim: 1,
            power: 0,
            keeper_dive: 0,
            outcome: 0,
            points_awarded: 120,
        });
    }
    assert_eq!(pick_tactical_keeper_dive(&two_same, Difficulty::Mejenga, 52, 0), Aim::Center);
    assert_ne!(pick_tactical_keeper_dive(&two_same, Difficulty::Mejenga, 53, 0), Aim::Center);
    assert_eq!(pick_tactical_keeper_dive(&two_same, Difficulty::Keylor, 70, 0), Aim::Center);
    assert_ne!(pick_tactical_keeper_dive(&two_same, Difficulty::Keylor, 71, 0), Aim::Center);
}

#[test]
fn test_payout_tiers_edge_cases_and_capping() {
    // Non-pot, zero entry, zero pot, or < 3 goals always pay 0
    assert_eq!(compute_payout(5, false, 10_000_000, 500_000_000), 0);
    assert_eq!(compute_payout(5, true, 0, 500_000_000), 0);
    assert_eq!(compute_payout(5, true, 10_000_000, 0), 0);
    assert_eq!(compute_payout(0, true, 10_000_000, 100_000_000), 0);
    assert_eq!(compute_payout(1, true, 10_000_000, 100_000_000), 0);
    assert_eq!(compute_payout(2, true, 10_000_000, 100_000_000), 0);

    // Standard tiers with healthy 10 XLM pot
    assert_eq!(compute_payout(3, true, 10_000_000, 100_000_000), 10_000_000); // 1.0x
    assert_eq!(compute_payout(4, true, 10_000_000, 100_000_000), 15_000_000); // 1.5x
    assert_eq!(compute_payout(5, true, 10_000_000, 100_000_000), 50_000_000); // 50% pot > 2.5x

    // 5/5 when 2.5x (2.5 XLM) > 50% pot (2.0 XLM) -> pays 2.5 XLM
    assert_eq!(compute_payout(5, true, 10_000_000, 40_000_000), 25_000_000);

    // 5/5 when pot is smaller than 2.5x -> safely capped at entire remaining pot
    assert_eq!(compute_payout(5, true, 10_000_000, 12_000_000), 12_000_000);
    // 4 goals when pot is smaller than 1.5x -> safely capped at remaining pot
    assert_eq!(compute_payout(4, true, 10_000_000, 11_000_000), 11_000_000);
}

// =========================================================================
// 2. CONSTRUCTOR, POT SEEDING & GLOBAL ACCOUNTING
// =========================================================================

#[test]
fn test_constructor_fallback_entry_fee_when_non_positive() {
    let env = Env::default();
    env.mock_all_auths();
    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_addr = sac.address();

    let zero_fee: i128 = 0;
    let contract_id = env.register(PenalesCrContract, (&token_addr, &zero_fee));
    let client = PenalesCrContractClient::new(&env, &contract_id);

    let stats = client.get_global_state();
    assert_eq!(stats.entry_fee, 10_000_000); // Defaults cleanly to 1 XLM
    assert_eq!(stats.prize_pot, 0);
    assert_eq!(stats.duel_escrow, 0);
}

#[test]
fn test_seed_pot_multiple_sponsors_and_invalid_amounts() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);
    let s1 = Address::generate(&env);
    let s2 = Address::generate(&env);

    token_sac.mint(&s1, &100_000_000);
    token_sac.mint(&s2, &100_000_000);

    assert_eq!(client.try_seed_pot(&s1, &0), Err(Ok(Error::InvalidAmount)));
    assert_eq!(
        client.try_seed_pot(&s1, &-100),
        Err(Ok(Error::InvalidAmount))
    );

    assert_eq!(client.seed_pot(&s1, &25_000_000), 25_000_000);
    assert_eq!(client.seed_pot(&s2, &75_000_000), 100_000_000);
    assert_eq!(client.get_global_state().prize_pot, 100_000_000);
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

// =========================================================================
// 3. SOLO SERIES, AUTO-SETTLE, DETERMINISTIC POT SETTLE & LEADERBOARD
// =========================================================================

#[test]
fn test_auto_settle_on_fifth_kick_and_leaderboard() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let player_a = Address::generate(&env);
    let session_a = Address::generate(&env);
    let player_b = Address::generate(&env);

    // Start in Keylor mode (difficulty = 1)
    let series = client.start_series(&player_a, &false, &1, &session_a);
    assert_eq!(series.difficulty, 1);
    assert_eq!(series.kicks_taken, 0);

    // Premature explicit settle must fail
    assert_eq!(
        client.try_settle_series(&player_a),
        Err(Ok(Error::SeriesIncomplete))
    );

    // Kicks 1..=4 do NOT settle yet
    for i in 0..4 {
        let res = client.kick(&player_a, &(i % 3), &(i % 2));
        assert_eq!(res.record.kick_number, i + 1);
        assert!(!res.auto_settled);
        assert_eq!(res.duel_id, 0);
    }

    // Kick #5 auto-settles atomically in the exact same transaction for Free mode!
    let final_res = client.kick(&player_a, &2, &1);
    assert_eq!(final_res.record.kick_number, 5);
    assert!(final_res.auto_settled);
    assert_eq!(final_res.final_payout, 0);
    assert_eq!(client.get_career(&player_a).series_played, 1);

    // Temporary::Series is removed and Temporary::Recap is written
    assert!(client.get_active_series(&player_a).is_none());
    let recap = client.get_last_recap(&player_a).expect("recap must exist");
    assert_eq!(recap.difficulty, 1);
    assert_eq!(recap.kicks.len(), 5);

    // Second player in Mejenga mode (self-delegated)
    client.start_series(&player_b, &false, &0, &player_b);
    for i in 0..KICKS_PER_SERIES {
        client.kick(&player_b, &((i + 1) % 3), &0);
    }

    let board = client.get_leaderboard();
    assert_eq!(board.len(), 2);
    assert!(board.get(0).unwrap().best_score >= board.get(1).unwrap().best_score);
}

#[test]
fn test_prize_pot_defers_settle_for_deterministic_footprint_and_pays_player_only() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);
    let sponsor = Address::generate(&env);
    let player = Address::generate(&env);
    let session_key = Address::generate(&env);

    token_sac.mint(&sponsor, &150_000_000);
    token_sac.mint(&player, &50_000_000);
    client.seed_pot(&sponsor, &150_000_000);

    client.start_series(&player, &true, &1, &session_key);
    assert_eq!(token_client.balance(&player), 40_000_000);

    for i in 0..4 {
        let r = client.kick(&player, &(i % 3), &0);
        assert!(!r.auto_settled);
    }

    // 5th kick in Prize-Pot mode MUST NOT auto-transfer XLM inline (guarantees deterministic footprint!)
    let fifth = client.kick(&player, &2, &1);
    assert_eq!(fifth.record.kick_number, 5);
    assert!(!fifth.auto_settled);
    assert!(client.get_active_series(&player).is_some());

    // Extra 6th kick must be rejected
    assert_eq!(
        client.try_kick(&player, &0, &0),
        Err(Ok(Error::SeriesAlreadyComplete))
    );

    // Silent session-key `settle_series` pays strictly to `player`, NEVER `session_key`
    let summary = client.settle_series(&player);
    assert_eq!(env.auths()[0].0, session_key);
    assert_eq!(token_client.balance(&session_key), 0);
    assert_eq!(token_client.balance(&player), 40_000_000 + summary.payout);
    assert!(client.get_active_series(&player).is_none());
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_leaderboard_top5_cap_sorting_and_in_place_update() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);

    let mut players = Vec::new(&env);
    for _ in 0..7 {
        players.push_back(Address::generate(&env));
    }

    // 7 distinct players complete Free shootouts (mix of Mejenga & Keylor)
    for idx in 0..players.len() {
        let p = players.get(idx).unwrap();
        let diff = idx % 2;
        client.start_series(&p, &false, &diff, &p);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&p, &((idx + k) % 3), &(k % 2));
        }
    }

    let board = client.get_leaderboard();
    assert_eq!(board.len(), MAX_LEADERBOARD_SIZE);
    for i in 1..board.len() {
        assert!(
            board.get(i - 1).unwrap().best_score >= board.get(i).unwrap().best_score,
            "Leaderboard must remain strictly sorted descending"
        );
    }

    // Re-play first ranked player twice -> must NEVER create duplicate entries in Top 5
    let top_player = board.get(0).unwrap().player.clone();
    for _ in 0..2 {
        client.start_series(&top_player, &false, &1, &top_player);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&top_player, &(k % 3), &1);
        }
    }

    let board_after = client.get_leaderboard();
    assert_eq!(board_after.len(), MAX_LEADERBOARD_SIZE);
    let mut occurrences = 0u32;
    for i in 0..board_after.len() {
        if board_after.get(i).unwrap().player == top_player {
            occurrences += 1;
        }
    }
    assert_eq!(occurrences, 1, "Player must appear at most once in Top 5");
}

#[test]
fn test_career_persistence_and_best_score_monotonicity() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);

    let mut running_best = 0u32;
    let mut running_goals = 0u32;

    for round in 0..3u32 {
        env.ledger().with_mut(|li| {
            li.sequence_number = 1000 + round * 50;
        });
        client.start_series(&player, &false, &(round % 2), &player);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&player, &((round + k) % 3), &(k % 2));
        }
        let recap = client.get_last_recap(&player).unwrap();
        let career = client.get_career(&player);

        running_goals += recap.goals;
        if recap.score > running_best {
            running_best = recap.score;
        }

        assert_eq!(career.series_played, round + 1);
        assert_eq!(career.total_goals, running_goals);
        assert_eq!(career.best_score, running_best);
        assert_eq!(career.last_played_ledger, 1000 + round * 50);
    }
}

#[test]
fn test_stale_solo_series_inactivity_window_allows_restart() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);
    let session = Address::generate(&env);

    env.ledger().with_mut(|li| {
        li.sequence_number = 1_000;
    });
    client.start_series(&player, &false, &0, &session);
    client.kick(&player, &0, &0);

    // Still fresh (< SERIES_SESSION_LEDGERS) -> cannot start overlapping series
    env.ledger().with_mut(|li| {
        li.sequence_number = 1_000 + SERIES_SESSION_LEDGERS - 1;
    });
    assert_eq!(
        client.try_start_series(&player, &false, &0, &session),
        Err(Ok(Error::ActiveSeriesExists))
    );

    // Past inactivity window (>= SERIES_SESSION_LEDGERS) -> solo series can be cleanly restarted!
    env.ledger().with_mut(|li| {
        li.sequence_number = 1_000 + SERIES_SESSION_LEDGERS;
    });
    let fresh = client.start_series(&player, &false, &1, &session);
    assert_eq!(fresh.kicks_taken, 0);
    assert_eq!(fresh.difficulty, 1);
}

// =========================================================================
// 4. SESSION KEY SECURITY & EXPLICIT LEDGER EXPIRATION
// =========================================================================

#[test]
fn test_session_key_auth_and_explicit_ledger_expiry() {
    let env = Env::default();
    let (client, contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);
    let session_key = Address::generate(&env);

    env.ledger().with_mut(|li| {
        li.sequence_number = 500;
    });

    // start_series requires auth strictly from `player`
    let series = client.start_series(&player, &false, &0, &session_key);
    assert_eq!(series.session_expires_ledger, 500 + SESSION_KEY_TTL_LEDGERS);
    assert_eq!(env.auths()[0].0, player);

    // Kick #1 authorized by `session_key` and extends session_expires_ledger
    env.ledger().with_mut(|li| {
        li.sequence_number = 700;
    });
    client.kick(&player, &0, &0);
    assert_eq!(env.auths()[0].0, session_key);
    let updated = client.get_active_series(&player).unwrap();
    assert_eq!(updated.session_expires_ledger, 700 + SESSION_KEY_TTL_LEDGERS);

    // Exact boundary ledger (== session_expires_ledger) is still valid!
    env.ledger().with_mut(|li| {
        li.sequence_number = 700 + SESSION_KEY_TTL_LEDGERS;
    });
    let boundary_kick = client.kick(&player, &1, &0);
    assert_eq!(boundary_kick.record.kick_number, 2);

    // Advance ledger past the newly extended expiry -> SessionExpired!
    let next_exp = client.get_active_series(&player).unwrap().session_expires_ledger;
    env.ledger().with_mut(|li| {
        li.sequence_number = next_exp + 1;
    });
    assert_eq!(
        client.try_kick(&player, &2, &0),
        Err(Ok(Error::SessionExpired))
    );

    // Sovereign `forfeit_series` by `player` still works after session expiry and cleans storage
    client.forfeit_series(&player);
    assert_eq!(env.auths()[0].0, player);
    env.as_contract(&contract_id, || {
        assert!(!env
            .storage()
            .temporary()
            .has(&DataKey::Series(player.clone())));
    });
}

#[test]
fn test_session_expiry_blocks_settle_series_but_allows_sovereign_forfeit() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);
    let player = Address::generate(&env);
    let session_key = Address::generate(&env);

    token_sac.mint(&player, &50_000_000);
    env.ledger().with_mut(|li| {
        li.sequence_number = 2_000;
    });
    client.start_series(&player, &true, &0, &session_key);

    for k in 0..KICKS_PER_SERIES {
        client.kick(&player, &(k % 3), &0);
    }

    // Expire session key before settle_series is called
    env.ledger().with_mut(|li| {
        li.sequence_number = 2_000 + SESSION_KEY_TTL_LEDGERS + 10;
    });
    assert_eq!(
        client.try_settle_series(&player),
        Err(Ok(Error::SessionExpired))
    );

    // Player can still sovereignly forfeit & recover clean slate while pot stays intact
    client.forfeit_series(&player);
    assert!(client.get_active_series(&player).is_none());
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_forfeit_when_no_active_series_fails() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);

    assert_eq!(
        client.try_forfeit_series(&player),
        Err(Ok(Error::NoActiveSeries))
    );
}

// =========================================================================
// 5. ASYNC 1v1 PVP DUELS (STAKED, FRIENDLY, CANCEL, FORFEIT, GUARDRAILS)
// =========================================================================

#[test]
fn test_pvp_duel_full_lifecycle_cancel_and_forfeit() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);

    let alice = Address::generate(&env);
    let alice_sess = Address::generate(&env);
    let bob = Address::generate(&env);
    let bob_sess = Address::generate(&env);

    token_sac.mint(&alice, &100_000_000); // 10 XLM
    token_sac.mint(&bob, &100_000_000); // 10 XLM

    let stake: i128 = 10_000_000; // 1 XLM each

    // 1. Alice creates a 1v1 duel in Keylor mode
    let duel = client.create_duel(&alice, &stake, &1, &alice_sess);
    assert_eq!(duel.duel_id, 1);
    assert_eq!(duel.status, DuelStatus::CreatorPlaying as u32);
    assert_eq!(token_client.balance(&alice), 90_000_000);
    assert_eq!(client.get_global_state().duel_escrow, 10_000_000);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // Bob cannot accept before Alice finishes her 5 kicks
    assert_eq!(
        client.try_accept_duel(&bob, &1, &bob_sess),
        Err(Ok(Error::DuelNotOpen))
    );

    // Alice kicks 5 times -> staked duel defers settle to deterministic `settle_series()`
    for i in 0..4 {
        client.kick(&alice, &(i % 3), &0);
    }
    let alice_final = client.kick(&alice, &2, &1);
    assert!(!alice_final.auto_settled);
    assert_eq!(alice_final.duel_id, 1);
    client.settle_series(&alice);
    let ready_duel = client.get_duel(&1).expect("duel must exist");
    assert_eq!(ready_duel.status, DuelStatus::WaitingChallenger as u32);
    assert_eq!(ready_duel.creator_kicks.len(), 5);

    // Alice cannot accept her own duel
    assert_eq!(
        client.try_accept_duel(&alice, &1, &alice_sess),
        Err(Ok(Error::CannotSelfDuel))
    );

    // 2. Bob accepts duel #1, matching the 1 XLM stake
    let accepted = client.accept_duel(&bob, &1, &bob_sess);
    assert_eq!(accepted.status, DuelStatus::ChallengerPlaying as u32);
    assert_eq!(token_client.balance(&bob), 90_000_000);
    assert_eq!(client.get_global_state().duel_escrow, 20_000_000);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // Bob kicks 5 times -> deterministic `settle_series()` resolves the duel & distributes 2 XLM!
    for i in 0..4 {
        client.kick(&bob, &((i + 1) % 3), &1);
    }
    let bob_final = client.kick(&bob, &0, &0);
    assert!(!bob_final.auto_settled);
    client.settle_series(&bob);
    let resolved = client.get_duel(&1).expect("resolved duel must exist");
    assert_eq!(resolved.status, DuelStatus::Completed as u32);
    assert_eq!(client.get_global_state().duel_escrow, 0);
    assert_eq!(
        token_client.balance(&alice) + token_client.balance(&bob),
        200_000_000
    );
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // 3. Create duel #2 and cancel it after finishing creator kicks -> full refund
    let alice_before = token_client.balance(&alice);
    let duel2 = client.create_duel(&alice, &stake, &0, &alice_sess);
    assert_eq!(duel2.duel_id, 2);
    for _ in 0..KICKS_PER_SERIES {
        client.kick(&alice, &1, &0);
    }
    client.settle_series(&alice);
    assert_eq!(
        client.try_cancel_duel(&bob, &2),
        Err(Ok(Error::Unauthorized))
    );
    let cancelled = client.cancel_duel(&alice, &2);
    assert_eq!(cancelled.status, DuelStatus::Cancelled as u32);
    assert_eq!(token_client.balance(&alice), alice_before);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // 4. Create duel #3 where challenger accepts and forfeits -> creator wins 2x stake
    let duel3 = client.create_duel(&alice, &stake, &0, &alice_sess);
    for _ in 0..KICKS_PER_SERIES {
        client.kick(&alice, &0, &0);
    }
    client.settle_series(&alice);
    client.accept_duel(&bob, &duel3.duel_id, &bob_sess);
    client.forfeit_series(&bob);
    let finished3 = client.get_duel(&duel3.duel_id).unwrap();
    assert_eq!(finished3.status, DuelStatus::Completed as u32);
    assert_eq!(finished3.winner, Some(alice.clone()));
    assert_eq!(client.get_global_state().duel_escrow, 0);
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_friendly_zero_xlm_duel_auto_settles_inline_for_both_players() {
    let env = Env::default();
    let (client, contract_id, token_client, _sac) = setup_game(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    // 0 XLM friendly duel auto-settles inline on kick #5 (no separate settle_series needed!)
    let duel = client.create_duel(&alice, &0, &1, &alice);
    for i in 0..4 {
        let r = client.kick(&alice, &(i % 3), &0);
        assert!(!r.auto_settled);
    }
    let alice_5th = client.kick(&alice, &2, &1);
    assert!(alice_5th.auto_settled);
    assert_eq!(alice_5th.duel_status, DuelStatus::WaitingChallenger as u32);
    assert!(client.get_active_series(&alice).is_none());

    client.accept_duel(&bob, &duel.duel_id, &bob);
    for i in 0..4 {
        let r = client.kick(&bob, &((i + 1) % 3), &0);
        assert!(!r.auto_settled);
    }
    let bob_5th = client.kick(&bob, &0, &0);
    assert!(bob_5th.auto_settled);
    assert_eq!(bob_5th.duel_status, DuelStatus::Completed as u32);
    assert!(client.get_active_series(&bob).is_none());

    let final_duel = client.get_duel(&duel.duel_id).unwrap();
    assert_eq!(final_duel.status, DuelStatus::Completed as u32);
    assert_eq!(final_duel.challenger, Some(bob));
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_duel_blocks_overlapping_series_even_after_inactivity_window() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);
    let alice = Address::generate(&env);
    token_sac.mint(&alice, &50_000_000);

    env.ledger().with_mut(|li| {
        li.sequence_number = 500;
    });
    client.create_duel(&alice, &10_000_000, &0, &alice);

    // Even after SERIES_SESSION_LEDGERS passes, an active duel series must NOT be silently overwritten!
    env.ledger().with_mut(|li| {
        li.sequence_number = 500 + SERIES_SESSION_LEDGERS + 100;
    });
    assert_eq!(
        client.try_start_series(&alice, &false, &0, &alice),
        Err(Ok(Error::ActiveSeriesExists))
    );
    assert_eq!(
        client.try_create_duel(&alice, &0, &0, &alice),
        Err(Ok(Error::ActiveSeriesExists))
    );
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_duel_state_machine_guardrails_reject_illegal_transitions() {
    let env = Env::default();
    let (client, _contract_id, _token, token_sac) = setup_game(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    let carol = Address::generate(&env);

    token_sac.mint(&alice, &50_000_000);
    token_sac.mint(&bob, &50_000_000);
    token_sac.mint(&carol, &50_000_000);

    let duel = client.create_duel(&alice, &10_000_000, &0, &alice);

    // Cannot cancel while still in CreatorPlaying (must use forfeit_series instead)
    assert_eq!(
        client.try_cancel_duel(&alice, &duel.duel_id),
        Err(Ok(Error::DuelNotCancellable))
    );

    for k in 0..KICKS_PER_SERIES {
        client.kick(&alice, &(k % 3), &0);
    }
    client.settle_series(&alice);

    // Bob accepts -> Carol cannot accept an already-accepted duel, and Alice cannot cancel it
    client.accept_duel(&bob, &duel.duel_id, &bob);
    assert_eq!(
        client.try_accept_duel(&carol, &duel.duel_id, &carol),
        Err(Ok(Error::DuelNotOpen))
    );
    assert_eq!(
        client.try_cancel_duel(&alice, &duel.duel_id),
        Err(Ok(Error::DuelNotCancellable))
    );

    // Bob finishes -> neither Carol can accept nor Alice can cancel a completed duel
    for k in 0..KICKS_PER_SERIES {
        client.kick(&bob, &(k % 3), &0);
    }
    client.settle_series(&bob);
    assert_eq!(
        client.try_accept_duel(&carol, &duel.duel_id, &carol),
        Err(Ok(Error::DuelNotOpen))
    );
    assert_eq!(
        client.try_cancel_duel(&alice, &duel.duel_id),
        Err(Ok(Error::DuelNotCancellable))
    );
}

#[test]
fn test_creator_forfeit_mid_staked_duel_refunds_stake_cleanly() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);
    let alice = Address::generate(&env);
    token_sac.mint(&alice, &50_000_000);

    let duel = client.create_duel(&alice, &20_000_000, &1, &alice);
    assert_eq!(token_client.balance(&alice), 30_000_000);
    assert_eq!(client.get_global_state().duel_escrow, 20_000_000);

    client.kick(&alice, &0, &1);
    client.kick(&alice, &1, &0);
    client.forfeit_series(&alice);

    assert_eq!(token_client.balance(&alice), 50_000_000);
    assert_eq!(client.get_global_state().duel_escrow, 0);
    assert_eq!(
        client.get_duel(&duel.duel_id).unwrap().status,
        DuelStatus::Cancelled as u32
    );
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_duel_winner_and_tie_distribution_conservation_across_many_duels() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    token_sac.mint(&alice, &200_000_000);
    token_sac.mint(&bob, &200_000_000);
    let initial_combined = 400_000_000i128;

    // Play 10 full staked 1v1 duels in a row — covers creator wins, challenger wins, and ties!
    for round in 0..10u32 {
        let stake = 10_000_000i128;
        let diff = round % 2;
        let d = client.create_duel(&alice, &stake, &diff, &alice);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&alice, &((round + k) % 3), &(k % 2));
        }
        client.settle_series(&alice);

        client.accept_duel(&bob, &d.duel_id, &bob);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&bob, &((round + k + 1) % 3), &((k + 1) % 2));
        }
        client.settle_series(&bob);

        let finished = client.get_duel(&d.duel_id).unwrap();
        assert_eq!(finished.status, DuelStatus::Completed as u32);
        if finished.is_tie {
            assert!(finished.winner.is_none());
            assert_eq!(finished.creator_goals, finished.challenger_goals);
            assert_eq!(finished.creator_score, finished.challenger_score);
        } else {
            assert!(finished.winner.is_some());
        }

        // Zero XLM created or lost across both players + contract!
        assert_eq!(
            token_client.balance(&alice) + token_client.balance(&bob),
            initial_combined
        );
        assert_eq!(client.get_global_state().duel_escrow, 0);
        assert_accounting_invariant(&client, &token_client, &contract_id);
    }

    assert_eq!(client.get_global_state().total_duels, 10);
}

// =========================================================================
// 6. TYPED EVENTS, TIERED TTL POLICIES & STRESS INVARIANTS
// =========================================================================

#[test]
fn test_typed_events_emitted_across_game_and_duel_operations() {
    let env = Env::default();
    let (client, contract_id, _token, token_sac) = setup_game(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    token_sac.mint(&alice, &100_000_000);
    token_sac.mint(&bob, &100_000_000);

    client.seed_pot(&alice, &10_000_000);
    assert_eq!(
        env.events().all().filter_by_contract(&contract_id).events().len(),
        1 // PotSeeded
    );

    client.start_series(&alice, &false, &1, &alice);
    assert_eq!(
        env.events().all().filter_by_contract(&contract_id).events().len(),
        1 // SeriesStarted
    );

    for k in 0..4 {
        client.kick(&alice, &(k % 3), &0);
        assert_eq!(
            env.events().all().filter_by_contract(&contract_id).events().len(),
            1 // KickTaken
        );
    }
    client.kick(&alice, &2, &0);
    assert_eq!(
        env.events().all().filter_by_contract(&contract_id).events().len(),
        2 // KickTaken + SeriesSettled (auto-settled inline!)
    );

    let d = client.create_duel(&alice, &10_000_000, &0, &alice);
    assert_eq!(
        env.events().all().filter_by_contract(&contract_id).events().len(),
        2 // DuelCreated + SeriesStarted
    );
    for k in 0..KICKS_PER_SERIES {
        client.kick(&alice, &(k % 3), &0);
    }
    client.settle_series(&alice);
    assert_eq!(
        env.events().all().filter_by_contract(&contract_id).events().len(),
        2 // DuelReady + SeriesSettled
    );

    client.accept_duel(&bob, &d.duel_id, &bob);
    assert_eq!(
        env.events().all().filter_by_contract(&contract_id).events().len(),
        2 // DuelAccepted + SeriesStarted
    );
    for k in 0..KICKS_PER_SERIES {
        client.kick(&bob, &(k % 3), &0);
    }
    client.settle_series(&bob);
    assert_eq!(
        env.events().all().filter_by_contract(&contract_id).events().len(),
        2 // DuelResolved + SeriesSettled
    );
}

#[test]
fn test_tiered_ttl_extensions_across_all_storage_tiers() {
    let env = Env::default();
    let (client, contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);
    let session_key = Address::generate(&env);

    env.ledger().with_mut(|li| {
        li.sequence_number = 100;
    });
    let duel = client.create_duel(&player, &0, &0, &session_key);

    env.as_contract(&contract_id, || {
        assert_eq!(env.storage().instance().get_ttl(), INSTANCE_TTL_EXTEND - 100);
        assert_eq!(
            env.storage()
                .temporary()
                .get_ttl(&DataKey::Series(player.clone())),
            SERIES_TTL_EXTEND
        );
        assert_eq!(
            env.storage()
                .temporary()
                .get_ttl(&DataKey::Duel(duel.duel_id)),
            DUEL_TTL_EXTEND
        );
    });

    // Advance 300 ledgers (within session window) and complete all 5 kicks
    env.ledger().with_mut(|li| {
        li.sequence_number = 400;
    });
    for _ in 0..KICKS_PER_SERIES {
        client.kick(&player, &2, &0);
    }

    env.as_contract(&contract_id, || {
        assert!(!env
            .storage()
            .temporary()
            .has(&DataKey::Series(player.clone())));
        let recap_ttl = env
            .storage()
            .temporary()
            .get_ttl(&DataKey::Recap(player.clone()));
        let career_ttl = env
            .storage()
            .persistent()
            .get_ttl(&DataKey::Career(player.clone()));
        assert_eq!(recap_ttl, RECAP_TTL_EXTEND);
        assert_eq!(career_ttl, CAREER_TTL_EXTEND);
        assert!(career_ttl > recap_ttl * 100);
    });
}

#[test]
fn test_pot_and_escrow_accounting_invariant_under_stress() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);

    let sponsor = Address::generate(&env);
    let p1 = Address::generate(&env);
    let p2 = Address::generate(&env);
    let s1 = Address::generate(&env);
    let s2 = Address::generate(&env);

    token_sac.mint(&sponsor, &300_000_000);
    token_sac.mint(&p1, &1_000_000_000);
    token_sac.mint(&p2, &1_000_000_000);

    client.seed_pot(&sponsor, &150_000_000);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // Run 14 consecutive prize-pot series across both difficulties + interleaved forfeits & pot top-ups
    for round in 0..14u32 {
        let player = if round % 2 == 0 { &p1 } else { &p2 };
        let sess = if round % 2 == 0 { &s1 } else { &s2 };
        let diff = round % 2;

        if round == 6 {
            client.seed_pot(&sponsor, &50_000_000);
            assert_accounting_invariant(&client, &token_client, &contract_id);
        }

        client.start_series(player, &true, &diff, sess);
        assert_accounting_invariant(&client, &token_client, &contract_id);

        if round == 3 || round == 9 {
            client.kick(player, &0, &1);
            client.forfeit_series(player);
            assert_accounting_invariant(&client, &token_client, &contract_id);
            continue;
        }

        for k in 0..KICKS_PER_SERIES {
            client.kick(player, &((round + k) % 3), &(k % 2));
        }
        client.settle_series(player);
        assert_accounting_invariant(&client, &token_client, &contract_id);
    }

    // Interleave staked duels (creator forfeit, challenger forfeit, full completion, cancellation)
    let d1 = client.create_duel(&p1, &25_000_000, &1, &s1);
    assert_accounting_invariant(&client, &token_client, &contract_id);
    client.forfeit_series(&p1);
    assert_eq!(
        client.get_duel(&d1.duel_id).unwrap().status,
        DuelStatus::Cancelled as u32
    );
    assert_accounting_invariant(&client, &token_client, &contract_id);

    let d2 = client.create_duel(&p1, &25_000_000, &1, &s1);
    for k in 0..KICKS_PER_SERIES {
        client.kick(&p1, &(k % 3), &1);
    }
    client.settle_series(&p1);
    client.accept_duel(&p2, &d2.duel_id, &s2);
    assert_accounting_invariant(&client, &token_client, &contract_id);
    for k in 0..KICKS_PER_SERIES {
        client.kick(&p2, &((k + 2) % 3), &0);
    }
    client.settle_series(&p2);
    assert_eq!(client.get_global_state().duel_escrow, 0);
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_validation_errors() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);
    let session = Address::generate(&env);

    assert_eq!(
        client.try_start_series(&player, &false, &9, &session),
        Err(Ok(Error::InvalidDifficulty))
    );
    assert_eq!(
        client.try_create_duel(&player, &-5, &0, &session),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        client.try_create_duel(&player, &0, &7, &session),
        Err(Ok(Error::InvalidDifficulty))
    );
    assert_eq!(
        client.try_accept_duel(&player, &999, &session),
        Err(Ok(Error::DuelNotFound))
    );
    assert_eq!(
        client.try_cancel_duel(&player, &999),
        Err(Ok(Error::DuelNotFound))
    );
    assert_eq!(
        client.try_kick(&player, &0, &0),
        Err(Ok(Error::NoActiveSeries))
    );

    client.start_series(&player, &false, &0, &session);
    assert_eq!(
        client.try_kick(&player, &3, &0),
        Err(Ok(Error::InvalidAim))
    );
    assert_eq!(
        client.try_kick(&player, &0, &2),
        Err(Ok(Error::InvalidPower))
    );
}
