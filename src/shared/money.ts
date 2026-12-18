// MONEY RULES (every real shop follows the same ones):
//  1. Money is a WHOLE number. Never 2500.5. Computers cannot add decimals exactly (0.1 + 0.2 = 0.30000000000000004).
//  2. Our prices are whole naira. Payment gateways count in KOBO (1 naira = 100 kobo), also whole numbers.
//  3. We convert in ONE place (here), so nobody multiplies by 100 by hand and gets it wrong.
export function nairaToKobo(naira: number): number {
  if (!Number.isInteger(naira) || naira < 0) {
    throw new Error(`Money must be a whole number of naira, got ${naira}`); // a bug in OUR code, so a plain Error
  }
  return naira * 100;
}
