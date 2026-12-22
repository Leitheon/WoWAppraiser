// Forever has no realms. Each region has one auction house per ruleset and faction.
// "set" is Umbral Market's letter for the ruleset, "houses" are Blizzard's auction house ids.
export const REGIONS = { us: 'Americas', eu: 'Europe' };
export const REALMS = {
  pve:   { label: 'PvE',          set: 'B', houses: { alliance: 111, horde: 114, neutral: 117 } },
  pvp:   { label: 'PvP',          set: 'A', houses: { alliance: 110, horde: 113, neutral: 116 } },
  rp:    { label: 'Roleplay',     set: 'D', houses: { alliance: 119, horde: 120, neutral: 121 } },
  rppvp: { label: 'Roleplay PvP', set: 'E', houses: { alliance: 123, horde: 124, neutral: 125 } },
};
// Share of the sale price the auction house keeps.
export const FACTIONS = {
  alliance: { label: 'Alliance',   cut: 0.05 },
  horde:    { label: 'Horde',      cut: 0.05 },
  neutral:  { label: 'Neutral',    cut: 0.15 },
};
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const validMarket = (m) => has(REGIONS, m?.region) && has(REALMS, m?.realm) && has(FACTIONS, m?.faction);
