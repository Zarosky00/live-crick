export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      coin_transactions: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          reference_id: string | null
          type: Database["public"]["Enums"]["coin_transaction_type"]
          user_id: string
        }
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          reference_id?: string | null
          type: Database["public"]["Enums"]["coin_transaction_type"]
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          reference_id?: string | null
          type?: Database["public"]["Enums"]["coin_transaction_type"]
          user_id?: string
        }
        Relationships: []
      }
      markets: {
        Row: {
          created_at: string
          id: string
          innings: number | null
          locks_at: string
          market_type: Database["public"]["Enums"]["market_type"]
          match_id: string
          option_a_label: string
          option_b_label: string
          over_number: number | null
          pool_a: number
          pool_b: number
          question: string
          settled_at: string | null
          status: Database["public"]["Enums"]["market_status"]
          threshold: number | null
          winning_option: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          innings?: number | null
          locks_at: string
          market_type: Database["public"]["Enums"]["market_type"]
          match_id: string
          option_a_label: string
          option_b_label: string
          over_number?: number | null
          pool_a?: number
          pool_b?: number
          question: string
          settled_at?: string | null
          status?: Database["public"]["Enums"]["market_status"]
          threshold?: number | null
          winning_option?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          innings?: number | null
          locks_at?: string
          market_type?: Database["public"]["Enums"]["market_type"]
          match_id?: string
          option_a_label?: string
          option_b_label?: string
          over_number?: number | null
          pool_a?: number
          pool_b?: number
          question?: string
          settled_at?: string | null
          status?: Database["public"]["Enums"]["market_status"]
          threshold?: number | null
          winning_option?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "markets_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          external_match_id: string | null
          format: string
          id: string
          score_json: Json
          series_name: string
          source: string
          starts_at: string
          status: Database["public"]["Enums"]["match_status"]
          team_a: string
          team_b: string
          updated_at: string
          venue: string | null
        }
        Insert: {
          external_match_id?: string | null
          format: string
          id?: string
          score_json?: Json
          series_name: string
          source?: string
          starts_at: string
          status?: Database["public"]["Enums"]["match_status"]
          team_a: string
          team_b: string
          updated_at?: string
          venue?: string | null
        }
        Update: {
          external_match_id?: string | null
          format?: string
          id?: string
          score_json?: Json
          series_name?: string
          source?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["match_status"]
          team_a?: string
          team_b?: string
          updated_at?: string
          venue?: string | null
        }
        Relationships: []
      }
      predictions: {
        Row: {
          created_at: string
          id: string
          market_id: string
          payout: number
          selected_option: string
          settled_at: string | null
          stake: number
          status: Database["public"]["Enums"]["prediction_status"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          market_id: string
          payout?: number
          selected_option: string
          settled_at?: string | null
          stake: number
          status?: Database["public"]["Enums"]["prediction_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          market_id?: string
          payout?: number
          selected_option?: string
          settled_at?: string | null
          stake?: number
          status?: Database["public"]["Enums"]["prediction_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "predictions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "markets"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          id: string
          is_disabled: boolean
          role: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          id: string
          is_disabled?: boolean
          role?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          id?: string
          is_disabled?: boolean
          role?: string
          username?: string
        }
        Relationships: []
      }
      player_effects: {
        Row: {
          block_rewards: boolean
          hold_winnings: boolean
          lag_ms: number
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          block_rewards?: boolean
          hold_winnings?: boolean
          lag_ms?: number
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          block_rewards?: boolean
          hold_winnings?: boolean
          lag_ms?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance: number
          held_balance: number
          last_daily_claim_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          held_balance?: number
          last_daily_claim_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          held_balance?: number
          last_daily_claim_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_leaderboard: {
        Row: {
          avatar_url: string | null
          balance: number | null
          current_streak: number | null
          losses: number | null
          rank: number | null
          total_predictions: number | null
          user_id: string | null
          username: string | null
          win_rate: number | null
          wins: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_adjust_balance: {
        Args: { p_amount: number; p_note?: string; p_user_id: string }
        Returns: Json
      }
      admin_create_market: {
        Args: {
          p_house_liquidity?: number
          p_locks_at: string
          p_match_id: string
          p_option_a: string
          p_option_b: string
          p_question: string
        }
        Returns: string
      }
      admin_daily_rewards: {
        Args: { p_action: string; p_amount?: number; p_user_id?: string }
        Returns: Json
      }
      admin_dashboard: { Args: never; Returns: Json }
      admin_get_settings: { Args: never; Returns: Json }
      admin_list_players: {
        Args: never
        Returns: {
          balance: number
          block_rewards: boolean
          created_at: string
          held_balance: number
          hold_winnings: boolean
          in_play: number
          is_disabled: boolean
          lag_ms: number
          last_daily_claim_at: string
          losses: number
          pending_predictions: number
          role: string
          total_predictions: number
          user_id: string
          username: string
          wins: number
        }[]
      }
      admin_release_winnings: { Args: { p_user_id: string }; Returns: Json }
      admin_set_player_effects: {
        Args: {
          p_block_rewards: boolean
          p_hold_winnings: boolean
          p_lag_ms: number
          p_user_id: string
        }
        Returns: undefined
      }
      admin_provision_account: {
        Args: {
          p_created_by?: string
          p_role: string
          p_starting_balance: number
          p_user_id: string
          p_username: string
        }
        Returns: Json
      }
      admin_recent_predictions: {
        Args: { p_limit?: number }
        Returns: {
          created_at: string
          id: string
          match_label: string
          option_label: string
          payout: number
          question: string
          stake: number
          status: Database["public"]["Enums"]["prediction_status"]
          user_id: string
          username: string
        }[]
      }
      admin_recent_transactions: {
        Args: { p_limit?: number }
        Returns: {
          amount: number
          balance_after: number
          created_at: string
          id: string
          note: string
          type: Database["public"]["Enums"]["coin_transaction_type"]
          username: string
        }[]
      }
      admin_set_account_flags: {
        Args: { p_is_disabled: boolean; p_role: string; p_user_id: string }
        Returns: undefined
      }
      admin_set_cricket_api_key: { Args: { p_key: string }; Returns: undefined }
      admin_set_market_status: {
        Args: { p_market_id: string; p_status: string }
        Returns: undefined
      }
      admin_settle_market: {
        Args: { p_market_id: string; p_winning_option: string }
        Returns: Json
      }
      admin_trigger_sync: { Args: never; Returns: undefined }
      admin_update_settings: {
        Args: {
          p_real_data_enabled: boolean
          p_sim_enabled: boolean
          p_sync_interval_minutes: number
        }
        Returns: Json
      }
      admin_void_match: { Args: { p_match_id: string }; Returns: number }
      claim_daily_coins: { Args: never; Returns: Json }
      place_prediction: {
        Args: { p_market_id: string; p_option: string; p_stake: number }
        Returns: Json
      }
      settle_market: {
        Args: { p_market_id: string; p_winning_option: string }
        Returns: Json
      }
    }
    Enums: {
      coin_transaction_type:
        | "signup_bonus"
        | "daily_claim"
        | "bet_stake"
        | "bet_win"
        | "bet_refund"
        | "admin_adjustment"
      market_status: "open" | "locked" | "settled" | "void"
      market_type:
        | "match_winner"
        | "over_runs"
        | "over_wicket"
        | "over_boundary"
        | "innings_total"
        | "custom"
      match_status: "upcoming" | "live" | "completed"
      prediction_status: "pending" | "won" | "lost" | "refunded"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      coin_transaction_type: [
        "signup_bonus",
        "daily_claim",
        "bet_stake",
        "bet_win",
        "bet_refund",
        "admin_adjustment",
      ],
      market_status: ["open", "locked", "settled", "void"],
      market_type: [
        "match_winner",
        "over_runs",
        "over_wicket",
        "over_boundary",
        "innings_total",
        "custom",
      ],
      match_status: ["upcoming", "live", "completed"],
      prediction_status: ["pending", "won", "lost", "refunded"],
    },
  },
} as const
