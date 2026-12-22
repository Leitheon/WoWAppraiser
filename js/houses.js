// Forever has no realms. Each region has one auction house per realm type and faction.
// "set" is Umbral Market's letter for the realm type.
export const REGIONS = { us: 'Americas', eu: 'Europe' };
export const REALMS = {
  pve:   { label: 'PvE',          set: 'B' },
  pvp:   { label: 'PvP',          set: 'A' },
  rp:    { label: 'Roleplay',     set: 'D' },
  rppvp: { label: 'Roleplay PvP', set: 'E' },
};
// Share of the sale price the auction house keeps.
export const FACTIONS = {
  alliance: { label: 'Alliance',   cut: 0.05 },
  horde:    { label: 'Horde',      cut: 0.05 },
  neutral:  { label: 'Blackwater', cut: 0.15 },
};
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const validMarket = (m) => has(REGIONS, m?.region) && has(REALMS, m?.realm) && has(FACTIONS, m?.faction);
