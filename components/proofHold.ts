/* How long a just-uploaded courier proof is kept back while its Undo shows, for the server and the page (no React, no
   database): the page never offers Undo longer than the server waits. */

/** how long a just-uploaded proof waits for its page to send it (the Undo toast) before it goes to Diwan on its own,
    for a merchant who closed the page during the countdown: its hold (documents.hold_until) is this long from the
    upload, and the page keeps moving it on while its toast still counts (app/api/documents/send "hold"), since the
    countdown stops while the mouse is on the toast or the tab is hidden. A closed page stops doing so, and the proof
    goes at most this long after its page last said. */
export const HOLD_MINUTES = 2;
/** the longest a page can keep a proof back, from its upload: a toast left stopped (a tab left in the background for
    hours) doesn't keep the proof from Diwan for good; past it the page closes its toast (partnerProofs.tsx keepHeld),
    by its own clock or when the server says so */
export const HOLD_MAX_MINUTES = 2;
