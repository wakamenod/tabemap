/** 保存したリンク 1 件 */
export type SavedLink = {
  id: string;
  /** null は、まだお店になっていないリンク（あとで登録） */
  restaurantId: string | null;
  url: string;
  /** ISO 8601 の日時 */
  createdAt: string;
};
