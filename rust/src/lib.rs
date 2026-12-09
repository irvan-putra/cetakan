//! A small crate, so the Rust workflow has something real to build, test and cover.
//!
//! It holds the greeting the demo page and the server show, in one place, so the three
//! do not drift apart, and it is the shape to start from: a library, its unit tests, and
//! no dependencies.

/// The line this crate stands for, in one place so a unit test can check it.
pub fn line() -> &'static str {
    "cetakan: Rust, built with cargo"
}

/// The same greeting the demo page and the server show.
///
/// A missing, empty or blank name greets nobody: `Hello.`
pub fn greet(name: Option<&str>) -> String {
    match name.map(str::trim) {
        Some(name) if !name.is_empty() => format!("Hello, {name}."),
        _ => "Hello.".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn line_names_the_template() {
        assert!(line().starts_with("cetakan:"));
    }

    #[test]
    fn line_names_the_language() {
        assert_eq!(line(), "cetakan: Rust, built with cargo");
    }

    #[test]
    fn greet_uses_the_name() {
        assert_eq!(greet(Some("Ani")), "Hello, Ani.");
    }

    #[test]
    fn greet_trims_the_name() {
        assert_eq!(greet(Some("  Ani  ")), "Hello, Ani.");
    }

    #[test]
    fn greet_without_a_name_greets_nobody() {
        assert_eq!(greet(None), "Hello.");
        assert_eq!(greet(Some("")), "Hello.");
        assert_eq!(greet(Some("   ")), "Hello.");
    }
}
