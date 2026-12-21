//! Rebuild with rustc --edition=2021 --crate-type=cdylib --target wasm32-unknown-unknown -C opt-level=3 -C panic=abort -C strip=symbols fit.rs -o fit.wasm
//! No host imports. The browser owns writes to the fixed exchange area between calls.
use std::sync::atomic::{AtomicU32, Ordering::Relaxed};
const CAP: usize = 4096;
static BLOCK: [AtomicU32; CAP] = [const { AtomicU32::new(0) }; CAP];

#[no_mangle]
pub extern "C" fn block() -> *const AtomicU32 { BLOCK.as_ptr() }

// Low 16 bits = minutes, next 3 bits = exactly one skill. Invalid values never match.
pub fn eligible(word: u32, skills: u32, limit: u32) -> bool {
    let skill = word >> 16;
    let minutes = word & 65535;
    matches!(skill, 1 | 2 | 4) && skill & skills != 0 && skills <= 7
        && limit <= 10080 && minutes > 0 && minutes <= limit
}

#[no_mangle]
pub extern "C" fn filter(count: u32, skills: u32, limit: u32) -> i32 {
    let Some(slice) = BLOCK.get(..count as usize) else { return -1 };
    let mut found = 0;
    for item in slice {
        let yes = eligible(item.load(Relaxed), skills, limit) as u32;
        item.store(yes, Relaxed);
        found += yes;
    }
    found as i32
}
