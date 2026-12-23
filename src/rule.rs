//! Transition rules for the cellular automaton.

use crate::error::{validate_usize, AlaError, AlaResult};

/// Number of Moore neighborhood cells (including the cell itself).
pub const NEIGHBORHOOD_SIZE: usize = 9;

/// A synchronous cellular automaton rule.
///
/// The rule is total: every 9-tuple of states maps to exactly one state.
/// It is stored as a lookup table indexed by the base-`states` number of
/// the neighborhood tuple. This is the simplest total representation and
/// is sufficient because the rule is fixed for an entire experiment.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Rule {
    pub states: usize,
    pub radius: usize,
    /// Table of size `states^NEIGHBORHOOD_SIZE`.
    pub table: Vec<u8>,
}

impl Rule {
    /// Build a rule from a table whose entries are already in range.
    pub fn from_table(states: usize, table: Vec<u8>) -> AlaResult<Self> {
        validate_usize(states, 256, "states")?;
        if states == 0 {
            return Err(AlaError::InvalidParameter {
                field: "states",
                reason: String::from("must be at least 2"),
            });
        }
        let expected = states.pow(NEIGHBORHOOD_SIZE as u32);
        if table.len() != expected {
            return Err(AlaError::InvalidRule {
                row: table.len(),
                reason: format!("table must have {expected} entries, got {}", table.len()),
            });
        }
        for (i, &entry) in table.iter().enumerate() {
            if entry as usize >= states {
                return Err(AlaError::InvalidRule {
                    row: i,
                    reason: format!("entry {} is out of range for {states} states", entry),
                });
            }
        }
        Ok(Self {
            states,
            radius: 1,
            table,
        })
    }

    /// Apply the rule to a 9-element neighborhood.
    pub fn apply(&self, neighborhood: &[u8]) -> u8 {
        debug_assert_eq!(neighborhood.len(), NEIGHBORHOOD_SIZE);
        let mut idx = 0usize;
        for &state in neighborhood {
            idx = idx * self.states + state as usize;
        }
        self.table[idx]
    }

    /// Equality of rules up to table content.
    pub fn is_equal(&self, other: &Rule) -> bool {
        self.states == other.states && self.table == other.table
    }
}

/// The majority rule on the Moore neighborhood: the next state is the
/// majority value among the 9 cells.
pub fn majority_rule(states: usize) -> AlaResult<Rule> {
    if states == 0 || states > 256 {
        return Err(AlaError::InvalidParameter {
            field: "states",
            reason: String::from("must be in 1..=256"),
        });
    }
    let mut table = vec![0u8; states.pow(NEIGHBORHOOD_SIZE as u32)];
    for (idx, _) in (0..states.pow(NEIGHBORHOOD_SIZE as u32)).enumerate() {
        // Decode the base-`states` digits.
        let mut digits = Vec::with_capacity(NEIGHBORHOOD_SIZE);
        let mut n = idx;
        for _ in 0..NEIGHBORHOOD_SIZE {
            digits.push(n % states);
            n /= states;
        }
        // Majority vote.
        let mut counts = vec![0usize; states];
        for &d in &digits {
            counts[d] += 1;
        }
        let mut majority = 0usize;
        let mut max_count = 0usize;
        for (v, &c) in counts.iter().enumerate() {
            if c > max_count {
                max_count = c;
                majority = v;
            }
        }
        table[idx] = majority as u8;
    }
    Rule::from_table(states, table)
}

/// The parity rule over F_2: the next state is the XOR of the neighborhood.
/// This is the rule used in the paper's environment-copy counterexample.
pub fn parity_rule() -> AlaResult<Rule> {
    let table = (0..512)
        .map(|idx| {
            let mut bits = 0usize;
            let mut n = idx;
            for _ in 0..NEIGHBORHOOD_SIZE {
                bits += n & 1;
                n >>= 1;
            }
            (bits % 2) as u8
        })
        .collect();
    Rule::from_table(2, table)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn majority_rule_is_total() {
        let rule = majority_rule(3).unwrap();
        assert_eq!(rule.table.len(), 3usize.pow(9));
        // All-zero neighborhood votes 0.
        assert_eq!(rule.apply(&[0u8; 9]), 0);
        // All-one neighborhood votes 1.
        assert_eq!(rule.apply(&[1u8; 9]), 1);
        // Five 2s and four 0s: 2 wins by count (majority of 9 is 5).
        let mut nb = [0u8; 9];
        nb[..5].fill(2);
        assert_eq!(rule.apply(&nb), 2);
    }

    #[test]
    fn parity_rule_counts_live_neighbors() {
        let rule = parity_rule().unwrap();
        assert_eq!(rule.states, 2);
        assert_eq!(rule.apply(&[1, 0, 0, 0, 1, 0, 0, 0, 1]), 1);
        assert_eq!(rule.apply(&[1; 9]), 1);
        assert_eq!(rule.apply(&[0; 9]), 0);
    }

    #[test]
    fn invalid_table_size_is_rejected() {
        let rule = Rule::from_table(2, vec![0; 8]).unwrap_err();
        assert!(rule.to_string().contains("must have"));
    }

    #[test]
    fn out_of_range_entry_is_rejected() {
        let rule = Rule::from_table(2, vec![0; 2usize.pow(9)]).unwrap();
        let mut bad = rule.table.clone();
        bad[0] = 5;
        let err = Rule::from_table(2, bad).unwrap_err();
        assert!(err.to_string().contains("out of range"));
    }

    #[test]
    fn zero_states_is_rejected() {
        assert!(Rule::from_table(0, vec![0]).is_err());
    }
}
