use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _, Temporary as _},
        Address as _, Events as _, Ledger as _,
    },
    token, Address, Bytes, Env, String, Vec,
};

use crate::{
    compute_keeper_duel_commit,
    engine::{compute_payout, evaluate_shot, pick_tactical_keeper_dive},
    ttl::{
        DataKey, CAREER_TTL_EXTEND, DUEL_TTL_EXTEND, INSTANCE_TTL_EXTEND, KICKS_PER_SERIES,
        MAX_LEADERBOARD_SIZE, MAX_OPEN_DUELS, RECAP_TTL_EXTEND, SEASON_DURATION_LEDGERS,
        SERIES_SESSION_LEDGERS, SERIES_TTL_EXTEND, SESSION_KEY_TTL_LEDGERS,
    },
    types::{
        Aim, Difficulty, DuelStatus, Error, KeeperDuelStatus, KickRecord, ShotOutcome, ShotPower,
        BADGE_DUEL_CHAMP, BADGE_FIRST_WIN, BADGE_KEYLOR_SLAYER, BADGE_PANENKA_ICE,
        BADGE_POT_WINNER,
    },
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
// 1. 5-ZONE ENGINE PHYSICS, DIFFICULTY BOUNDARIES & PAYOUT MATH
// =========================================================================

#[test]
fn test_5zone_physics_difficulty_tactical_reads_and_scoring() {
    let env = Env::default();

    // Mejenga: Panenka (Center=2) into open center = 125 pts
    let (outcome, pts, streak) = evaluate_shot(
        Aim::Center,
        ShotPower::Placed,
        Aim::TopLeft,
        Difficulty::Mejenga,
        50,
        0,
    );
    assert_eq!(outcome, ShotOutcome::Goal);
    assert_eq!(pts, 125);
    assert_eq!(streak, 1);

    // Keylor mode: same Panenka awards 1.5x = 187 pts!
    let (outcome_k, pts_k, streak_k) = evaluate_shot(
        Aim::Center,
        ShotPower::Placed,
        Aim::TopLeft,
        Difficulty::Keylor,
        50,
        0,
    );
    assert_eq!(outcome_k, ShotOutcome::Goal);
    assert_eq!(pts_k, 187);
    assert_eq!(streak_k, 1);

    // Top corner Placed = 115 base vs Bottom corner Placed = 100 base
    let (_, pts_top, _) = evaluate_shot(
        Aim::TopRight,
        ShotPower::Placed,
        Aim::BottomLeft,
        Difficulty::Mejenga,
        50,
        0,
    );
    let (_, pts_bot, _) = evaluate_shot(
        Aim::BottomRight,
        ShotPower::Placed,
        Aim::BottomLeft,
        Difficulty::Mejenga,
        50,
        0,
    );
    assert_eq!(pts_top, 115);
    assert_eq!(pts_bot, 100);

    // Same side, wrong height (TopLeft shot vs BottomLeft dive): stretching fingertip save <= 22% Mejenga, <= 34% Keylor
    assert_eq!(
        evaluate_shot(Aim::TopLeft, ShotPower::Placed, Aim::BottomLeft, Difficulty::Mejenga, 22, 1).0,
        ShotOutcome::Saved
    );
    assert_eq!(
        evaluate_shot(Aim::TopLeft, ShotPower::Placed, Aim::BottomLeft, Difficulty::Mejenga, 23, 1).0,
        ShotOutcome::Goal
    );
    assert_eq!(
        evaluate_shot(Aim::TopLeft, ShotPower::Placed, Aim::BottomLeft, Difficulty::Keylor, 34, 1).0,
        ShotOutcome::Saved
    );
    assert_eq!(
        evaluate_shot(Aim::TopLeft, ShotPower::Placed, Aim::BottomLeft, Difficulty::Keylor, 35, 1).0,
        ShotOutcome::Goal
    );

    // Tactical keeper reads 2 repeated corners (aim = 3 twice -> TopRight)
    let mut history = Vec::new(&env);
    for n in 1..=2 {
        history.push_back(KickRecord {
            kick_number: n,
            aim: 3,
            power: 0,
            keeper_dive: 0,
            outcome: 0,
            points_awarded: 115,
        });
    }
    assert_eq!(
        pick_tactical_keeper_dive(&history, Difficulty::Keylor, 70, 0),
        Aim::TopRight
    );
    assert_eq!(
        pick_tactical_keeper_dive(&history, Difficulty::Mejenga, 52, 0),
        Aim::TopRight
    );
    assert_ne!(
        pick_tactical_keeper_dive(&history, Difficulty::Mejenga, 80, 0),
        Aim::TopRight
    );
}

#[test]
fn test_evaluate_shot_exact_probability_boundaries_and_streaks() {
    // Mejenga Placed open corner: never misses even at roll = 100
    assert_eq!(
        evaluate_shot(Aim::BottomLeft, ShotPower::Placed, Aim::TopRight, Difficulty::Mejenga, 100, 3),
        (ShotOutcome::Goal, 175, 4)
    );
    // Exact zone match Placed: always saved & resets streak
    assert_eq!(
        evaluate_shot(Aim::TopLeft, ShotPower::Placed, Aim::TopLeft, Difficulty::Mejenga, 1, 4),
        (ShotOutcome::Saved, 0, 0)
    );

    // Keylor Placed open net fingertip boundary: 92 (Goal) vs 93 (Saved)
    assert_eq!(
        evaluate_shot(Aim::BottomLeft, ShotPower::Placed, Aim::TopRight, Difficulty::Keylor, 92, 2),
        (ShotOutcome::Goal, 225, 3)
    );
    assert_eq!(
        evaluate_shot(Aim::BottomLeft, ShotPower::Placed, Aim::TopRight, Difficulty::Keylor, 93, 2),
        (ShotOutcome::Saved, 0, 0)
    );

    // Power vs exact match: Mejenga 38 vs 39, Keylor 24 vs 25
    assert_eq!(
        evaluate_shot(Aim::Center, ShotPower::Power, Aim::Center, Difficulty::Mejenga, 38, 1),
        (ShotOutcome::Goal, 185, 2)
    );
    assert_eq!(
        evaluate_shot(Aim::Center, ShotPower::Power, Aim::Center, Difficulty::Mejenga, 39, 1),
        (ShotOutcome::Saved, 0, 0)
    );
    assert_eq!(
        evaluate_shot(Aim::Center, ShotPower::Power, Aim::Center, Difficulty::Keylor, 24, 1),
        (ShotOutcome::Goal, 277, 2)
    );
    assert_eq!(
        evaluate_shot(Aim::Center, ShotPower::Power, Aim::Center, Difficulty::Keylor, 25, 1),
        (ShotOutcome::Saved, 0, 0)
    );

    // Power open goal crossbar boundary: Mejenga 86 vs 87, Keylor 82 vs 83
    assert_eq!(
        evaluate_shot(Aim::TopRight, ShotPower::Power, Aim::BottomLeft, Difficulty::Mejenga, 86, 0),
        (ShotOutcome::Goal, 160, 1)
    );
    assert_eq!(
        evaluate_shot(Aim::TopRight, ShotPower::Power, Aim::BottomLeft, Difficulty::Mejenga, 87, 0),
        (ShotOutcome::Post, 0, 0)
    );
    assert_eq!(
        evaluate_shot(Aim::TopRight, ShotPower::Power, Aim::BottomLeft, Difficulty::Keylor, 82, 0),
        (ShotOutcome::Goal, 240, 1)
    );
    assert_eq!(
        evaluate_shot(Aim::TopRight, ShotPower::Power, Aim::BottomLeft, Difficulty::Keylor, 83, 0),
        (ShotOutcome::Post, 0, 0)
    );

    // Power same-side wrong-height boundaries
    assert_eq!(
        evaluate_shot(Aim::TopRight, ShotPower::Power, Aim::BottomRight, Difficulty::Mejenga, 10, 0).0,
        ShotOutcome::Saved
    );
    assert_eq!(
        evaluate_shot(Aim::TopRight, ShotPower::Power, Aim::BottomRight, Difficulty::Mejenga, 50, 0).0,
        ShotOutcome::Goal
    );
    assert_eq!(
        evaluate_shot(Aim::TopRight, ShotPower::Power, Aim::BottomRight, Difficulty::Mejenga, 91, 0).0,
        ShotOutcome::Post
    );
}

#[test]
fn test_tactical_keeper_single_repeat_double_repeat_and_5zone_fallback() {
    let env = Env::default();
    let empty = Vec::new(&env);
    assert_eq!(pick_tactical_keeper_dive(&empty, Difficulty::Mejenga, 1, 0), Aim::TopLeft);
    assert_eq!(pick_tactical_keeper_dive(&empty, Difficulty::Keylor, 1, 4), Aim::BottomRight);

    let mut one = Vec::new(&env);
    one.push_back(KickRecord {
        kick_number: 1,
        aim: 4,
        power: 0,
        keeper_dive: 1,
        outcome: 0,
        points_awarded: 100,
    });
    assert_eq!(pick_tactical_keeper_dive(&one, Difficulty::Keylor, 42, 0), Aim::BottomRight);
    assert_ne!(pick_tactical_keeper_dive(&one, Difficulty::Keylor, 43, 0), Aim::BottomRight);
    assert_eq!(pick_tactical_keeper_dive(&one, Difficulty::Mejenga, 1, 0), Aim::TopLeft);
}

#[test]
fn test_payout_tiers_edge_cases_and_capping() {
    assert_eq!(compute_payout(5, false, 10_000_000, 500_000_000), 0);
    assert_eq!(compute_payout(5, true, 0, 500_000_000), 0);
    assert_eq!(compute_payout(5, true, 10_000_000, 0), 0);
    assert_eq!(compute_payout(2, true, 10_000_000, 100_000_000), 0);
    assert_eq!(compute_payout(3, true, 10_000_000, 100_000_000), 10_000_000);
    assert_eq!(compute_payout(4, true, 10_000_000, 100_000_000), 15_000_000);
    assert_eq!(compute_payout(5, true, 10_000_000, 100_000_000), 50_000_000);
    assert_eq!(compute_payout(5, true, 10_000_000, 40_000_000), 25_000_000);
    assert_eq!(compute_payout(5, true, 10_000_000, 12_000_000), 12_000_000);
}

// =========================================================================
// 2. NICKNAMES, ACHIEVEMENT BADGES & OPEN 1v1 DUELS LOBBY
// =========================================================================

#[test]
fn test_nickname_validation_persistence_and_leaderboard_sync() {
    let env = Env::default();
    let (client, contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);

    // Too short (< 2) and too long (> 16) rejected
    assert_eq!(
        client.try_set_nickname(&player, &String::from_str(&env, "")),
        Err(Ok(Error::InvalidNickname))
    );
    assert_eq!(
        client.try_set_nickname(&player, &String::from_str(&env, "A")),
        Err(Ok(Error::InvalidNickname))
    );
    assert_eq!(
        client.try_set_nickname(&player, &String::from_str(&env, "NombreDemasiadoLargo99")),
        Err(Ok(Error::InvalidNickname))
    );

    // Valid alias saved in Persistent::Career without inserting a 0-score entry into Top 5
    let career = client.set_nickname(&player, &String::from_str(&env, "Chepe10"));
    assert_eq!(career.nickname, String::from_str(&env, "Chepe10"));
    assert_eq!(env.auths()[0].0, player);
    assert_eq!(
        env.events().all().filter_by_contract(&contract_id).events().len(),
        1 // NicknameUpdated
    );
    assert_eq!(client.get_leaderboard().len(), 0);

    // Play a shootout -> leaderboard entry inherits "Chepe10"
    client.start_series(&player, &false, &0, &player);
    for k in 0..KICKS_PER_SERIES {
        client.kick(&player, &(k % 5), &0);
    }
    assert_eq!(
        client.get_leaderboard().get(0).unwrap().nickname,
        String::from_str(&env, "Chepe10")
    );

    // Updating alias afterwards refreshes the existing Top-5 entry in-place!
    client.set_nickname(&player, &String::from_str(&env, "HalconCR"));
    assert_eq!(
        client.get_leaderboard().get(0).unwrap().nickname,
        String::from_str(&env, "HalconCR")
    );
}

#[test]
fn test_achievement_badges_unlock_across_gameplay_milestones() {
    let env = Env::default();
    let (client, _contract_id, _token, token_sac) = setup_game(&env);
    let sponsor = Address::generate(&env);
    let player = Address::generate(&env);
    let rival = Address::generate(&env);

    token_sac.mint(&sponsor, &200_000_000);
    token_sac.mint(&player, &200_000_000);
    token_sac.mint(&rival, &200_000_000);
    client.seed_pot(&sponsor, &200_000_000);

    // Play several Keylor + Panenka + Prize-Pot rounds so badges accumulate bit-by-bit
    for round in 0..6u32 {
        client.start_series(&player, &true, &1, &player);
        for k in 0..KICKS_PER_SERIES {
            // Mix Panenka (aim=2, power=0) and varied corners
            let aim = if k == 0 { 2 } else { (round + k) % 5 };
            client.kick(&player, &aim, &0);
        }
        client.settle_series(&player);
    }

    let career = client.get_career(&player);
    assert!(
        career.badges & BADGE_FIRST_WIN != 0,
        "Winning at least one series unlocks BADGE_FIRST_WIN"
    );
    assert!(
        career.badges & BADGE_KEYLOR_SLAYER != 0,
        "Winning in Modo Keylor unlocks BADGE_KEYLOR_SLAYER"
    );
    assert!(
        career.badges & BADGE_PANENKA_ICE != 0,
        "Scoring a Panenka unlocks BADGE_PANENKA_ICE"
    );
    assert!(
        career.badges & BADGE_POT_WINNER != 0,
        "Winning XLM from the pot unlocks BADGE_POT_WINNER"
    );

    // Also verify BADGE_DUEL_CHAMP unlocks on a duel victory
    for _ in 0..4 {
        let d = client.create_duel(&player, &10_000_000, &0, &player);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&player, &(k % 5), &0);
        }
        client.settle_series(&player);
        client.accept_duel(&rival, &d.duel_id, &rival);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&rival, &(k % 5), &1);
        }
        client.settle_series(&rival);
    }
    let combined_duel_badges =
        client.get_career(&player).badges | client.get_career(&rival).badges;
    assert!(
        combined_duel_badges & BADGE_DUEL_CHAMP != 0,
        "Duel winner must earn BADGE_DUEL_CHAMP"
    );
}

#[test]
fn test_open_duels_lobby_bounded_to_5_and_auto_prunes_on_accept_and_cancel() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let challenger = Address::generate(&env);

    // Create 7 open friendly duels from 7 creators -> lobby keeps the 5 most recent!
    let mut creators = Vec::new(&env);
    let mut duel_ids = Vec::new(&env);
    for i in 0..7u32 {
        let c = Address::generate(&env);
        let d = client.create_duel(&c, &0, &(i % 2), &c);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&c, &((i + k) % 5), &0);
        }
        creators.push_back(c);
        duel_ids.push_back(d.duel_id);
    }

    let open = client.get_open_duels();
    assert_eq!(open.len(), MAX_OPEN_DUELS);
    // Most recent duel (#7) is first in the lobby
    assert_eq!(open.get(0).unwrap().duel_id, 7);

    // Accepting duel #7 removes it from the live lobby immediately
    client.accept_duel(&challenger, &7, &challenger);
    let after_accept = client.get_open_duels();
    assert_eq!(after_accept.len(), 4);
    for d in after_accept.iter() {
        assert_ne!(d.duel_id, 7);
    }

    // Cancelling duel #6 removes it from the live lobby immediately
    let creator_6 = creators.get(5).unwrap();
    client.cancel_duel(&creator_6, &6);
    let after_cancel = client.get_open_duels();
    assert_eq!(after_cancel.len(), 3);
    for d in after_cancel.iter() {
        assert_ne!(d.duel_id, 6);
    }
}

// =========================================================================
// 3. CONSTRUCTOR, POT SEEDING & GLOBAL ACCOUNTING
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
    assert_eq!(stats.entry_fee, 10_000_000);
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
    assert_eq!(client.try_seed_pot(&s1, &-100), Err(Ok(Error::InvalidAmount)));

    assert_eq!(client.seed_pot(&s1, &25_000_000), 25_000_000);
    assert_eq!(client.seed_pot(&s2, &75_000_000), 100_000_000);
    assert_eq!(client.get_global_state().prize_pot, 100_000_000);
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

// =========================================================================
// 4. SOLO SERIES, AUTO-SETTLE, DETERMINISTIC POT SETTLE & LEADERBOARD
// =========================================================================

#[test]
fn test_auto_settle_on_fifth_kick_and_leaderboard() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let player_a = Address::generate(&env);
    let session_a = Address::generate(&env);
    let player_b = Address::generate(&env);

    let series = client.start_series(&player_a, &false, &1, &session_a);
    assert_eq!(series.difficulty, 1);

    assert_eq!(
        client.try_settle_series(&player_a),
        Err(Ok(Error::SeriesIncomplete))
    );

    for i in 0..4 {
        let res = client.kick(&player_a, &(i % 5), &(i % 2));
        assert_eq!(res.record.kick_number, i + 1);
        assert!(!res.auto_settled);
    }

    let final_res = client.kick(&player_a, &4, &1);
    assert_eq!(final_res.record.kick_number, 5);
    assert!(final_res.auto_settled);
    assert_eq!(final_res.final_payout, 0);
    assert!(client.get_active_series(&player_a).is_none());
    assert_eq!(client.get_last_recap(&player_a).unwrap().kicks.len(), 5);

    client.start_series(&player_b, &false, &0, &player_b);
    for i in 0..KICKS_PER_SERIES {
        client.kick(&player_b, &((i + 1) % 5), &0);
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
        assert!(!client.kick(&player, &(i % 5), &0).auto_settled);
    }

    let fifth = client.kick(&player, &3, &1);
    assert_eq!(fifth.record.kick_number, 5);
    assert!(!fifth.auto_settled);
    assert_eq!(
        client.try_kick(&player, &0, &0),
        Err(Ok(Error::SeriesAlreadyComplete))
    );

    let summary = client.settle_series(&player);
    assert_eq!(env.auths()[0].0, session_key);
    assert_eq!(token_client.balance(&session_key), 0);
    assert_eq!(token_client.balance(&player), 40_000_000 + summary.payout);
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

    for idx in 0..players.len() {
        let p = players.get(idx).unwrap();
        client.start_series(&p, &false, &(idx % 2), &p);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&p, &((idx + k) % 5), &(k % 2));
        }
    }

    let board = client.get_leaderboard();
    assert_eq!(board.len(), MAX_LEADERBOARD_SIZE);
    for i in 1..board.len() {
        assert!(board.get(i - 1).unwrap().best_score >= board.get(i).unwrap().best_score);
    }

    let top_player = board.get(0).unwrap().player.clone();
    for _ in 0..2 {
        client.start_series(&top_player, &false, &1, &top_player);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&top_player, &(k % 5), &1);
        }
    }

    let board_after = client.get_leaderboard();
    assert_eq!(board_after.len(), MAX_LEADERBOARD_SIZE);
    let mut count = 0u32;
    for i in 0..board_after.len() {
        if board_after.get(i).unwrap().player == top_player {
            count += 1;
        }
    }
    assert_eq!(count, 1);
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
            client.kick(&player, &((round + k) % 5), &(k % 2));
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

    env.ledger().with_mut(|li| {
        li.sequence_number = 1_000 + SERIES_SESSION_LEDGERS - 1;
    });
    assert_eq!(
        client.try_start_series(&player, &false, &0, &session),
        Err(Ok(Error::ActiveSeriesExists))
    );

    env.ledger().with_mut(|li| {
        li.sequence_number = 1_000 + SERIES_SESSION_LEDGERS;
    });
    let fresh = client.start_series(&player, &false, &1, &session);
    assert_eq!(fresh.kicks_taken, 0);
    assert_eq!(fresh.difficulty, 1);
}

// =========================================================================
// 5. SESSION KEY SECURITY & EXPLICIT LEDGER EXPIRATION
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

    let series = client.start_series(&player, &false, &0, &session_key);
    assert_eq!(series.session_expires_ledger, 500 + SESSION_KEY_TTL_LEDGERS);
    assert_eq!(env.auths()[0].0, player);

    env.ledger().with_mut(|li| {
        li.sequence_number = 700;
    });
    client.kick(&player, &0, &0);
    assert_eq!(env.auths()[0].0, session_key);

    env.ledger().with_mut(|li| {
        li.sequence_number = 700 + SESSION_KEY_TTL_LEDGERS;
    });
    assert_eq!(client.kick(&player, &1, &0).record.kick_number, 2);

    let next_exp = client.get_active_series(&player).unwrap().session_expires_ledger;
    env.ledger().with_mut(|li| {
        li.sequence_number = next_exp + 1;
    });
    assert_eq!(
        client.try_kick(&player, &2, &0),
        Err(Ok(Error::SessionExpired))
    );

    client.forfeit_series(&player);
    assert_eq!(env.auths()[0].0, player);
    env.as_contract(&contract_id, || {
        assert!(!env.storage().temporary().has(&DataKey::Series(player.clone())));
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
        client.kick(&player, &(k % 5), &0);
    }

    env.ledger().with_mut(|li| {
        li.sequence_number = 2_000 + SESSION_KEY_TTL_LEDGERS + 10;
    });
    assert_eq!(
        client.try_settle_series(&player),
        Err(Ok(Error::SessionExpired))
    );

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
// 6. ASYNC 1v1 PVP DUELS, EVENTS, TTL & STRESS INVARIANTS
// =========================================================================

#[test]
fn test_pvp_duel_full_lifecycle_cancel_and_forfeit() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);

    let alice = Address::generate(&env);
    let alice_sess = Address::generate(&env);
    let bob = Address::generate(&env);
    let bob_sess = Address::generate(&env);

    token_sac.mint(&alice, &100_000_000);
    token_sac.mint(&bob, &100_000_000);
    let stake: i128 = 10_000_000;

    let duel = client.create_duel(&alice, &stake, &1, &alice_sess);
    assert_eq!(duel.duel_id, 1);
    assert_eq!(client.try_accept_duel(&bob, &1, &bob_sess), Err(Ok(Error::DuelNotOpen)));

    for i in 0..KICKS_PER_SERIES {
        client.kick(&alice, &(i % 5), &(i % 2));
    }
    client.settle_series(&alice);
    assert_eq!(client.get_open_duels().len(), 1);
    assert_eq!(client.try_accept_duel(&alice, &1, &alice_sess), Err(Ok(Error::CannotSelfDuel)));

    client.accept_duel(&bob, &1, &bob_sess);
    assert_eq!(client.get_open_duels().len(), 0);

    for i in 0..KICKS_PER_SERIES {
        client.kick(&bob, &((i + 1) % 5), &1);
    }
    client.settle_series(&bob);
    assert_eq!(client.get_duel(&1).unwrap().status, DuelStatus::Completed as u32);
    assert_eq!(token_client.balance(&alice) + token_client.balance(&bob), 200_000_000);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // Cancel unaccepted duel #2
    let alice_before = token_client.balance(&alice);
    client.create_duel(&alice, &stake, &0, &alice_sess);
    for _ in 0..KICKS_PER_SERIES {
        client.kick(&alice, &2, &0);
    }
    client.settle_series(&alice);
    assert_eq!(client.try_cancel_duel(&bob, &2), Err(Ok(Error::Unauthorized)));
    client.cancel_duel(&alice, &2);
    assert_eq!(token_client.balance(&alice), alice_before);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // Challenger forfeits duel #3 -> creator wins 2x stake
    let duel3 = client.create_duel(&alice, &stake, &0, &alice_sess);
    for _ in 0..KICKS_PER_SERIES {
        client.kick(&alice, &0, &0);
    }
    client.settle_series(&alice);
    client.accept_duel(&bob, &duel3.duel_id, &bob_sess);
    client.forfeit_series(&bob);
    assert_eq!(client.get_duel(&duel3.duel_id).unwrap().winner, Some(alice));
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_friendly_zero_xlm_duel_auto_settles_inline_for_both_players() {
    let env = Env::default();
    let (client, contract_id, token_client, _sac) = setup_game(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    let duel = client.create_duel(&alice, &0, &1, &alice);
    for i in 0..4 {
        assert!(!client.kick(&alice, &(i % 5), &0).auto_settled);
    }
    let alice_5th = client.kick(&alice, &4, &1);
    assert!(alice_5th.auto_settled);
    assert_eq!(alice_5th.duel_status, DuelStatus::WaitingChallenger as u32);

    client.accept_duel(&bob, &duel.duel_id, &bob);
    for i in 0..4 {
        assert!(!client.kick(&bob, &((i + 1) % 5), &0).auto_settled);
    }
    let bob_5th = client.kick(&bob, &0, &0);
    assert!(bob_5th.auto_settled);
    assert_eq!(bob_5th.duel_status, DuelStatus::Completed as u32);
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
    assert_eq!(
        client.try_cancel_duel(&alice, &duel.duel_id),
        Err(Ok(Error::DuelNotCancellable))
    );

    for k in 0..KICKS_PER_SERIES {
        client.kick(&alice, &(k % 5), &0);
    }
    client.settle_series(&alice);

    client.accept_duel(&bob, &duel.duel_id, &bob);
    assert_eq!(
        client.try_accept_duel(&carol, &duel.duel_id, &carol),
        Err(Ok(Error::DuelNotOpen))
    );
    assert_eq!(
        client.try_cancel_duel(&alice, &duel.duel_id),
        Err(Ok(Error::DuelNotCancellable))
    );

    for k in 0..KICKS_PER_SERIES {
        client.kick(&bob, &(k % 5), &0);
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
    client.kick(&alice, &0, &1);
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

    for round in 0..10u32 {
        let d = client.create_duel(&alice, &10_000_000, &(round % 2), &alice);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&alice, &((round + k) % 5), &(k % 2));
        }
        client.settle_series(&alice);

        client.accept_duel(&bob, &d.duel_id, &bob);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&bob, &((round + k + 1) % 5), &((k + 1) % 2));
        }
        client.settle_series(&bob);

        assert_eq!(token_client.balance(&alice) + token_client.balance(&bob), 400_000_000);
        assert_eq!(client.get_global_state().duel_escrow, 0);
        assert_accounting_invariant(&client, &token_client, &contract_id);
    }
    assert_eq!(client.get_global_state().total_duels, 10);
}

#[test]
fn test_typed_events_emitted_across_game_and_duel_operations() {
    let env = Env::default();
    let (client, contract_id, _token, token_sac) = setup_game(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    token_sac.mint(&alice, &100_000_000);
    token_sac.mint(&bob, &100_000_000);

    client.seed_pot(&alice, &10_000_000);
    assert_eq!(env.events().all().filter_by_contract(&contract_id).events().len(), 1);

    client.start_series(&alice, &false, &1, &alice);
    assert_eq!(env.events().all().filter_by_contract(&contract_id).events().len(), 1);

    for k in 0..4 {
        client.kick(&alice, &(k % 5), &0);
        assert_eq!(env.events().all().filter_by_contract(&contract_id).events().len(), 1);
    }
    client.kick(&alice, &4, &0);
    assert_eq!(env.events().all().filter_by_contract(&contract_id).events().len(), 2);

    let d = client.create_duel(&alice, &10_000_000, &0, &alice);
    assert_eq!(env.events().all().filter_by_contract(&contract_id).events().len(), 2);
    for k in 0..KICKS_PER_SERIES {
        client.kick(&alice, &(k % 5), &0);
    }
    client.settle_series(&alice);
    assert_eq!(env.events().all().filter_by_contract(&contract_id).events().len(), 2);

    client.accept_duel(&bob, &d.duel_id, &bob);
    assert_eq!(env.events().all().filter_by_contract(&contract_id).events().len(), 2);
    for k in 0..KICKS_PER_SERIES {
        client.kick(&bob, &(k % 5), &0);
    }
    client.settle_series(&bob);
    assert_eq!(env.events().all().filter_by_contract(&contract_id).events().len(), 2);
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
            env.storage().temporary().get_ttl(&DataKey::Series(player.clone())),
            SERIES_TTL_EXTEND
        );
        assert_eq!(
            env.storage().temporary().get_ttl(&DataKey::Duel(duel.duel_id)),
            DUEL_TTL_EXTEND
        );
    });

    env.ledger().with_mut(|li| {
        li.sequence_number = 400;
    });
    for _ in 0..KICKS_PER_SERIES {
        client.kick(&player, &2, &0);
    }

    env.as_contract(&contract_id, || {
        assert!(!env.storage().temporary().has(&DataKey::Series(player.clone())));
        assert_eq!(
            env.storage().temporary().get_ttl(&DataKey::Recap(player.clone())),
            RECAP_TTL_EXTEND
        );
        assert_eq!(
            env.storage().persistent().get_ttl(&DataKey::Career(player.clone())),
            CAREER_TTL_EXTEND
        );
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
            client.kick(player, &((round + k) % 5), &(k % 2));
        }
        client.settle_series(player);
        assert_accounting_invariant(&client, &token_client, &contract_id);
    }

    let d2 = client.create_duel(&p1, &25_000_000, &1, &s1);
    for k in 0..KICKS_PER_SERIES {
        client.kick(&p1, &(k % 5), &1);
    }
    client.settle_series(&p1);
    client.accept_duel(&p2, &d2.duel_id, &s2);
    for k in 0..KICKS_PER_SERIES {
        client.kick(&p2, &((k + 2) % 5), &0);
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
        client.try_accept_duel(&player, &999, &session),
        Err(Ok(Error::DuelNotFound))
    );
    assert_eq!(
        client.try_kick(&player, &0, &0),
        Err(Ok(Error::NoActiveSeries))
    );

    client.start_series(&player, &false, &0, &session);
    // 0..=4 are valid 5-zone aims; 5 must fail!
    assert_eq!(client.try_kick(&player, &5, &0), Err(Ok(Error::InvalidAim)));
    assert_eq!(client.try_kick(&player, &0, &2), Err(Ok(Error::InvalidPower)));
}

#[test]
fn test_keeper_duel_commit_reveal_full_lifecycle_and_tamper_rejection() {
    let env = Env::default();
    let (client, contract_id, token_client, sac) = setup_game(&env);
    let shooter = Address::generate(&env);
    let keeper = Address::generate(&env);
    sac.mint(&shooter, &100_000_000);
    sac.mint(&keeper, &100_000_000);

    let aims = Vec::from_array(&env, [0u32, 2, 3, 1, 4]);
    let powers = Vec::from_array(&env, [0u32, 0, 0, 0, 0]);
    let salt = Bytes::from_array(&env, &[7u8; 16]);
    let commit_hash = compute_keeper_duel_commit(&env, &aims, &powers, &salt).unwrap();

    // 1. Shooter creates staked Commit-Reveal Keeper Duel (2 XLM)
    let kduel = client.create_keeper_duel(&shooter, &20_000_000, &commit_hash);
    assert_eq!(kduel.kduel_id, 1);
    assert_eq!(kduel.status, KeeperDuelStatus::WaitingKeeper as u32);
    assert_eq!(client.get_open_keeper_duels().len(), 1);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // Guardrails: self-accept and invalid dives must fail
    let bad_dives = Vec::from_array(&env, [0u32, 1, 2]);
    assert_eq!(
        client.try_accept_keeper_duel(&shooter, &1, &Vec::from_array(&env, [0u32, 1, 2, 3, 4])),
        Err(Ok(Error::CannotSelfDuel))
    );
    assert_eq!(
        client.try_accept_keeper_duel(&keeper, &1, &bad_dives),
        Err(Ok(Error::InvalidKeeperDives))
    );
    assert_eq!(
        client.try_accept_keeper_duel(&keeper, &1, &Vec::from_array(&env, [0u32, 1, 2, 3, 9])),
        Err(Ok(Error::InvalidKeeperDives))
    );

    // 2. Keeper accepts and chooses 5 dives (matching exact zones on kicks 1 & 2 -> guarantees >=2 saves -> Keeper wins!)
    let keeper_dives = Vec::from_array(&env, [0u32, 2, 4, 3, 0]);
    let accepted = client.accept_keeper_duel(&keeper, &1, &keeper_dives);
    assert_eq!(accepted.status, KeeperDuelStatus::WaitingReveal as u32);
    assert_eq!(client.get_open_keeper_duels().len(), 0);
    assert_eq!(client.get_global_state().duel_escrow, 40_000_000);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // 3. Tampered reveal (changing aim 0 so shooter tries to dodge keeper's dive!) MUST fail!
    let cheated_aims = Vec::from_array(&env, [4u32, 2, 3, 1, 4]);
    assert_eq!(
        client.try_reveal_keeper_duel(&shooter, &1, &cheated_aims, &powers, &salt),
        Err(Ok(Error::InvalidCommitReveal))
    );
    // Wrong caller MUST fail
    assert_eq!(
        client.try_reveal_keeper_duel(&keeper, &1, &aims, &powers, &salt),
        Err(Ok(Error::Unauthorized))
    );

    // 4. Honest reveal resolves all 5 kicks deterministically and pays winner 4 XLM
    let resolved = client.reveal_keeper_duel(&shooter, &1, &aims, &powers, &salt);
    assert_eq!(resolved.status, KeeperDuelStatus::Resolved as u32);
    assert_eq!(resolved.kicks.len(), 5);
    assert!(resolved.keeper_saves >= 2, "Exact reads on kicks 1 & 2 guarantee >=2 saves");
    assert_eq!(resolved.winner, Some(keeper.clone()));
    assert_eq!(token_client.balance(&keeper), 120_000_000);
    assert_eq!(token_client.balance(&shooter), 80_000_000);
    assert_eq!(client.get_global_state().duel_escrow, 0);
    assert_ne!(client.get_career(&keeper).badges & BADGE_DUEL_CHAMP, 0);
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_keeper_duel_cancel_and_anti_griefing_reveal_timeout() {
    let env = Env::default();
    let (client, contract_id, token_client, sac) = setup_game(&env);
    let shooter = Address::generate(&env);
    let keeper = Address::generate(&env);
    sac.mint(&shooter, &100_000_000);
    sac.mint(&keeper, &100_000_000);

    let aims = Vec::from_array(&env, [0u32, 1, 2, 3, 4]);
    let powers = Vec::from_array(&env, [1u32, 1, 1, 1, 1]);
    let salt = Bytes::from_array(&env, &[9u8; 16]);
    let hash = compute_keeper_duel_commit(&env, &aims, &powers, &salt).unwrap();

    // Create and cancel while open -> full refund & lobby pruned
    let kd1 = client.create_keeper_duel(&shooter, &15_000_000, &hash);
    assert_eq!(client.get_open_keeper_duels().len(), 1);
    let cancelled = client.cancel_keeper_duel(&shooter, &kd1.kduel_id);
    assert_eq!(cancelled.status, KeeperDuelStatus::Cancelled as u32);
    assert_eq!(token_client.balance(&shooter), 100_000_000);
    assert_eq!(client.get_open_keeper_duels().len(), 0);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // Create #2, keeper accepts, shooter refuses to reveal -> timeout pays keeper 2x stake
    let kd2 = client.create_keeper_duel(&shooter, &25_000_000, &hash);
    let accepted = client.accept_keeper_duel(
        &keeper,
        &kd2.kduel_id,
        &Vec::from_array(&env, [2u32, 2, 2, 2, 2]),
    );

    // Too early -> must reject
    assert_eq!(
        client.try_claim_keeper_duel_timeout(&keeper, &kd2.kduel_id),
        Err(Ok(Error::RevealTimeoutNotReached))
    );

    // Advance past reveal deadline (keeping temporary entry alive via sequence within 48h TTL)
    env.ledger()
        .set_sequence_number(accepted.reveal_deadline_ledger + 1);
    let timed_out = client.claim_keeper_duel_timeout(&keeper, &kd2.kduel_id);
    assert_eq!(timed_out.status, KeeperDuelStatus::Resolved as u32);
    assert_eq!(timed_out.winner, Some(keeper.clone()));
    assert_eq!(token_client.balance(&keeper), 125_000_000);
    assert_eq!(token_client.balance(&shooter), 75_000_000);
    assert_eq!(client.get_global_state().duel_escrow, 0);
    assert_accounting_invariant(&client, &token_client, &contract_id);
}

#[test]
fn test_sudden_death_breaks_exact_1v1_ties_and_preserves_accounting() {
    let env = Env::default();
    let (client, contract_id, token_client, sac) = setup_game(&env);
    let p1 = Address::generate(&env);
    let p2 = Address::generate(&env);
    let s1 = Address::generate(&env);
    let s2 = Address::generate(&env);
    sac.mint(&p1, &500_000_000);
    sac.mint(&p2, &500_000_000);

    let mut sudden_death_triggered = 0u32;

    for i in 0..24u32 {
        let duel = client.create_duel(&p1, &10_000_000, &0, &s1);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&p1, &((i + k) % 5), &0);
        }
        client.settle_series(&p1);

        client.accept_duel(&p2, &duel.duel_id, &s2);
        for k in 0..KICKS_PER_SERIES {
            client.kick(&p2, &((i + k) % 5), &0);
        }
        client.settle_series(&p2);

        let done = client.get_duel(&duel.duel_id).unwrap();
        assert_eq!(done.status, DuelStatus::Completed as u32);
        if done.creator_goals == done.challenger_goals
            && done.creator_score == done.challenger_score
        {
            assert!(
                done.sudden_death_rounds >= 1,
                "Exact 5-kick tie must trigger Sudden Death rounds"
            );
            sudden_death_triggered += 1;
        }
        assert_accounting_invariant(&client, &token_client, &contract_id);
    }

    assert!(
        sudden_death_triggered >= 1,
        "At least one exact 1v1 tie across 24 duels should trigger Sudden Death"
    );
    assert_eq!(client.get_global_state().duel_escrow, 0);
}

#[test]
fn test_season_rollover_hall_of_fame_and_champion_payout() {
    let env = Env::default();
    let (client, contract_id, token_client, sac) = setup_game(&env);
    let sponsor = Address::generate(&env);
    let alice = Address::generate(&env);
    let session = Address::generate(&env);
    sac.mint(&sponsor, &200_000_000);

    // Seed 15 XLM into community prize pot
    client.seed_pot(&sponsor, &150_000_000);

    let s1 = client.get_season_info();
    assert_eq!(s1.season_id, 1);
    assert_eq!(client.get_hall_of_fame().len(), 0);

    // Cannot close season early
    assert_eq!(
        client.try_advance_season(&sponsor),
        Err(Ok(Error::SeasonNotEnded))
    );

    // Alice sets nickname & plays a series to top Season #1 Top 5
    client.set_nickname(&alice, &String::from_str(&env, "LaSele10"));
    client.start_series(&alice, &false, &1, &session);
    for k in 0..KICKS_PER_SERIES {
        client.kick(&alice, &(k % 5), &0);
    }
    assert_eq!(client.get_season_info().series_count, 1);
    assert_eq!(client.get_leaderboard().len(), 1);

    // Advance past 7-day season end and roll over into Season #2
    env.ledger()
        .set_sequence_number(s1.ends_ledger + 1);
    let champ = client.advance_season(&sponsor);
    assert_eq!(champ.season_id, 1);
    assert_eq!(champ.champion, alice);
    assert_eq!(champ.nickname, String::from_str(&env, "LaSele10"));
    // 20% of 15 XLM = 3.00 XLM awarded to Season #1 Champion!
    assert_eq!(champ.prize_awarded, 30_000_000);
    assert_eq!(token_client.balance(&alice), 30_000_000);
    assert_eq!(client.get_global_state().prize_pot, 120_000_000);

    // Hall of Fame records Season #1, Leaderboard resets for Season #2!
    assert_eq!(client.get_hall_of_fame().len(), 1);
    assert_eq!(client.get_leaderboard().len(), 0);
    assert_eq!(client.get_season_info().season_id, 2);
    assert_eq!(
        client.get_season_info().ends_ledger,
        s1.ends_ledger + 1 + SEASON_DURATION_LEDGERS
    );
    assert_accounting_invariant(&client, &token_client, &contract_id);
}
