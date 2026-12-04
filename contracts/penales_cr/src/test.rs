use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _, Temporary as _},
        Address as _, Ledger as _,
    },
    token, Address, Env, Vec,
};

use crate::{
    engine::{compute_payout, evaluate_shot, pick_tactical_keeper_dive},
    ttl::{
        DataKey, CAREER_TTL_EXTEND, DUEL_TTL_EXTEND, INSTANCE_TTL_EXTEND, KICKS_PER_SERIES,
        RECAP_TTL_EXTEND, SERIES_TTL_EXTEND, SESSION_KEY_TTL_LEDGERS,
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

    // Payout math
    assert_eq!(compute_payout(2, true, 10_000_000, 100_000_000), 0);
    assert_eq!(compute_payout(3, true, 10_000_000, 100_000_000), 10_000_000);
    assert_eq!(compute_payout(4, true, 10_000_000, 100_000_000), 15_000_000);
    assert_eq!(compute_payout(5, true, 10_000_000, 100_000_000), 50_000_000);
    assert_eq!(compute_payout(5, true, 10_000_000, 12_000_000), 12_000_000);
}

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

    // Kick #5 auto-settles atomically in the exact same transaction!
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

    // Advance ledger past explicit `session_expires_ledger` -> SessionExpired!
    env.ledger().with_mut(|li| {
        li.sequence_number = 700 + SESSION_KEY_TTL_LEDGERS + 1;
    });
    assert_eq!(
        client.try_kick(&player, &1, &0),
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

    // Alice kicks 5 times -> staked duel defers settle to deterministic `settle_series()` (zero PRNG footprint risk!)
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
    // Bob cannot cancel Alice's duel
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

    token_sac.mint(&sponsor, &200_000_000);
    token_sac.mint(&p1, &500_000_000);
    token_sac.mint(&p2, &500_000_000);

    client.seed_pot(&sponsor, &150_000_000);
    assert_accounting_invariant(&client, &token_client, &contract_id);

    // Run 8 consecutive prize-pot series across both difficulties + interleaved forfeits
    for round in 0..8u32 {
        let player = if round % 2 == 0 { &p1 } else { &p2 };
        let sess = if round % 2 == 0 { &s1 } else { &s2 };
        let diff = round % 2;

        client.start_series(player, &true, &diff, sess);
        assert_accounting_invariant(&client, &token_client, &contract_id);

        if round == 3 {
            // Forfeit mid-match: entry remains safely in prize_pot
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

    // Interleave a staked duel + creator forfeit + full duel while pot is active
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
        client.try_accept_duel(&player, &999, &session),
        Err(Ok(Error::DuelNotFound))
    );
    assert_eq!(
        client.try_kick(&player, &0, &0),
        Err(Ok(Error::NoActiveSeries))
    );
}
