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
      api_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          scopes: string[]
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          revoked_at?: string | null
          scopes?: string[]
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          scopes?: string[]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_public_links: {
        Row: {
          assistant_id: string
          created_at: string
          enabled: boolean
          token: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_id: string
          created_at?: string
          enabled?: boolean
          token?: string
          workspace_id: string
        }
        Update: {
          assistant_id?: string
          created_at?: string
          enabled?: boolean
          token?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_public_links_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: true
            referencedRelation: "assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistant_public_links_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      assistants: {
        Row: {
          avatar_url: string | null
          avoid_topics: string
          boundaries: string
          created_at: string
          created_by: string | null
          default_language: string
          description: string
          escalation_rules: string
          fallback_behavior: string
          id: string
          industry: string
          max_tokens: number
          memory_turns: number
          model: string
          name: string
          purpose: string
          response_length: string
          retrieval_enabled: boolean
          status: string
          supported_languages: string[]
          system_instructions: string
          temperature: number
          tone: string
          updated_at: string
          welcome_message: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          avoid_topics?: string
          boundaries?: string
          created_at?: string
          created_by?: string | null
          default_language?: string
          description?: string
          escalation_rules?: string
          fallback_behavior?: string
          id?: string
          industry?: string
          max_tokens?: number
          memory_turns?: number
          model?: string
          name: string
          purpose?: string
          response_length?: string
          retrieval_enabled?: boolean
          status?: string
          supported_languages?: string[]
          system_instructions?: string
          temperature?: number
          tone?: string
          updated_at?: string
          welcome_message?: string
          workspace_id: string
        }
        Update: {
          avatar_url?: string | null
          avoid_topics?: string
          boundaries?: string
          created_at?: string
          created_by?: string | null
          default_language?: string
          description?: string
          escalation_rules?: string
          fallback_behavior?: string
          id?: string
          industry?: string
          max_tokens?: number
          memory_turns?: number
          model?: string
          name?: string
          purpose?: string
          response_length?: string
          retrieval_enabled?: boolean
          status?: string
          supported_languages?: string[]
          system_instructions?: string
          temperature?: number
          tone?: string
          updated_at?: string
          welcome_message?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistants_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          assistant_id: string
          channel: string
          created_at: string
          created_by: string | null
          device_id: string | null
          ended_at: string | null
          id: string
          is_demo: boolean
          session_key: string | null
          started_at: string
          title: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_id: string
          channel?: string
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          ended_at?: string | null
          id?: string
          is_demo?: boolean
          session_key?: string | null
          started_at?: string
          title?: string
          workspace_id: string
        }
        Update: {
          assistant_id?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          ended_at?: string | null
          id?: string
          is_demo?: boolean
          session_key?: string | null
          started_at?: string
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_rate_limits: {
        Row: {
          key_hash: string
          request_count: number
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          key_hash: string
          request_count?: number
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          key_hash?: string
          request_count?: number
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      devices: {
        Row: {
          assistant_id: string | null
          configuration: NonNullable<Json>
          connection_status: string
          created_at: string
          credential_hash: string | null
          device_type: string
          device_uid: string
          id: string
          last_activity_at: string | null
          name: string
          revoked_at: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_id?: string | null
          configuration?: NonNullable<Json>
          connection_status?: string
          created_at?: string
          credential_hash?: string | null
          device_type: string
          device_uid: string
          id?: string
          last_activity_at?: string | null
          name: string
          revoked_at?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          assistant_id?: string | null
          configuration?: NonNullable<Json>
          connection_status?: string
          created_at?: string
          credential_hash?: string | null
          device_type?: string
          device_uid?: string
          id?: string
          last_activity_at?: string | null
          name?: string
          revoked_at?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "devices_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "devices_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          comment: string | null
          conversation_id: string
          created_at: string
          created_by: string | null
          id: string
          message_id: string
          rating: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          conversation_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          message_id: string
          rating: number
          workspace_id: string
        }
        Update: {
          comment?: string | null
          conversation_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          message_id?: string
          rating?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_chunks: {
        Row: {
          assistant_id: string
          chunk_index: number
          content: string
          created_at: string
          embedding: string | null
          id: string
          source_id: string
          version: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_id: string
          chunk_index: number
          content: string
          created_at?: string
          embedding?: string | null
          id?: string
          source_id: string
          version?: number
          workspace_id: string
        }
        Update: {
          assistant_id?: string
          chunk_index?: number
          content?: string
          created_at?: string
          embedding?: string | null
          id?: string
          source_id?: string
          version?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_chunks_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "knowledge_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_chunks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_sources: {
        Row: {
          activated_at: string | null
          active_chunk_count: number
          active_version: number
          assistant_id: string
          content: string
          created_at: string
          error_message: string | null
          guest_visible: boolean
          id: string
          latest_job: number
          metadata: NonNullable<Json>
          name: string
          original_url: string | null
          pending_content: string | null
          pending_name: string | null
          source_type: string
          status: string
          storage_path: string | null
          update_error: string | null
          update_status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          active_chunk_count?: number
          active_version?: number
          assistant_id: string
          content?: string
          created_at?: string
          error_message?: string | null
          guest_visible?: boolean
          id?: string
          latest_job?: number
          metadata?: NonNullable<Json>
          name: string
          original_url?: string | null
          pending_content?: string | null
          pending_name?: string | null
          source_type: string
          status?: string
          storage_path?: string | null
          update_error?: string | null
          update_status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          activated_at?: string | null
          active_chunk_count?: number
          active_version?: number
          assistant_id?: string
          content?: string
          created_at?: string
          error_message?: string | null
          guest_visible?: boolean
          id?: string
          latest_job?: number
          metadata?: NonNullable<Json>
          name?: string
          original_url?: string | null
          pending_content?: string | null
          pending_name?: string | null
          source_type?: string
          status?: string
          storage_path?: string | null
          update_error?: string | null
          update_status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_sources_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_sources_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          assistant_id: string
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_unanswered: boolean
          response_time_ms: number | null
          role: string
          sources: NonNullable<Json>
          token_usage: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_id: string
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          is_unanswered?: boolean
          response_time_ms?: number | null
          role: string
          sources?: NonNullable<Json>
          token_usage?: number
          workspace_id: string
        }
        Update: {
          assistant_id?: string
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_unanswered?: boolean
          response_time_ms?: number | null
          role?: string
          sources?: NonNullable<Json>
          token_usage?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          id: string
          preferred_language: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id: string
          preferred_language?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id?: string
          preferred_language?: string
          updated_at?: string
        }
        Relationships: []
      }
      usage_events: {
        Row: {
          assistant_id: string | null
          conversation_id: string | null
          created_at: string
          estimated_cost: number
          event_type: string
          id: string
          metadata: NonNullable<Json>
          response_time_ms: number | null
          tokens: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_id?: string | null
          conversation_id?: string | null
          created_at?: string
          estimated_cost?: number
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          response_time_ms?: number | null
          tokens?: number
          workspace_id: string
        }
        Update: {
          assistant_id?: string | null
          conversation_id?: string | null
          created_at?: string
          estimated_cost?: number
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          response_time_ms?: number | null
          tokens?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_events_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usage_events_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usage_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          created_by: string | null
          data_retention_days: number
          id: string
          industry: string
          is_demo: boolean
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data_retention_days?: number
          id?: string
          industry?: string
          is_demo?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data_retention_days?: number
          id?: string
          industry?: string
          is_demo?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_knowledge_version: {
        Args: {
          p_content: string
          p_expected_chunks: number
          p_job: number
          p_name?: string
          p_source_id: string
        }
        Returns: boolean
      }
      begin_knowledge_job: {
        Args: { p_content?: string; p_name?: string; p_source_id: string }
        Returns: number
      }
      consume_demo_rate_limit: {
        Args: {
          p_key_hash: string
          p_limit?: number
          p_window_seconds?: number
        }
        Returns: boolean
      }
      fail_knowledge_job: {
        Args: { p_error: string; p_job: number; p_source_id: string }
        Returns: undefined
      }
      get_customer_assistant: {
        Args: { p_token: string }
        Returns: {
          id: string
          name: string
          welcome_message: string
        }[]
      }
      is_workspace_creator: {
        Args: { _workspace_id: string }
        Returns: boolean
      }
      is_workspace_member: { Args: { _workspace_id: string }; Returns: boolean }
      is_workspace_owner: { Args: { _workspace_id: string }; Returns: boolean }
      match_guest_knowledge_chunks: {
        Args: {
          p_assistant_id: string
          p_match_count?: number
          p_query_embedding: string
        }
        Returns: {
          content: string
          id: string
          similarity: number
          source_id: string
          source_name: string
        }[]
      }
      match_knowledge_chunks: {
        Args: {
          p_assistant_id: string
          p_match_count?: number
          p_query_embedding: string
        }
        Returns: {
          content: string
          id: string
          similarity: number
          source_id: string
          source_name: string
        }[]
      }
      stage_knowledge_chunks: {
        Args: { p_chunks: Json; p_job: number; p_source_id: string }
        Returns: boolean
      }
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
