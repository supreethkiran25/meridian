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
      admin_users: {
        Row: {
          granted_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          role?: string
          user_id: string
        }
        Update: {
          granted_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      budget_categories: {
        Row: {
          accent_hex: string
          id: string
          monthly_limit: number
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accent_hex?: string
          id: string
          monthly_limit: number
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accent_hex?: string
          id?: string
          monthly_limit?: number
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      categorization_rules: {
        Row: {
          category: string
          created_at: string
          enabled: boolean
          id: string
          match_field: string
          name: string
          pattern: string
          priority: number
          subcategory: string | null
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          enabled?: boolean
          id: string
          match_field: string
          name: string
          pattern: string
          priority?: number
          subcategory?: string | null
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          enabled?: boolean
          id?: string
          match_field?: string
          name?: string
          pattern?: string
          priority?: number
          subcategory?: string | null
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: []
      }
      corporate_actions: {
        Row: {
          action_date: string
          action_type: string
          cash_per_share: number
          created_at: string
          id: string
          notes: string | null
          ratio_den: number
          ratio_num: number
          symbol: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_date: string
          action_type: string
          cash_per_share?: number
          created_at?: string
          id: string
          notes?: string | null
          ratio_den?: number
          ratio_num: number
          symbol: string
          user_id: string
        }
        Update: {
          action_date?: string
          action_type?: string
          cash_per_share?: number
          created_at?: string
          id?: string
          notes?: string | null
          ratio_den?: number
          ratio_num?: number
          symbol?: string
          user_id?: string
        }
        Relationships: []
      }
      financial_accounts: {
        Row: {
          account_type: string
          apr: number | null
          balance: number
          credit_limit: number | null
          due_day: number | null
          emi_amount: number | null
          id: string
          institution: string
          is_archived: boolean
          last_reconciled_at: string | null
          last_reconciled_balance: number | null
          mask: string
          name: string
          remaining_emis: number | null
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          account_type: string
          apr?: number | null
          balance?: number
          credit_limit?: number | null
          due_day?: number | null
          emi_amount?: number | null
          id: string
          institution?: string
          is_archived?: boolean
          last_reconciled_at?: string | null
          last_reconciled_balance?: number | null
          mask?: string
          name: string
          remaining_emis?: number | null
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          account_type?: string
          apr?: number | null
          balance?: number
          credit_limit?: number | null
          due_day?: number | null
          emi_amount?: number | null
          id?: string
          institution?: string
          is_archived?: boolean
          last_reconciled_at?: string | null
          last_reconciled_balance?: number | null
          mask?: string
          name?: string
          remaining_emis?: number | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      financial_documents: {
        Row: {
          created_at: string
          doc_category: string
          id: string
          linked_account_id: string | null
          mime_type: string
          sha256_checksum: string
          size_bytes: number
          storage_path: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_category: string
          id: string
          linked_account_id?: string | null
          mime_type: string
          sha256_checksum: string
          size_bytes: number
          storage_path: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          doc_category?: string
          id?: string
          linked_account_id?: string | null
          mime_type?: string
          sha256_checksum?: string
          size_bytes?: number
          storage_path?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_documents_linked_account_id_fkey"
            columns: ["linked_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_goals: {
        Row: {
          current_amount: number
          id: string
          linked_account_id: string | null
          monthly_contribution: number
          target_amount: number
          target_date: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          current_amount?: number
          id: string
          linked_account_id?: string | null
          monthly_contribution?: number
          target_amount: number
          target_date: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          current_amount?: number
          id?: string
          linked_account_id?: string | null
          monthly_contribution?: number
          target_amount?: number
          target_date?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_goals_linked_account_id_fkey"
            columns: ["linked_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_profiles: {
        Row: {
          dependents_count: number
          essential_monthly_expenses: number
          existing_savings: number
          id: string
          income_frequency: string
          income_stability: string
          monthly_expected_income: number
          onboarding_completed: boolean
          preferred_currency: string
          primary_income_type: string
          profile_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dependents_count?: number
          essential_monthly_expenses?: number
          existing_savings?: number
          id: string
          income_frequency?: string
          income_stability?: string
          monthly_expected_income?: number
          onboarding_completed?: boolean
          preferred_currency?: string
          primary_income_type: string
          profile_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          dependents_count?: number
          essential_monthly_expenses?: number
          existing_savings?: number
          id?: string
          income_frequency?: string
          income_stability?: string
          monthly_expected_income?: number
          onboarding_completed?: boolean
          preferred_currency?: string
          primary_income_type?: string
          profile_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      financial_workspaces: {
        Row: {
          created_at: string
          currency: string
          id: string
          kind: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          id: string
          kind: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          kind?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      holdings: {
        Row: {
          account_id: string | null
          asset_class: string
          avg_cost: number
          id: string
          name: string
          scheme_code: string | null
          sector: string
          shares: number
          symbol: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          asset_class: string
          avg_cost: number
          id: string
          name: string
          scheme_code?: string | null
          sector?: string
          shares: number
          symbol: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          asset_class?: string
          avg_cost?: number
          id?: string
          name?: string
          scheme_code?: string | null
          sector?: string
          shares?: number
          symbol?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "holdings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_deliveries: {
        Row: {
          body: string
          channel: string
          delivered_at: string
          id: string
          kind: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel: string
          delivered_at?: string
          id: string
          kind: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          channel?: string
          delivered_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          bill_reminders: boolean
          browser_push_enabled: boolean
          budget_warnings: boolean
          price_alerts: boolean
          quiet_hours_end: number | null
          quiet_hours_start: number | null
          sync_alerts: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bill_reminders?: boolean
          browser_push_enabled?: boolean
          budget_warnings?: boolean
          price_alerts?: boolean
          quiet_hours_end?: number | null
          quiet_hours_start?: number | null
          sync_alerts?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          bill_reminders?: boolean
          browser_push_enabled?: boolean
          budget_warnings?: boolean
          price_alerts?: boolean
          quiet_hours_end?: number | null
          quiet_hours_start?: number | null
          sync_alerts?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      price_alerts: {
        Row: {
          active: boolean
          condition: string
          id: string
          last_triggered_at: string | null
          symbol: string
          threshold: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          condition: string
          id: string
          last_triggered_at?: string | null
          symbol: string
          threshold: number
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          condition?: string
          id?: string
          last_triggered_at?: string | null
          symbol?: string
          threshold?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reconciliation_logs: {
        Row: {
          account_id: string
          adjustment_tx_id: string | null
          computed_balance: number
          discrepancy: number
          id: string
          reconciled_at: string
          statement_balance: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          adjustment_tx_id?: string | null
          computed_balance: number
          discrepancy: number
          id: string
          reconciled_at?: string
          statement_balance: number
          user_id: string
        }
        Update: {
          account_id?: string
          adjustment_tx_id?: string | null
          computed_balance?: number
          discrepancy?: number
          id?: string
          reconciled_at?: string
          statement_balance?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconciliation_logs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_bills: {
        Row: {
          account_id: string | null
          amount: number
          autopay: boolean
          cadence: string
          category: string
          due_date: string
          id: string
          last_paid_month: string | null
          notify_days_before: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          autopay?: boolean
          cadence: string
          category: string
          due_date: string
          id: string
          last_paid_month?: string | null
          notify_days_before?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          autopay?: boolean
          cadence?: string
          category?: string
          due_date?: string
          id?: string
          last_paid_month?: string | null
          notify_days_before?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_bills_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_logs: {
        Row: {
          created_at: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      sip_plans: {
        Row: {
          account_id: string | null
          active: boolean
          day_of_month: number
          fund_name: string
          id: string
          last_executed_month: string | null
          monthly_amount: number
          scheme_code: string | null
          symbol: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          active?: boolean
          day_of_month: number
          fund_name: string
          id: string
          last_executed_month?: string | null
          monthly_amount: number
          scheme_code?: string | null
          symbol: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          active?: boolean
          day_of_month?: number
          fund_name?: string
          id?: string
          last_executed_month?: string | null
          monthly_amount?: number
          scheme_code?: string | null
          symbol?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sip_plans_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          account_id: string | null
          amount: number
          auto_detected: boolean
          cadence: string
          category: string
          id: string
          merchant_name: string
          next_billing_date: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          auto_detected?: boolean
          cadence: string
          category: string
          id: string
          merchant_name: string
          next_billing_date: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          auto_detected?: boolean
          cadence?: string
          category?: string
          id?: string
          merchant_name?: string
          next_billing_date?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      trades: {
        Row: {
          account_id: string | null
          id: string
          name: string
          notes: string | null
          price: number
          shares: number
          side: string
          symbol: string
          trade_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          id: string
          name: string
          notes?: string | null
          price: number
          shares: number
          side: string
          symbol: string
          trade_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          id?: string
          name?: string
          notes?: string | null
          price?: number
          shares?: number
          side?: string
          symbol?: string
          trade_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trades_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_splits: {
        Row: {
          amount: number
          category: string
          id: string
          notes: string | null
          subcategory: string | null
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          id: string
          notes?: string | null
          subcategory?: string | null
          transaction_id: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          id?: string
          notes?: string | null
          subcategory?: string | null
          transaction_id?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          bill_id: string | null
          category: string
          external_hash: string | null
          goal_id: string | null
          id: string
          idempotency_key: string | null
          is_refund: boolean
          notes: string | null
          title: string
          to_account_id: string | null
          tx_date: string
          tx_type: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          bill_id?: string | null
          category: string
          external_hash?: string | null
          goal_id?: string | null
          id: string
          idempotency_key?: string | null
          is_refund?: boolean
          notes?: string | null
          title: string
          to_account_id?: string | null
          tx_date: string
          tx_type: string
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          account_id?: string
          amount?: number
          bill_id?: string | null
          category?: string
          external_hash?: string | null
          goal_id?: string | null
          id?: string
          idempotency_key?: string | null
          is_refund?: boolean
          notes?: string | null
          title?: string
          to_account_id?: string | null
          tx_date?: string
          tx_type?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          account_mode: string
          bill_reminder_days: number
          currency: string
          email: string
          full_name: string
          market_provider: string
          theme: string
          updated_at: string
          user_id: string
          volatility_alert_pct: number
        }
        ComputedFields: never
        Insert: {
          account_mode?: string
          bill_reminder_days?: number
          currency?: string
          email: string
          full_name?: string
          market_provider?: string
          theme?: string
          updated_at?: string
          user_id: string
          volatility_alert_pct?: number
        }
        Update: {
          account_mode?: string
          bill_reminder_days?: number
          currency?: string
          email?: string
          full_name?: string
          market_provider?: string
          theme?: string
          updated_at?: string
          user_id?: string
          volatility_alert_pct?: number
        }
        Relationships: []
      }
      virtual_buckets: {
        Row: {
          accent_hex: string
          allocated_amount: number
          category: string
          id: string
          name: string
          priority: number
          reset_policy: string
          rollover_balance: number
          spent_amount: number
          target_amount: number | null
          updated_at: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          accent_hex?: string
          allocated_amount?: number
          category: string
          id: string
          name: string
          priority?: number
          reset_policy?: string
          rollover_balance?: number
          spent_amount?: number
          target_amount?: number | null
          updated_at?: string
          user_id: string
          workspace_id?: string
        }
        Update: {
          accent_hex?: string
          allocated_amount?: number
          category?: string
          id?: string
          name?: string
          priority?: number
          reset_policy?: string
          rollover_balance?: number
          spent_amount?: number
          target_amount?: number | null
          updated_at?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
