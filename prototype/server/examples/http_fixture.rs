// Build the same service under a separate name so Windows can keep the
// developer's regular build4real.exe running during integration checks.
#![forbid(unsafe_code)]
include!("../src/service.rs");
