export const schema = { ring: 'bool', chain: 'bool', warp: 'bool', paid: 'u8' };
export function step(p) {
  const f = p.feats;
  if (f.ring && !(f.paid & 1)) {
    spawn({player:p.player, medal:{name:'ring', step:1}});
    f.paid |= 1;
  }
  if (f.chain && !(f.paid & 2)) {
    spawn({player:p.player, medal:{name:'chain', step:1}});
    f.paid |= 2;
  }
  if (f.warp && !(f.paid & 4)) {
    spawn({player:p.player, medal:{name:'warp', step:1}});
    f.paid |= 4;
  }
}
