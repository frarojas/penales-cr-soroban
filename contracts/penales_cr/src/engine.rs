use soroban_sdk::Vec;

use crate::types::{Aim, Difficulty, KickRecord, ShotOutcome, ShotPower};

/// Tactical 5-zone goalkeeper dive selector that studies the shooter's prior kicks:
///
/// Zones: 0=TopLeft, 1=BottomLeft, 2=Center (Panenka), 3=TopRight, 4=BottomRight.
/// - If the shooter repeated the exact same zone on the last 2 kicks in a row:
///   - `Mejenga`: 52% chance keeper anticipates that exact zone.
///   - `Keylor`: 70% chance keeper anticipates that exact zone!
/// - In `Keylor` mode, even repeating the immediately previous zone once gives Keylor a 42% read chance.
/// - Otherwise uniform across all 5 goal zones (`0..=4`).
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
            let alt = (last + 1 + (fallback_zone % 4)) % 5;
            return Aim::from_u32(alt).unwrap_or(Aim::Center);
        }
    }

    if difficulty == Difficulty::Keylor && len >= 1 {
        let last = prior_kicks.get(len - 1).unwrap().aim;
        if read_roll_pct <= 42 {
            return Aim::from_u32(last).unwrap_or(Aim::Center);
        }
        let alt = (last + 1 + (fallback_zone % 4)) % 5;
        return Aim::from_u32(alt).unwrap_or(Aim::Center);
    }

    Aim::from_u32(fallback_zone % 5).unwrap_or(Aim::Center)
}

/// Resolves a single 5-zone penalty kick given shooter aim, power, keeper dive, difficulty, and PRNG roll.
///
/// - **Exact zone match (`aim == keeper_dive`):**
///   - `Placed`: Saved.
///   - `Power`: 38% hand-breaker Goal in Mejenga (24% in Keylor), else Saved.
/// - **Same side, wrong height** (e.g., TopLeft shot vs BottomLeft dive):
///   - `Placed`: 22% stretching save in Mejenga (34% in Keylor), else Goal!
///   - `Power`: 14% Post/Save risk in Mejenga (22% in Keylor: <=10 Saved, >90 Post), else Goal!
/// - **Wrong side / open net:**
///   - `Placed`: Goal (100% Mejenga; 92% Goal / 8% acrobatic Keylor fingertip save).
///     Base points: Center Panenka = 125, Top corners = 115, Bottom corners = 100.
///   - `Power`: 86% Goal in Mejenga (82% in Keylor), else Post (crossbar). Base = 160.
/// - **Keylor Multiplier:** All goals scored in `Difficulty::Keylor` earn `1.5x` points!
pub fn evaluate_shot(
    aim: Aim,
    power: ShotPower,
    keeper_dive: Aim,
    difficulty: Difficulty,
    roll_pct: u32,
    prior_streak: u32,
) -> (ShotOutcome, u32, u32) {
    let exact_match = (aim as u32) == (keeper_dive as u32);
    let same_side_diff_height = !exact_match && aim.side() == keeper_dive.side();
    let streak_bonus = prior_streak.saturating_mul(25);

    let apply_multiplier = |raw_pts: u32| -> u32 {
        match difficulty {
            Difficulty::Mejenga => raw_pts,
            Difficulty::Keylor => raw_pts.saturating_mul(3) / 2,
        }
    };

    let placed_base: u32 = if aim == Aim::Center {
        125
    } else if aim.is_top_corner() {
        115
    } else {
        100
    };

    match power {
        ShotPower::Placed => {
            if exact_match {
                (ShotOutcome::Saved, 0, 0)
            } else if same_side_diff_height {
                let stretch_save_pct = match difficulty {
                    Difficulty::Mejenga => 22,
                    Difficulty::Keylor => 34,
                };
                if roll_pct <= stretch_save_pct {
                    (ShotOutcome::Saved, 0, 0)
                } else {
                    (
                        ShotOutcome::Goal,
                        apply_multiplier(placed_base.saturating_add(streak_bonus)),
                        prior_streak.saturating_add(1),
                    )
                }
            } else if difficulty == Difficulty::Keylor && roll_pct > 92 {
                // Acrobatic fingertip save by Keylor!
                (ShotOutcome::Saved, 0, 0)
            } else {
                (
                    ShotOutcome::Goal,
                    apply_multiplier(placed_base.saturating_add(streak_bonus)),
                    prior_streak.saturating_add(1),
                )
            }
        }
        ShotPower::Power => {
            if exact_match {
                let hand_break_pct = match difficulty {
                    Difficulty::Mejenga => 38,
                    Difficulty::Keylor => 24,
                };
                if roll_pct <= hand_break_pct {
                    (
                        ShotOutcome::Goal,
                        apply_multiplier(160u32.saturating_add(streak_bonus)),
                        prior_streak.saturating_add(1),
                    )
                } else {
                    (ShotOutcome::Saved, 0, 0)
                }
            } else if same_side_diff_height {
                let save_cutoff = match difficulty {
                    Difficulty::Mejenga => 10,
                    Difficulty::Keylor => 18,
                };
                let post_cutoff = match difficulty {
                    Difficulty::Mejenga => 90,
                    Difficulty::Keylor => 88,
                };
                if roll_pct <= save_cutoff {
                    (ShotOutcome::Saved, 0, 0)
                } else if roll_pct > post_cutoff {
                    (ShotOutcome::Post, 0, 0)
                } else {
                    (
                        ShotOutcome::Goal,
                        apply_multiplier(160u32.saturating_add(streak_bonus)),
                        prior_streak.saturating_add(1),
                    )
                }
            } else {
                let on_target_pct = match difficulty {
                    Difficulty::Mejenga => 86,
                    Difficulty::Keylor => 82,
                };
                if roll_pct <= on_target_pct {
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
}

/// Computes the XLM prize payout (in stroops) for a settled Prize-Pot shootout,
/// safely capped at the available `prize_pot` balance.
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
