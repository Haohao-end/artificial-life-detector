//! Error types for the artificial life detector.

use std::fmt;

/// The single error type used throughout the crate.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AlaError {
    /// A simulation parameter is out of the accepted range.
    InvalidParameter { field: &'static str, reason: String },
    /// A world index is out of bounds.
    IndexOutOfBounds {
        x: usize,
        y: usize,
        width: usize,
        height: usize,
    },
    /// The rule table has an invalid entry.
    InvalidRule { row: usize, reason: String },
    /// An experiment or evidence computation failed.
    ExperimentFailed { step: &'static str, reason: String },
}

impl fmt::Display for AlaError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AlaError::InvalidParameter { field, reason } => {
                write!(f, "invalid parameter `{field}`: {reason}")
            }
            AlaError::IndexOutOfBounds {
                x,
                y,
                width,
                height,
            } => {
                write!(
                    f,
                    "cell index ({x}, {y}) out of bounds for world {width}x{height}"
                )
            }
            AlaError::InvalidRule { row, reason } => {
                write!(f, "rule table row {row}: {reason}")
            }
            AlaError::ExperimentFailed { step, reason } => {
                write!(f, "experiment step `{step}` failed: {reason}")
            }
        }
    }
}

impl std::error::Error for AlaError {}

/// Result type alias for operations in this crate.
pub type AlaResult<T> = Result<T, AlaError>;

/// Validate that a value is within `[min, max]` inclusive.
pub fn validate_range(value: i64, min: i64, max: i64, field: &'static str) -> AlaResult<()> {
    if !(min..=max).contains(&value) {
        return Err(AlaError::InvalidParameter {
            field,
            reason: format!("must be in {min}..={max}"),
        });
    }
    Ok(())
}

/// Validate that a usize value fits within a 32-bit signed bound.
pub fn validate_usize(value: usize, max: usize, field: &'static str) -> AlaResult<()> {
    if value > max {
        return Err(AlaError::InvalidParameter {
            field,
            reason: format!("must be at most {max}"),
        });
    }
    Ok(())
}
