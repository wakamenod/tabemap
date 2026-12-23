/**
 * supabase/migrations/ のスキーマに対応する型。
 *
 * 手書きだが、`supabase gen types typescript` の出力と同じ形にしてあるので、
 * 後から生成したファイルに置き換えられる。スキーマを変えたらここも直すこと。
 * 権限（GRANT / RLS）や rating の範囲（1〜5）は型には表れない。
 *
 * Row: 読み取った行 / Insert: 追加時（既定値がある列は省略可） / Update: 変更時
 */
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      restaurants: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          address: string | null;
          lat: number | null;
          lng: number | null;
          google_place_id: string | null;
          overture_id: string | null;
          rating: number | null;
          comment: string | null;
          visited_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          address?: string | null;
          lat?: number | null;
          lng?: number | null;
          google_place_id?: string | null;
          overture_id?: string | null;
          rating?: number | null;
          comment?: string | null;
          visited_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          address?: string | null;
          lat?: number | null;
          lng?: number | null;
          google_place_id?: string | null;
          overture_id?: string | null;
          rating?: number | null;
          comment?: string | null;
          visited_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      restaurant_photos: {
        Row: {
          id: string;
          restaurant_id: string;
          r2_key: string | null;
          r2_thumb_key: string | null;
          width: number | null;
          height: number | null;
          sort_order: number;
        };
        Insert: {
          id?: string;
          restaurant_id: string;
          r2_key?: string | null;
          r2_thumb_key?: string | null;
          width?: number | null;
          height?: number | null;
          sort_order?: number;
        };
        Update: {
          id?: string;
          restaurant_id?: string;
          r2_key?: string | null;
          r2_thumb_key?: string | null;
          width?: number | null;
          height?: number | null;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'restaurant_photos_restaurant_id_fkey';
            columns: ['restaurant_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id'];
          },
        ];
      };
      saved_links: {
        Row: {
          id: string;
          user_id: string;
          restaurant_id: string | null;
          url: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          restaurant_id?: string | null;
          url: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          restaurant_id?: string | null;
          url?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'saved_links_restaurant_fkey';
            columns: ['restaurant_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'restaurants';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      // ログイン済みのときだけ呼べる。近い順にするなら near_lat と near_lng を両方送る。
      search_places: {
        Args: { q: string; near_lat?: number; near_lng?: number; lim?: number };
        Returns: { id: string; name: string; address: string; lat: number; lng: number }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
