const effects = Object.freeze({
  stop_offer: "This removes the offer and permanently deletes its requests, messages and outcomes for both members.",
  close_referral: "This permanently deletes this request, its messages and outcomes for both members.",
  forget_memory: "This removes your matching profile, saved skills and evidence notes, schedules and alert history. It also deletes requests you made as a job seeker and their conversations for both members. Your referral offers and requests made to those offers remain; stop offers or close requests separately.",
});

export function removalConfirmation(label, operation) {
  return `${label}? ${effects[operation] || "This action cannot be undone."}`;
}
