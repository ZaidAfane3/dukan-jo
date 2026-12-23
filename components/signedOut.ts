/* A log out is done only when the server says so: it ended the session (2xx), or there was none left (401). Any other
   answer, or none (null), leaves the session open on the server, so nobody is told he is signed out. */
export const sessionOver = (r: { status: number } | null | undefined): boolean => !!r && ((r.status >= 200 && r.status < 300) || r.status === 401);
