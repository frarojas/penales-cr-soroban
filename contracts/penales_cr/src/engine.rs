use crate::types::{Aim, ShotOutcome, ShotPower};

/// Resolves a single penalty kick given the shooter's choice and PRNG draws.
///
/// Rules:
/// - `Placed`: Accurate shot that never hits the post.
///   - If the keeper dives to the exact same zone -> `Saved` (0 pts).
///   - Otherwise -> `Goal` (100 pts, or 120 pts for a Center "Panenka" chip, + 25 * prior_streak).
/// - `Power`: High-velocity strike into the upper corner.
///   - If the keeper dives elsewhere -> 85% `Goal` (160 pts + 25 * prior_streak), 15% `Post` (crossbar).
///   - If the keeper guesses the corner -> 40% `Goal` (beats the keeper's hands!), 60% `Saved`.
pub fn evaluate_shot(
    aim: Aim,
    power: ShotPower,
    keeper_dive: Aim,
    roll_pct: u32,
    prior_streak: u32,
) -> (ShotOutcome, u32, u32) {
    let same_zone = (aim as u32) == (keeper_dive as u32);
    let streak_bonus = prior_streak.saturating_mul(25);

    match power {
        ShotPower::Placed => {
            if same_zone {
                (ShotOutcome::Saved, 0, 0)
            } else {
                let base: u32 = if aim == Aim::Center { 120 } else { 100 };
                (
                    ShotOutcome::Goal,
                    base.saturating_add(streak_bonus),
                    prior_streak.saturating_add(1),
                )
            }
        }
        ShotPower::Power => {
            if same_zone {
                if roll_pct <= 40 {
                    (
                        ShotOutcome::Goal,
                        160u32.saturating_add(streak_bonus),
                        prior_streak.saturating_add(1),
                    )
                } else {
                    (ShotOutcome::Saved, 0, 0)
                }
            } else if roll_pct <= 85 {
                (
                    ShotOutcome::Goal,
                    160u32.saturating_add(streak_bonus),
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
