use soroban_sdk::Vec;

use crate::types::{Aim, Difficulty, KickRecord, ShotOutcome, ShotPower};

/// Tactical goalkeeper dive selector that studies the shooter's prior kicks in the current series:
///
/// - If the shooter repeated the same zone on the last 2 kicks in a row:
///   - `Mejenga`: 52% chance the keeper reads that exact corner (otherwise uniform among the other 2).
///   - `Keylor`: 70% chance the keeper reads that exact corner!
/// - In `Keylor` mode, even repeating the immediately previous corner once gives Keylor a 46% read chance.
/// - Otherwise uniform 33.3% dive across Left / Center / Right.
pub fn pick_tactical_keeper_dive(
    prior_kicks: &Vec<KickRecord>,
    difficulty: Difficulty,
    read_roll_pct: u32,
    fallback_zone: u32,
) -> Aim {
    let len = prior_kicks.len();
    if len >= 2 {
        let last = prior_kicks.get(len - 1).unwrap().aim;
        let prev = prior_kicks.get(len - 2).unwrap().aim;
        if last == prev {
            let read_threshold = match difficulty {
                Difficulty::Mejenga => 52,
                Difficulty::Keylor => 70,
            };
            if read_roll_pct <= read_threshold {
                return Aim::from_u32(last).unwrap_or(Aim::Center);
            }
            // Pick one of the two remaining corners deterministically from fallback_zone
            let alt = (last + 1 + (fallback_zone % 2)) % 3;
            return Aim::from_u32(alt).unwrap_or(Aim::Center);
        }
    }

    if difficulty == Difficulty::Keylor && len >= 1 {
        let last = prior_kicks.get(len - 1).unwrap().aim;
        if read_roll_pct <= 46 {
            return Aim::from_u32(last).unwrap_or(Aim::Center);
        }
        let alt = (last + 1 + (fallback_zone % 2)) % 3;
        return Aim::from_u32(alt).unwrap_or(Aim::Center);
    }

    Aim::from_u32(fallback_zone % 3).unwrap_or(Aim::Center)
}

/// Resolves a single penalty kick given the shooter's choice, difficulty, and PRNG draws.
///
/// Rules:
/// - `Mejenga` (1.0x points):
///   - `Placed`: Saved if keeper guesses exact zone; else Goal (100 pts, or 120 pts Panenka + 25*streak).
///   - `Power`: If keeper guesses -> 40% Goal (hand-breaker), 60% Saved. If keeper misses -> 85% Goal (160 pts + 25*streak), 15% Post.
/// - `Keylor` (1.5x points):
///   - `Placed`: Saved if keeper guesses exact zone; if keeper misses -> 90% Goal, 10% acrobatic fingertip save!
///   - `Power`: If keeper guesses -> 25% Goal (hand-breaker), 75% Saved. If keeper misses -> 82% Goal, 18% Post.
pub fn evaluate_shot(
    aim: Aim,
    power: ShotPower,
    keeper_dive: Aim,
    difficulty: Difficulty,
    roll_pct: u32,
    prior_streak: u32,
) -> (ShotOutcome, u32, u32) {
    let same_zone = (aim as u32) == (keeper_dive as u32);
    let streak_bonus = prior_streak.saturating_mul(25);

    let apply_multiplier = |raw_pts: u32| -> u32 {
        match difficulty {
            Difficulty::Mejenga => raw_pts,
            Difficulty::Keylor => raw_pts.saturating_mul(3) / 2,
        }
    };

    match power {
        ShotPower::Placed => {
            if same_zone {
                (ShotOutcome::Saved, 0, 0)
            } else if difficulty == Difficulty::Keylor && roll_pct > 90 {
                // Acrobatic fingertip save in Keylor mode!
                (ShotOutcome::Saved, 0, 0)
            } else {
                let base: u32 = if aim == Aim::Center { 120 } else { 100 };
                (
                    ShotOutcome::Goal,
                    apply_multiplier(base.saturating_add(streak_bonus)),
                    prior_streak.saturating_add(1),
                )
            }
        }
        ShotPower::Power => {
            let hand_break_pct = match difficulty {
                Difficulty::Mejenga => 40,
                Difficulty::Keylor => 25,
            };
            let on_target_pct = match difficulty {
                Difficulty::Mejenga => 85,
                Difficulty::Keylor => 82,
            };

            if same_zone {
                if roll_pct <= hand_break_pct {
                    (
                        ShotOutcome::Goal,
                        apply_multiplier(160u32.saturating_add(streak_bonus)),
                        prior_streak.saturating_add(1),
                    )
                } else {
                    (ShotOutcome::Saved, 0, 0)
                }
            } else if roll_pct <= on_target_pct {
                (
                    ShotOutcome::Goal,
                    apply_multiplier(160u32.saturating_add(streak_bonus)),
                    prior_streak.saturating_add(1),
                )
            } else {
                (ShotOutcome::Post, 0, 0)
            }
        }
    }
}

/// Computes the XLM prize payout (in stroops) for a settled Prize-Pot shootout,
/// safely capped at the available `prize_pot` balance.
///
/// - 0..=2 goals: 0 payout (entry remains in the community pot)
/// - 3 goals (Bronze win): 1.0x entry_paid
/// - 4 goals (Silver win): 1.5x entry_paid
/// - 5 goals (Gold Perfect 5/5): max(2.5x entry_paid, 50% of prize_pot), capped at prize_pot
pub fn compute_payout(goals: u32, with_pot: bool, entry_paid: i128, prize_pot: i128) -> i128 {
    if !with_pot || entry_paid <= 0 || prize_pot <= 0 || goals < 3 {
        return 0;
    }

    let target = match goals {
        3 => entry_paid,
        4 => entry_paid.saturating_mul(3) / 2,
        _ => {
            let two_half = entry_paid.saturating_mul(5) / 2;
            let half_pot = prize_pot / 2;
            if half_pot > two_half {
                half_pot
            } else {
                two_half
            }
        }
    };

    if target > prize_pot {
        prize_pot
    } else {
        target
    }
}
