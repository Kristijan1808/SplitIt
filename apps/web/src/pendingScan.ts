/** Slika računa snimljena izvan stranice za unos (npr. iz brzih opcija "+").
 *  Kamera se mora otvoriti izravno na dodir korisnika, pa se slika ovdje predaje stranici za unos. */
let pending: File | null = null;
export const setPendingScan = (file: File) => { pending = file; };
export const takePendingScan = (): File | null => { const f = pending; pending = null; return f; };
