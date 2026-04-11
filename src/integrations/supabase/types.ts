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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      affiliate_clicks: {
        Row: {
          created_at: string
          id: string
          ip_hash: string | null
          referrer_id: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          ip_hash?: string | null
          referrer_id: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ip_hash?: string | null
          referrer_id?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      affiliate_commissions: {
        Row: {
          commission_amount: number
          commission_rate: number
          created_at: string
          eligible_date: string
          id: string
          referred_user_id: string
          referrer_id: string
          status: string
          transaction_amount: number
          transaction_description: string | null
        }
        Insert: {
          commission_amount?: number
          commission_rate?: number
          created_at?: string
          eligible_date: string
          id?: string
          referred_user_id: string
          referrer_id: string
          status?: string
          transaction_amount?: number
          transaction_description?: string | null
        }
        Update: {
          commission_amount?: number
          commission_rate?: number
          created_at?: string
          eligible_date?: string
          id?: string
          referred_user_id?: string
          referrer_id?: string
          status?: string
          transaction_amount?: number
          transaction_description?: string | null
        }
        Relationships: []
      }
      affiliate_payouts: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          paid_at: string | null
          period_month: string
          referrer_id: string
          status: string
        }
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          period_month: string
          referrer_id: string
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          period_month?: string
          referrer_id?: string
          status?: string
        }
        Relationships: []
      }
      affiliate_referrals: {
        Row: {
          created_at: string
          id: string
          referred_user_id: string
          referrer_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          referred_user_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_user_id?: string
          referrer_id?: string
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          ip_hash: string | null
          metadata: Json | null
          project_id: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          ip_hash?: string | null
          metadata?: Json | null
          project_id: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          ip_hash?: string | null
          metadata?: Json | null
          project_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      credit_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          performed_by: string | null
          project_id: string | null
          type: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          performed_by?: string | null
          project_id?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          performed_by?: string | null
          project_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_templates: {
        Row: {
          created_at: string
          html_content: string
          id: string
          subject: string
          template_name: string
          text_content: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          html_content?: string
          id?: string
          subject?: string
          template_name: string
          text_content?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          html_content?: string
          id?: string
          subject?: string
          template_name?: string
          text_content?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      generation_costs: {
        Row: {
          block_index: number | null
          call_type: string
          cost_usd: number | null
          created_at: string
          id: string
          input_tokens: number | null
          model: string
          output_tokens: number | null
          project_id: string
          raw_usage: Json | null
          response_headers: Json | null
        }
        Insert: {
          block_index?: number | null
          call_type?: string
          cost_usd?: number | null
          created_at?: string
          id?: string
          input_tokens?: number | null
          model: string
          output_tokens?: number | null
          project_id: string
          raw_usage?: Json | null
          response_headers?: Json | null
        }
        Update: {
          block_index?: number | null
          call_type?: string
          cost_usd?: number | null
          created_at?: string
          id?: string
          input_tokens?: number | null
          model?: string
          output_tokens?: number | null
          project_id?: string
          raw_usage?: Json | null
          response_headers?: Json | null
        }
        Relationships: []
      }
      generation_failures: {
        Row: {
          created_at: string
          error_summary: string
          id: string
          project_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          error_summary: string
          id?: string
          project_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          error_summary?: string
          id?: string
          project_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          address: string
          created_at: string
          full_name: string
          id: string
          phone: string
          product_name: string
          project_id: string
          status: string
        }
        Insert: {
          address: string
          created_at?: string
          full_name: string
          id?: string
          phone: string
          product_name: string
          project_id: string
          status?: string
        }
        Update: {
          address?: string
          created_at?: string
          full_name?: string
          id?: string
          phone?: string
          product_name?: string
          project_id?: string
          status?: string
        }
        Relationships: []
      }
      pricing_plans: {
        Row: {
          admin_only: boolean
          billing_period: string | null
          created_at: string
          credits: number
          dodo_product_id: string | null
          dodo_product_id_yearly: string | null
          fastspring_product_path: string | null
          fastspring_product_path_yearly: string | null
          features: Json | null
          id: string
          is_active: boolean | null
          is_popular: boolean | null
          name: string
          paddle_price_id: string | null
          paddle_price_id_yearly: string | null
          price_mad: number
          price_per_lp: number
          quota_projects: number
          sort_order: number | null
          stripe_price_id: string | null
          stripe_price_id_yearly: string | null
          updated_at: string
          whop_plan_id: string | null
          whop_plan_id_yearly: string | null
        }
        Insert: {
          admin_only?: boolean
          billing_period?: string | null
          created_at?: string
          credits: number
          dodo_product_id?: string | null
          dodo_product_id_yearly?: string | null
          fastspring_product_path?: string | null
          fastspring_product_path_yearly?: string | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          is_popular?: boolean | null
          name: string
          paddle_price_id?: string | null
          paddle_price_id_yearly?: string | null
          price_mad: number
          price_per_lp: number
          quota_projects?: number
          sort_order?: number | null
          stripe_price_id?: string | null
          stripe_price_id_yearly?: string | null
          updated_at?: string
          whop_plan_id?: string | null
          whop_plan_id_yearly?: string | null
        }
        Update: {
          admin_only?: boolean
          billing_period?: string | null
          created_at?: string
          credits?: number
          dodo_product_id?: string | null
          dodo_product_id_yearly?: string | null
          fastspring_product_path?: string | null
          fastspring_product_path_yearly?: string | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          is_popular?: boolean | null
          name?: string
          paddle_price_id?: string | null
          paddle_price_id_yearly?: string | null
          price_mad?: number
          price_per_lp?: number
          quota_projects?: number
          sort_order?: number | null
          stripe_price_id?: string | null
          stripe_price_id_yearly?: string | null
          updated_at?: string
          whop_plan_id?: string | null
          whop_plan_id_yearly?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          avatar_url: string | null
          billing_period: string
          created_at: string
          credits: number
          custom_commission_rate: number | null
          dodo_subscription_id: string | null
          email: string | null
          full_name: string | null
          generation_block_reason: string | null
          generation_blocked: boolean
          generation_cooldown_until: string | null
          id: string
          is_admin: boolean
          last_credit_refresh: string | null
          paddle_customer_id: string | null
          paddle_subscription_id: string | null
          payout_account: string | null
          payout_method: string | null
          phone: string | null
          plan: string
          pricing_model: string
          quota_projects: number
          referral_code: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          whop_membership_id: string | null
        }
        Insert: {
          address?: string | null
          avatar_url?: string | null
          billing_period?: string
          created_at?: string
          credits?: number
          custom_commission_rate?: number | null
          dodo_subscription_id?: string | null
          email?: string | null
          full_name?: string | null
          generation_block_reason?: string | null
          generation_blocked?: boolean
          generation_cooldown_until?: string | null
          id: string
          is_admin?: boolean
          last_credit_refresh?: string | null
          paddle_customer_id?: string | null
          paddle_subscription_id?: string | null
          payout_account?: string | null
          payout_method?: string | null
          phone?: string | null
          plan?: string
          pricing_model?: string
          quota_projects?: number
          referral_code?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          whop_membership_id?: string | null
        }
        Update: {
          address?: string | null
          avatar_url?: string | null
          billing_period?: string
          created_at?: string
          credits?: number
          custom_commission_rate?: number | null
          dodo_subscription_id?: string | null
          email?: string | null
          full_name?: string | null
          generation_block_reason?: string | null
          generation_blocked?: boolean
          generation_cooldown_until?: string | null
          id?: string
          is_admin?: boolean
          last_credit_refresh?: string | null
          paddle_customer_id?: string | null
          paddle_subscription_id?: string | null
          payout_account?: string | null
          payout_method?: string | null
          phone?: string | null
          plan?: string
          pricing_model?: string
          quota_projects?: number
          referral_code?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          whop_membership_id?: string | null
        }
        Relationships: []
      }
      projects: {
        Row: {
          brand_color: string | null
          created_at: string
          currency: string
          description: string
          generated_images: Json | null
          generation_flow: string | null
          id: string
          image_url: string | null
          is_non_latin: boolean | null
          language: string
          name: string
          pixel_facebook: string | null
          pixel_google: string | null
          pixel_snapchat: string | null
          pixel_tiktok: string | null
          price: string
          sections: Json | null
          sheet_id: string | null
          slug: string | null
          status: string
          style_seed: Json | null
          target_country: string
          text_content: Json | null
          updated_at: string
          user_id: string
        }
        Insert: {
          brand_color?: string | null
          created_at?: string
          currency?: string
          description?: string
          generated_images?: Json | null
          generation_flow?: string | null
          id?: string
          image_url?: string | null
          is_non_latin?: boolean | null
          language?: string
          name: string
          pixel_facebook?: string | null
          pixel_google?: string | null
          pixel_snapchat?: string | null
          pixel_tiktok?: string | null
          price?: string
          sections?: Json | null
          sheet_id?: string | null
          slug?: string | null
          status?: string
          style_seed?: Json | null
          target_country?: string
          text_content?: Json | null
          updated_at?: string
          user_id: string
        }
        Update: {
          brand_color?: string | null
          created_at?: string
          currency?: string
          description?: string
          generated_images?: Json | null
          generation_flow?: string | null
          id?: string
          image_url?: string | null
          is_non_latin?: boolean | null
          language?: string
          name?: string
          pixel_facebook?: string | null
          pixel_google?: string | null
          pixel_snapchat?: string | null
          pixel_tiktok?: string | null
          price?: string
          sections?: Json | null
          sheet_id?: string | null
          slug?: string | null
          status?: string
          style_seed?: Json | null
          target_country?: string
          text_content?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      script_generation_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          error_message: string | null
          id: string
          request_hash: string
          request_payload: Json
          scripts: Json | null
          started_at: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          request_hash: string
          request_payload?: Json
          scripts?: Json | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          request_hash?: string
          request_payload?: Json
          scripts?: Json | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      site_visits: {
        Row: {
          created_at: string
          id: string
          page_path: string
          user_id: string | null
          visitor_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          page_path: string
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          page_path?: string
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          created_at: string
          id: string
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      ticket_messages: {
        Row: {
          created_at: string
          id: string
          is_admin: boolean
          message: string
          sender_id: string
          ticket_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_admin?: boolean
          message: string
          sender_id: string
          ticket_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_admin?: boolean
          message?: string
          sender_id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_credits: {
        Args: {
          p_amount: number
          p_description: string
          p_performed_by?: string
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      add_project_quota: {
        Args: {
          p_amount: number
          p_description: string
          p_performed_by?: string
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      attribute_referral: {
        Args: { p_referral_code: string; p_referred_user_id: string }
        Returns: undefined
      }
      deduct_ad_credit: {
        Args: { p_project_id?: string; p_user_id: string }
        Returns: boolean
      }
      deduct_credit: {
        Args: { p_amount?: number; p_project_id?: string; p_user_id: string }
        Returns: boolean
      }
      deduct_edit_credit:
        | { Args: { p_user_id: string }; Returns: boolean }
        | {
            Args: { p_project_id?: string; p_user_id: string }
            Returns: boolean
          }
      deduct_project_quota: {
        Args: {
          p_amount: number
          p_description?: string
          p_project_id?: string
          p_user_id: string
        }
        Returns: boolean
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      get_project_costs: {
        Args: { p_project_ids: string[] }
        Returns: {
          cost_count: number
          project_id: string
          total_cost: number
        }[]
      }
      get_referral_active_subscribers: {
        Args: { p_referrer_id: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      resolve_referral_code: { Args: { p_code: string }; Returns: string }
      save_kie_task: {
        Args: { p_block_index: number; p_project_id: string; p_task_id: string }
        Returns: undefined
      }
      update_referral_code: {
        Args: { p_new_code: string; p_user_id: string }
        Returns: boolean
      }
      update_scene_video_url: {
        Args: {
          p_project_id: string
          p_scene_index: number
          p_video_url: string
        }
        Returns: number
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
