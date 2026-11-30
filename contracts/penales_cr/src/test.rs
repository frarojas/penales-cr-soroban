use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _, Temporary as _},
        Address as _, Ledger as _,
    },
    token, Address, Env,
};

use crate::{
    engine::{compute_payout, evaluate_shot},
    ttl::{
        DataKey, CAREER_TTL_EXTEND, INSTANCE_TTL_EXTEND, KICKS_PER_SERIES, RECAP_TTL_EXTEND,
        SERIES_TTL_EXTEND,
    },
    types::{Aim, Error, ShotOutcome, ShotPower},
    PenalesCrContract, PenalesCrContractClient,
};

fn setup_game<'a>(env: &'a Env) -> (PenalesCrContractClient<'a>, Address, token::Client<'a>, token::StellarAssetClient<'a>) {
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

#[test]
fn test_shot_physics_and_payout_math() {
    // Placed center Panenka when keeper dives left -> 120 pts, streak 1
    let (outcome, pts, streak) = evaluate_shot(Aim::Center, ShotPower::Placed, Aim::Left, 50, 0);
    assert_eq!(outcome, ShotOutcome::Goal);
    assert_eq!(pts, 120);
    assert_eq!(streak, 1);

    // Placed shot saved when keeper guesses right
    let (outcome2, pts2, streak2) = evaluate_shot(Aim::Right, ShotPower::Placed, Aim::Right, 10, 2);
    assert_eq!(outcome2, ShotOutcome::Saved);
    assert_eq!(pts2, 0);
    assert_eq!(streak2, 0);

    // Power shot beats keeper's hands when roll <= 40, carrying streak bonus
    let (outcome3, pts3, streak3) = evaluate_shot(Aim::Left, ShotPower::Power, Aim::Left, 35, 2);
    assert_eq!(outcome3, ShotOutcome::Goal);
    assert_eq!(pts3, 160 + 50);
    assert_eq!(streak3, 3);

    // Power shot hits crossbar when keeper dives wrong way and roll > 85
    let (outcome4, pts4, streak4) = evaluate_shot(Aim::Left, ShotPower::Power, Aim::Right, 92, 1);
    assert_eq!(outcome4, ShotOutcome::Post);
    assert_eq!(pts4, 0);
    assert_eq!(streak4, 0);

    // Payout math caps safely at available pot
    assert_eq!(compute_payout(2, true, 10_000_000, 100_000_000), 0);
    assert_eq!(compute_payout(3, true, 10_000_000, 100_000_000), 10_000_000);
    assert_eq!(compute_payout(4, true, 10_000_000, 100_000_000), 15_000_000);
    assert_eq!(compute_payout(5, true, 10_000_000, 100_000_000), 50_000_000);
    assert_eq!(compute_payout(5, true, 10_000_000, 12_000_000), 12_000_000);
}

#[test]
fn test_free_play_full_series_and_leaderboard() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let player_a = Address::generate(&env);
    let player_b = Address::generate(&env);

    let series = client.start_series(&player_a, &false);
    assert_eq!(series.kicks_taken, 0);
    assert!(!series.with_pot);

    // Cannot settle before taking all 5 kicks
    let premature = client.try_settle_series(&player_a);
    assert_eq!(premature, Err(Ok(Error::SeriesIncomplete)));

    for i in 0..KICKS_PER_SERIES {
        let rec = client.kick(&player_a, &(i % 3), &(i % 2));
        assert_eq!(rec.kick_number, i + 1);
    }

    // 6th kick is rejected
    let extra = client.try_kick(&player_a, &0, &0);
    assert_eq!(extra, Err(Ok(Error::SeriesAlreadyComplete)));

    let summary_a = client.settle_series(&player_a);
    assert_eq!(summary_a.payout, 0);
    assert_eq!(summary_a.career.series_played, 1);
    assert!(client.get_active_series(&player_a).is_none());
    assert!(client.get_last_recap(&player_a).is_some());

    // Second player plays a series too so leaderboard orders both players
    client.start_series(&player_b, &false);
    for i in 0..KICKS_PER_SERIES {
        client.kick(&player_b, &((i + 1) % 3), &0);
    }
    client.settle_series(&player_b);

    let board = client.get_leaderboard();
    assert_eq!(board.len(), 2);
    assert!(board.get(0).unwrap().best_score >= board.get(1).unwrap().best_score);
}

#[test]
fn test_prize_pot_seeding_and_settlement() {
    let env = Env::default();
    let (client, contract_id, token_client, token_sac) = setup_game(&env);

    let sponsor = Address::generate(&env);
    let player = Address::generate(&env);

    token_sac.mint(&sponsor, &100_000_000); // 10 XLM
    token_sac.mint(&player, &50_000_000); // 5 XLM

    let pot = client.seed_pot(&sponsor, &100_000_000);
    assert_eq!(pot, 100_000_000);
    assert_eq!(token_client.balance(&contract_id), 100_000_000);

    // Start a Prize-Pot shootout (charges 1 XLM upfront)
    client.start_series(&player, &true);
    assert_eq!(token_client.balance(&player), 40_000_000);
    assert_eq!(client.get_global_state().prize_pot, 110_000_000);

    for _ in 0..KICKS_PER_SERIES {
        client.kick(&player, &1, &1);
    }

    let summary = client.settle_series(&player);
    let expected_balance = 40_000_000 + summary.payout;
    assert_eq!(token_client.balance(&player), expected_balance);
    assert_eq!(
        token_client.balance(&contract_id),
        client.get_global_state().prize_pot
    );
}

#[test]
fn test_tiered_ttl_extensions_and_temporary_vs_persistent_lifetimes() {
    let env = Env::default();
    let (client, contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);

    // Start series at ledger 100
    env.ledger().with_mut(|li| {
        li.sequence_number = 100;
    });
    client.start_series(&player, &false);

    let series_ttl_initial = env.as_contract(&contract_id, || {
        let instance_ttl = env.storage().instance().get_ttl();
        let temp_ttl = env
            .storage()
            .temporary()
            .get_ttl(&DataKey::Series(player.clone()));
        // Above INSTANCE_TTL_THRESHOLD, extend_ttl is a fee-saving no-op (518,400 - 100 = 518,300)
        assert_eq!(instance_ttl, INSTANCE_TTL_EXTEND - 100);
        assert_eq!(temp_ttl, SERIES_TTL_EXTEND);
        temp_ttl
    });

    // Advance 20,000 ledgers (~1.15 days) so remaining temporary TTL drops below SERIES_TTL_THRESHOLD (17,280),
    // then take a kick and verify `kick()` extends the temporary TTL back up to SERIES_TTL_EXTEND!
    env.ledger().with_mut(|li| {
        li.sequence_number = 20_100;
    });

    let ttl_before_kick = env.as_contract(&contract_id, || {
        env.storage()
            .temporary()
            .get_ttl(&DataKey::Series(player.clone()))
    });
    assert!(ttl_before_kick < series_ttl_initial);

    client.kick(&player, &0, &0);

    let ttl_after_kick = env.as_contract(&contract_id, || {
        env.storage()
            .temporary()
            .get_ttl(&DataKey::Series(player.clone()))
    });
    assert_eq!(ttl_after_kick, SERIES_TTL_EXTEND);

    // Complete remaining 4 kicks and settle
    for _ in 1..KICKS_PER_SERIES {
        client.kick(&player, &2, &0);
    }
    client.settle_series(&player);

    // Verify ActiveSeries was removed, LastRecap has ~24h temporary TTL,
    // and PlayerCareer has ~120d persistent TTL (>> temporary TTLs).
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
fn test_forfeit_and_validation_errors() {
    let env = Env::default();
    let (client, _contract_id, _token, _sac) = setup_game(&env);
    let player = Address::generate(&env);

    assert_eq!(
        client.try_kick(&player, &0, &0),
        Err(Ok(Error::NoActiveSeries))
    );

    client.start_series(&player, &false);
    assert_eq!(
        client.try_start_series(&player, &false),
        Err(Ok(Error::ActiveSeriesExists))
    );
    assert_eq!(
        client.try_kick(&player, &9, &0),
        Err(Ok(Error::InvalidAim))
    );
    assert_eq!(
        client.try_kick(&player, &0, &5),
        Err(Ok(Error::InvalidPower))
    );

    client.forfeit_series(&player);
    assert!(client.get_active_series(&player).is_none());

    // Can immediately start a new series after forfeiting
    let restarted = client.start_series(&player, &false);
    assert_eq!(restarted.kicks_taken, 0);
}
