// 帳簿、訪問先、提案画面で同じ手がかりを使う。
export function discoveries(ids) {
  const has = (...keys) => keys.some(key => ids.includes('info_' + key));
  const fishing = has('fishing_confirmed', 'rods_fact', 'grandson_time', 'friend_invites', 'photos_fact');
  return {
    fishing,
    coast: fishing || has('wish_sea_hint'),
    travel: has('alt_transport', 'tool_adapt')
  };
}
