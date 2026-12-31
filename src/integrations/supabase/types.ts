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
      account_addresses: {
        Row: {
          city: string
          country: string
          created_at: string
          id: string
          is_primary: boolean
          kind: string
          label: string | null
          line1: string
          line2: string | null
          postal_code: string | null
          recipient: string | null
          region: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city: string
          country: string
          created_at?: string
          id?: string
          is_primary?: boolean
          kind: string
          label?: string | null
          line1: string
          line2?: string | null
          postal_code?: string | null
          recipient?: string | null
          region?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string
          country?: string
          created_at?: string
          id?: string
          is_primary?: boolean
          kind?: string
          label?: string | null
          line1?: string
          line2?: string | null
          postal_code?: string | null
          recipient?: string | null
          region?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      account_deletion_requests: {
        Row: {
          id: string
          reason: string | null
          requested_at: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          reason?: string | null
          requested_at?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
          verified_at: string
        }
        Update: {
          id?: string
          reason?: string | null
          requested_at?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      account_notifications: {
        Row: {
          body: string
          cleared_at: string | null
          created_at: string
          id: string
          in_app: boolean
          kind: string
          link: string
          read_at: string | null
          ref: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          cleared_at?: string | null
          created_at?: string
          id?: string
          in_app?: boolean
          kind: string
          link?: string
          read_at?: string | null
          ref: string
          title: string
          user_id: string
        }
        Update: {
          body?: string
          cleared_at?: string | null
          created_at?: string
          id?: string
          in_app?: boolean
          kind?: string
          link?: string
          read_at?: string | null
          ref?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      account_otps: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          purpose: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          purpose: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          purpose?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      admin_activity_log: {
        Row: {
          action_type: string
          admin_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          admin_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_id?: string | null
          target_type: string
        }
        Update: {
          action_type?: string
          admin_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_id?: string | null
          target_type?: string
        }
        Relationships: []
      }
      admin_emails: {
        Row: {
          email: string
        }
        ComputedFields: never
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      blocked_accounts: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      blueprint_generation_runs: {
        Row: {
          ai_model: string | null
          confidence: number | null
          config_version: string | null
          created_at: string
          finished_at: string | null
          id: string
          input_hash: string | null
          outcome: string
          output_hash: string | null
          post_id: string | null
          prompt_version: string | null
          reasons: NonNullable<Json>
          requested_by: string
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_model?: string | null
          confidence?: number | null
          config_version?: string | null
          created_at?: string
          finished_at?: string | null
          id?: string
          input_hash?: string | null
          outcome?: string
          output_hash?: string | null
          post_id?: string | null
          prompt_version?: string | null
          reasons?: NonNullable<Json>
          requested_by: string
          task_id?: string | null
        }
        Update: {
          ai_model?: string | null
          confidence?: number | null
          config_version?: string | null
          created_at?: string
          finished_at?: string | null
          id?: string
          input_hash?: string | null
          outcome?: string
          output_hash?: string | null
          post_id?: string | null
          prompt_version?: string | null
          reasons?: NonNullable<Json>
          requested_by?: string
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blueprint_generation_runs_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "pending_task_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blueprint_generation_runs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      blueprint_milestones: {
        Row: {
          acceptance_criteria: NonNullable<Json>
          allocation_cents: number
          blueprint_id: string
          client_id: string
          created_at: string
          depends_on: NonNullable<Json>
          description: string
          estimated_hours: number
          evidence_requirements: NonNullable<Json>
          expected_output: string
          id: string
          revision_rounds_used: number
          sequence: number
          status: string
          target_date: string | null
          task_id: string
          title: string
          verified_at: string | null
          work_package_ids: NonNullable<Json>
          work_value: number
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          acceptance_criteria: NonNullable<Json>
          allocation_cents: number
          blueprint_id: string
          client_id: string
          created_at?: string
          depends_on?: NonNullable<Json>
          description: string
          estimated_hours: number
          evidence_requirements?: NonNullable<Json>
          expected_output: string
          id?: string
          revision_rounds_used?: number
          sequence: number
          status?: string
          target_date?: string | null
          task_id: string
          title: string
          verified_at?: string | null
          work_package_ids?: NonNullable<Json>
          work_value: number
          worker_id?: string | null
        }
        Update: {
          acceptance_criteria?: NonNullable<Json>
          allocation_cents?: number
          blueprint_id?: string
          client_id?: string
          created_at?: string
          depends_on?: NonNullable<Json>
          description?: string
          estimated_hours?: number
          evidence_requirements?: NonNullable<Json>
          expected_output?: string
          id?: string
          revision_rounds_used?: number
          sequence?: number
          status?: string
          target_date?: string | null
          task_id?: string
          title?: string
          verified_at?: string | null
          work_package_ids?: NonNullable<Json>
          work_value?: number
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blueprint_milestones_blueprint_id_fkey"
            columns: ["blueprint_id"]
            isOneToOne: false
            referencedRelation: "project_blueprints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blueprint_milestones_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      client_payment_methods: {
        Row: {
          financial_environment: string
          updated_at: string
          user_id: string
          whop_member_id: string
          whop_payment_method_id: string
        }
        ComputedFields: never
        Insert: {
          financial_environment?: string
          updated_at?: string
          user_id: string
          whop_member_id: string
          whop_payment_method_id: string
        }
        Update: {
          financial_environment?: string
          updated_at?: string
          user_id?: string
          whop_member_id?: string
          whop_payment_method_id?: string
        }
        Relationships: []
      }
      client_task_drafts: {
        Row: {
          cleared_at: string | null
          client_id: string
          configuration: NonNullable<Json>
          created_at: string
          deadline_at: string | null
          id: string
          occurrence_index: number | null
          post_id: string | null
          read_at: string | null
          schedule_id: string | null
          scheduled_at: string | null
          source_task_id: string | null
          status: string
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          cleared_at?: string | null
          client_id: string
          configuration: NonNullable<Json>
          created_at?: string
          deadline_at?: string | null
          id?: string
          occurrence_index?: number | null
          post_id?: string | null
          read_at?: string | null
          schedule_id?: string | null
          scheduled_at?: string | null
          source_task_id?: string | null
          status?: string
          task_id?: string | null
        }
        Update: {
          cleared_at?: string | null
          client_id?: string
          configuration?: NonNullable<Json>
          created_at?: string
          deadline_at?: string | null
          id?: string
          occurrence_index?: number | null
          post_id?: string | null
          read_at?: string | null
          schedule_id?: string | null
          scheduled_at?: string | null
          source_task_id?: string | null
          status?: string
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_task_drafts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "client_task_drafts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "pending_task_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_task_drafts_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "recurring_task_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_task_drafts_source_task_id_fkey"
            columns: ["source_task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_task_drafts_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      community_exclusions: {
        Row: {
          created_at: string
          created_by: string | null
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          reason: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      direct_messages: {
        Row: {
          body: string
          created_at: string
          from_staff: boolean
          id: string
          kind: string
          member_id: string
          read_at: string | null
          report_id: string | null
          sender_id: string
          sender_name: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          from_staff: boolean
          id?: string
          kind?: string
          member_id: string
          read_at?: string | null
          report_id?: string | null
          sender_id: string
          sender_name: string
        }
        Update: {
          body?: string
          created_at?: string
          from_staff?: boolean
          id?: string
          kind?: string
          member_id?: string
          read_at?: string | null
          report_id?: string | null
          sender_id?: string
          sender_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_messages_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      dispute_evidence_links: {
        Row: {
          created_at: string
          file_name: string | null
          file_path: string | null
          id: string
          party: string
          task_id: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          party: string
          task_id: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          party?: string
          task_id?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispute_evidence_links_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      dispute_resolutions: {
        Row: {
          action: string
          admin_email: string
          admin_id: string
          admin_name: string
          client_amount: number
          created_at: string
          id: string
          note: string | null
          payment_state: string
          task_id: string
          worker_amount: number
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_email: string
          admin_id: string
          admin_name: string
          client_amount: number
          created_at?: string
          id?: string
          note?: string | null
          payment_state?: string
          task_id: string
          worker_amount: number
        }
        Update: {
          action?: string
          admin_email?: string
          admin_id?: string
          admin_name?: string
          client_amount?: number
          created_at?: string
          id?: string
          note?: string | null
          payment_state?: string
          task_id?: string
          worker_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "dispute_resolutions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      dispute_settlement_events: {
        Row: {
          actor: string | null
          created_at: string
          id: string
          note: string
          provider_reference: string | null
          settlement_id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          id?: string
          note: string
          provider_reference?: string | null
          settlement_id: string
          state: string
        }
        Update: {
          actor?: string | null
          created_at?: string
          id?: string
          note?: string
          provider_reference?: string | null
          settlement_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispute_settlement_events_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "dispute_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      dispute_settlements: {
        Row: {
          approved_at: string
          approved_by: string
          client_refund: number
          credit_delta: number
          id: string
          note: string
          payment_id: string
          provider_refund_id: string | null
          refund_delta: number
          refund_id: string | null
          resolution_id: string
          settled_at: string | null
          state: string
          task_id: string
          worker_fee: number
          worker_gross: number
          worker_id: string
          worker_net: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by: string
          client_refund: number
          credit_delta: number
          id?: string
          note: string
          payment_id: string
          provider_refund_id?: string | null
          refund_delta: number
          refund_id?: string | null
          resolution_id: string
          settled_at?: string | null
          state?: string
          task_id: string
          worker_fee: number
          worker_gross: number
          worker_id: string
          worker_net: number
        }
        Update: {
          approved_at?: string
          approved_by?: string
          client_refund?: number
          credit_delta?: number
          id?: string
          note?: string
          payment_id?: string
          provider_refund_id?: string | null
          refund_delta?: number
          refund_id?: string | null
          resolution_id?: string
          settled_at?: string | null
          state?: string
          task_id?: string
          worker_fee?: number
          worker_gross?: number
          worker_id?: string
          worker_net?: number
        }
        Relationships: [
          {
            foreignKeyName: "dispute_settlements_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "dispute_settlements_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "task_refunds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispute_settlements_resolution_id_fkey"
            columns: ["resolution_id"]
            isOneToOne: true
            referencedRelation: "dispute_resolutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispute_settlements_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispute_settlements_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      dto_waitlist: {
        Row: {
          can_work_on: string
          created_at: string
          email: string
          experience: string
          id: string
          intro: string
          phone: string
          phone_country_code: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_work_on: string
          created_at?: string
          email: string
          experience: string
          id?: string
          intro: string
          phone: string
          phone_country_code: string
          user_id: string
        }
        Update: {
          can_work_on?: string
          created_at?: string
          email?: string
          experience?: string
          id?: string
          intro?: string
          phone?: string
          phone_country_code?: string
          user_id?: string
        }
        Relationships: []
      }
      earnings_ledger: {
        Row: {
          amount: number
          client_fee_amount: number | null
          client_total_amount: number | null
          commission_amount: number | null
          created_at: string
          financial_environment: string
          gross_amount: number | null
          id: string
          task_id: string
          type: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_fee_amount?: number | null
          client_total_amount?: number | null
          commission_amount?: number | null
          created_at?: string
          financial_environment?: string
          gross_amount?: number | null
          id?: string
          task_id: string
          type?: string
          worker_id: string
        }
        Update: {
          amount?: number
          client_fee_amount?: number | null
          client_total_amount?: number | null
          commission_amount?: number | null
          created_at?: string
          financial_environment?: string
          gross_amount?: number | null
          id?: string
          task_id?: string
          type?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "earnings_ledger_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "earnings_ledger_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      employee_events: {
        Row: {
          actor: string | null
          employee: string | null
          id: number
          occurred_at: string | null
          previous: Json | null
          updated: Json | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          employee?: string | null
          id?: never
          occurred_at?: string | null
          previous?: Json | null
          updated?: Json | null
        }
        Update: {
          actor?: string | null
          employee?: string | null
          id?: never
          occurred_at?: string | null
          previous?: Json | null
          updated?: Json | null
        }
        Relationships: []
      }
      employees: {
        Row: {
          assignment: Database["public"]["Enums"]["team_role"]
          created_by: string | null
          department: string | null
          email: string
          full_name: string
          id: string
          invitation_attempt: string | null
          invitation_attempt_at: string | null
          invitation_detail: string | null
          invitation_result: string | null
          invited_at: string | null
          linked: boolean
          revoked_at: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assignment: Database["public"]["Enums"]["team_role"]
          created_by?: string | null
          department?: string | null
          email: string
          full_name: string
          id?: string
          invitation_attempt?: string | null
          invitation_attempt_at?: string | null
          invitation_detail?: string | null
          invitation_result?: string | null
          invited_at?: string | null
          linked?: boolean
          revoked_at?: string | null
          status: string
          user_id?: string | null
        }
        Update: {
          assignment?: Database["public"]["Enums"]["team_role"]
          created_by?: string | null
          department?: string | null
          email?: string
          full_name?: string
          id?: string
          invitation_attempt?: string | null
          invitation_attempt_at?: string | null
          invitation_detail?: string | null
          invitation_result?: string | null
          invited_at?: string | null
          linked?: boolean
          revoked_at?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      favorite_workers: {
        Row: {
          client_id: string
          created_at: string
          note_updated_at: string | null
          private_note: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          note_updated_at?: string | null
          private_note?: string
          worker_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          note_updated_at?: string | null
          private_note?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorite_workers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "favorite_workers_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          allowed_roles: Database["public"]["Enums"]["app_role"][]
          audience: string
          created_at: string
          description: string
          enabled: boolean
          ends_at: string | null
          feature_key: string
          feature_name: string
          requires_pro: boolean
          selected_users: string[]
          starts_at: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          audience?: string
          created_at?: string
          description?: string
          enabled?: boolean
          ends_at?: string | null
          feature_key: string
          feature_name: string
          requires_pro?: boolean
          selected_users?: string[]
          starts_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          audience?: string
          created_at?: string
          description?: string
          enabled?: boolean
          ends_at?: string | null
          feature_key?: string
          feature_name?: string
          requires_pro?: boolean
          selected_users?: string[]
          starts_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      fixed_applications: {
        Row: {
          applied_at: string
          call_confirmed_at: string | null
          note: string | null
          selected_at: string | null
          selected_by: string | null
          status: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          call_confirmed_at?: string | null
          note?: string | null
          selected_at?: string | null
          selected_by?: string | null
          status?: string
          task_id: string
          worker_id: string
        }
        Update: {
          applied_at?: string
          call_confirmed_at?: string | null
          note?: string | null
          selected_at?: string | null
          selected_by?: string | null
          status?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixed_applications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_applications_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      fixed_hiring: {
        Row: {
          booking_url: string | null
          id: string
          post_id: string | null
          price: number
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_url?: string | null
          id?: string
          post_id?: string | null
          price: number
          task_id?: string | null
        }
        Update: {
          booking_url?: string | null
          id?: string
          post_id?: string | null
          price?: number
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fixed_hiring_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: true
            referencedRelation: "pending_task_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_hiring_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      founding_members: {
        Row: {
          account_hold: boolean
          awarded_at: string
          celebrated_at: string | null
          id: string
          membership_code: string | null
          notice_cleared_at: string | null
          notice_read_at: string | null
          qualified_at: string
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          seat: number
          status: string
          status_reason: string | null
          suspended_at: string | null
          user_id: string
          welcome_requests: number
        }
        ComputedFields: never
        Insert: {
          account_hold?: boolean
          awarded_at?: string
          celebrated_at?: string | null
          id?: string
          membership_code?: never
          notice_cleared_at?: string | null
          notice_read_at?: string | null
          qualified_at: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          seat: number
          status?: string
          status_reason?: string | null
          suspended_at?: string | null
          user_id: string
          welcome_requests?: number
        }
        Update: {
          account_hold?: boolean
          awarded_at?: string
          celebrated_at?: string | null
          id?: string
          membership_code?: never
          notice_cleared_at?: string | null
          notice_read_at?: string | null
          qualified_at?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          seat?: number
          status?: string
          status_reason?: string | null
          suspended_at?: string | null
          user_id?: string
          welcome_requests?: number
        }
        Relationships: []
      }
      founding_membership_audit: {
        Row: {
          action: string
          created_at: string
          id: number
          membership_code: string | null
          new_status: string | null
          performed_by: string | null
          previous_status: string | null
          reason: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: never
          membership_code?: string | null
          new_status?: string | null
          performed_by?: string | null
          previous_status?: string | null
          reason?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: never
          membership_code?: string | null
          new_status?: string | null
          performed_by?: string | null
          previous_status?: string | null
          reason?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      founding_membership_counters: {
        Row: {
          last_assigned_number: number
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          last_assigned_number?: number
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          last_assigned_number?: number
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      founding_settings: {
        Row: {
          client_cap: number
          completed_at: string | null
          enabled: boolean
          id: boolean
          updated_at: string
          updated_by: string | null
          worker_cap: number
        }
        ComputedFields: never
        Insert: {
          client_cap?: number
          completed_at?: string | null
          enabled?: boolean
          id?: boolean
          updated_at?: string
          updated_by?: string | null
          worker_cap?: number
        }
        Update: {
          client_cap?: number
          completed_at?: string | null
          enabled?: boolean
          id?: boolean
          updated_at?: string
          updated_by?: string | null
          worker_cap?: number
        }
        Relationships: []
      }
      funnel_events: {
        Row: {
          campaign: string | null
          created_at: string
          id: number
          name: string
          role: string | null
          source: string | null
          visitor: string
        }
        ComputedFields: never
        Insert: {
          campaign?: string | null
          created_at?: string
          id?: never
          name: string
          role?: string | null
          source?: string | null
          visitor: string
        }
        Update: {
          campaign?: string | null
          created_at?: string
          id?: never
          name?: string
          role?: string | null
          source?: string | null
          visitor?: string
        }
        Relationships: []
      }
      hidden_quote_requests: {
        Row: {
          created_at: string
          quote_request_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          quote_request_id: string
          worker_id?: string
        }
        Update: {
          created_at?: string
          quote_request_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_quote_requests_quote_request_id_fkey"
            columns: ["quote_request_id"]
            isOneToOne: false
            referencedRelation: "quote_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      hidden_tasks: {
        Row: {
          created_at: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          task_id: string
          worker_id: string
        }
        Update: {
          created_at?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_tasks_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      hourly_assignments: {
        Row: {
          accepted_cap: number | null
          accepted_deadline: string | null
          carried_files: NonNullable<Json>
          ended_at: string | null
          overdue_at: string | null
          pause_note: string | null
          pause_reason: string | null
          paused_at: string | null
          project_id: string
          task_id: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_cap?: number | null
          accepted_deadline?: string | null
          carried_files?: NonNullable<Json>
          ended_at?: string | null
          overdue_at?: string | null
          pause_note?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          project_id: string
          task_id: string
          worker_id?: string | null
        }
        Update: {
          accepted_cap?: number | null
          accepted_deadline?: string | null
          carried_files?: NonNullable<Json>
          ended_at?: string | null
          overdue_at?: string | null
          pause_note?: string | null
          pause_reason?: string | null
          paused_at?: string | null
          project_id?: string
          task_id?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hourly_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "hourly_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hourly_assignments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      hourly_claims: {
        Row: {
          amount: number
          approved: number
          case_at: string | null
          case_reason: string | null
          contested: number | null
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          difference_note: string | null
          evidence: string | null
          file_path: string | null
          filed_at: string | null
          hours: number | null
          id: string
          reserve: number
          review_by: string | null
          state: string
          summary: string | null
          task_id: string
          tracked_seconds: number
          url: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          approved?: number
          case_at?: string | null
          case_reason?: string | null
          contested?: number | null
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          difference_note?: string | null
          evidence?: string | null
          file_path?: string | null
          filed_at?: string | null
          hours?: number | null
          id?: string
          reserve?: number
          review_by?: string | null
          state?: string
          summary?: string | null
          task_id: string
          tracked_seconds?: number
          url?: string | null
        }
        Update: {
          amount?: number
          approved?: number
          case_at?: string | null
          case_reason?: string | null
          contested?: number | null
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          difference_note?: string | null
          evidence?: string | null
          file_path?: string | null
          filed_at?: string | null
          hours?: number | null
          id?: string
          reserve?: number
          review_by?: string | null
          state?: string
          summary?: string | null
          task_id?: string
          tracked_seconds?: number
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hourly_claims_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      hourly_extensions: {
        Row: {
          by_user: string
          created_at: string
          deadline_state: string | null
          extra_hours: number | null
          hours_state: string | null
          id: string
          new_deadline: string | null
          reason: string | null
          task_id: string
        }
        ComputedFields: never
        Insert: {
          by_user: string
          created_at?: string
          deadline_state?: string | null
          extra_hours?: number | null
          hours_state?: string | null
          id?: string
          new_deadline?: string | null
          reason?: string | null
          task_id: string
        }
        Update: {
          by_user?: string
          created_at?: string
          deadline_state?: string | null
          extra_hours?: number | null
          hours_state?: string | null
          id?: string
          new_deadline?: string | null
          reason?: string | null
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hourly_extensions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      hourly_history: {
        Row: {
          actor_id: string | null
          created_at: string
          detail: NonNullable<Json>
          id: number
          kind: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind: string
          task_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          kind?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hourly_history_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      hourly_incidents: {
        Row: {
          attribution: string
          confirmed_at: string | null
          deadline: string
          id: string
          note: string | null
          reviewed_by: string | null
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          attribution?: string
          confirmed_at?: string | null
          deadline: string
          id?: string
          note?: string | null
          reviewed_by?: string | null
          task_id: string
          worker_id: string
        }
        Update: {
          attribution?: string
          confirmed_at?: string | null
          deadline?: string
          id?: string
          note?: string | null
          reviewed_by?: string | null
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hourly_incidents_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      hourly_payments: {
        Row: {
          amount: number
          attempts: number
          bonus_amount: number
          claim_id: string
          client_fee: number
          created_at: string
          financial_environment: string
          id: string
          kind: string
          paid_at: string | null
          received: number | null
          reference: string | null
          state: string
          task_id: string
          worker_fee: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          attempts?: number
          bonus_amount?: number
          claim_id: string
          client_fee: number
          created_at?: string
          financial_environment?: string
          id?: string
          kind: string
          paid_at?: string | null
          received?: number | null
          reference?: string | null
          state?: string
          task_id: string
          worker_fee: number
        }
        Update: {
          amount?: number
          attempts?: number
          bonus_amount?: number
          claim_id?: string
          client_fee?: number
          created_at?: string
          financial_environment?: string
          id?: string
          kind?: string
          paid_at?: string | null
          received?: number | null
          reference?: string | null
          state?: string
          task_id?: string
          worker_fee?: number
        }
        Relationships: [
          {
            foreignKeyName: "hourly_payments_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "hourly_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hourly_payments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      hourly_projects: {
        Row: {
          budget: number
          client_id: string
          financial_environment: string
          id: string
          original_budget: number
        }
        ComputedFields: never
        Insert: {
          budget: number
          client_id: string
          financial_environment?: string
          id: string
          original_budget: number
        }
        Update: {
          budget?: number
          client_id?: string
          financial_environment?: string
          id?: string
          original_budget?: number
        }
        Relationships: [
          {
            foreignKeyName: "hourly_projects_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      identity_verification_submissions: {
        Row: {
          file_path: string
          id: string
          note: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          file_path: string
          id?: string
          note?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          user_id: string
        }
        Update: {
          file_path?: string
          id?: string
          note?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "identity_verification_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      journey_shares: {
        Row: {
          category: string
          client_country: string | null
          created_at: string
          id: string
          revoked_at: string | null
          task_id: string
          user_id: string
          worker_country: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          client_country?: string | null
          created_at?: string
          id?: string
          revoked_at?: string | null
          task_id: string
          user_id: string
          worker_country?: string | null
        }
        Update: {
          category?: string
          client_country?: string | null
          created_at?: string
          id?: string
          revoked_at?: string | null
          task_id?: string
          user_id?: string
          worker_country?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journey_shares_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      login_activity: {
        Row: {
          country: string | null
          id: string
          session_id: string
          signed_in_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          id?: string
          session_id: string
          signed_in_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          country?: string | null
          id?: string
          session_id?: string
          signed_in_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      milestone_reviews: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          client_id: string
          created_at: string
          decision: string
          feedback: string | null
          id: string
          milestone_id: string
          revision_round: number
          submission_id: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          client_id: string
          created_at?: string
          decision: string
          feedback?: string | null
          id?: string
          milestone_id: string
          revision_round?: number
          submission_id: string
          task_id: string
          worker_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          client_id?: string
          created_at?: string
          decision?: string
          feedback?: string | null
          id?: string
          milestone_id?: string
          revision_round?: number
          submission_id?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestone_reviews_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "blueprint_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_reviews_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "milestone_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_reviews_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      milestone_submissions: {
        Row: {
          client_id: string
          evidence_file_path: string | null
          evidence_url: string | null
          id: string
          milestone_id: string
          note: string
          submitted_at: string
          task_id: string
          version: number
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          evidence_file_path?: string | null
          evidence_url?: string | null
          id?: string
          milestone_id: string
          note: string
          submitted_at?: string
          task_id: string
          version: number
          worker_id: string
        }
        Update: {
          client_id?: string
          evidence_file_path?: string | null
          evidence_url?: string | null
          id?: string
          milestone_id?: string
          note?: string
          submitted_at?: string
          task_id?: string
          version?: number
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestone_submissions_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "blueprint_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_country_checks: {
        Row: {
          answered_at: string | null
          attempted_at: string
          country: string
          expires_at: string | null
          has_any: boolean | null
          has_bank: boolean | null
          last_outcome: string
          methods: Json | null
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          attempted_at?: string
          country: string
          expires_at?: string | null
          has_any?: boolean | null
          has_bank?: boolean | null
          last_outcome: string
          methods?: Json | null
        }
        Update: {
          answered_at?: string | null
          attempted_at?: string
          country?: string
          expires_at?: string | null
          has_any?: boolean | null
          has_bank?: boolean | null
          last_outcome?: string
          methods?: Json | null
        }
        Relationships: []
      }
      payout_ledger: {
        Row: {
          actor_id: string | null
          amount: number
          created_at: string
          entry_type: string
          financial_environment: string
          from_status: string | null
          id: string
          payout_request_id: string
          provider_reference: string | null
          reason: string | null
          to_status: string
          wallet_delta: number
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount: number
          created_at?: string
          entry_type: string
          financial_environment?: string
          from_status?: string | null
          id?: string
          payout_request_id: string
          provider_reference?: string | null
          reason?: string | null
          to_status: string
          wallet_delta?: number
          worker_id: string
        }
        Update: {
          actor_id?: string | null
          amount?: number
          created_at?: string
          entry_type?: string
          financial_environment?: string
          from_status?: string | null
          id?: string
          payout_request_id?: string
          provider_reference?: string | null
          reason?: string | null
          to_status?: string
          wallet_delta?: number
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_ledger_payout_request_id_fkey"
            columns: ["payout_request_id"]
            isOneToOne: false
            referencedRelation: "payout_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_requests: {
        Row: {
          amount: number
          completed_at: string | null
          completed_by: string | null
          completed_by_email: string | null
          currency: string
          failed_at: string | null
          failure_reason: string | null
          financial_environment: string
          id: string
          payout_preference: string
          provider_status: string | null
          reconciliation_reason: string | null
          reconciliation_required: boolean
          recovery_transfer_id: string | null
          requested_at: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          reversed_at: string | null
          status: string
          updated_at: string
          wallet_restored_at: string | null
          whop_payout_id: string | null
          whop_transfer_id: string | null
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          completed_at?: string | null
          completed_by?: string | null
          completed_by_email?: string | null
          currency?: string
          failed_at?: string | null
          failure_reason?: string | null
          financial_environment?: string
          id?: string
          payout_preference: string
          provider_status?: string | null
          reconciliation_reason?: string | null
          reconciliation_required?: boolean
          recovery_transfer_id?: string | null
          requested_at?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          reversed_at?: string | null
          status?: string
          updated_at?: string
          wallet_restored_at?: string | null
          whop_payout_id?: string | null
          whop_transfer_id?: string | null
          worker_id: string
        }
        Update: {
          amount?: number
          completed_at?: string | null
          completed_by?: string | null
          completed_by_email?: string | null
          currency?: string
          failed_at?: string | null
          failure_reason?: string | null
          financial_environment?: string
          id?: string
          payout_preference?: string
          provider_status?: string | null
          reconciliation_reason?: string | null
          reconciliation_required?: boolean
          recovery_transfer_id?: string | null
          requested_at?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          reversed_at?: string | null
          status?: string
          updated_at?: string
          wallet_restored_at?: string | null
          whop_payout_id?: string | null
          whop_transfer_id?: string | null
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_requests_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      pending_task_posts: {
        Row: {
          blueprint: Json | null
          blueprint_reasons: NonNullable<Json>
          blueprint_reviewed_at: string | null
          blueprint_status: string
          category: string
          client_id: string
          created_at: string
          deadline: string
          description: string
          financial_environment: string
          id: string
          paid_at: string | null
          payment_reference: string | null
          platform_fee: number
          preferred_worker_id: string | null
          price: number
          public_preview: boolean
          quote_offer_id: string | null
          reopen_request_id: string | null
          status: string
          tags: string[]
          task_id: string | null
          title: string
          urgent: boolean
        }
        ComputedFields: never
        Insert: {
          blueprint?: Json | null
          blueprint_reasons?: NonNullable<Json>
          blueprint_reviewed_at?: string | null
          blueprint_status?: string
          category: string
          client_id: string
          created_at?: string
          deadline: string
          description: string
          financial_environment?: string
          id?: string
          paid_at?: string | null
          payment_reference?: string | null
          platform_fee: number
          preferred_worker_id?: string | null
          price: number
          public_preview?: boolean
          quote_offer_id?: string | null
          reopen_request_id?: string | null
          status?: string
          tags?: string[]
          task_id?: string | null
          title: string
          urgent?: boolean
        }
        Update: {
          blueprint?: Json | null
          blueprint_reasons?: NonNullable<Json>
          blueprint_reviewed_at?: string | null
          blueprint_status?: string
          category?: string
          client_id?: string
          created_at?: string
          deadline?: string
          description?: string
          financial_environment?: string
          id?: string
          paid_at?: string | null
          payment_reference?: string | null
          platform_fee?: number
          preferred_worker_id?: string | null
          price?: number
          public_preview?: boolean
          quote_offer_id?: string | null
          reopen_request_id?: string | null
          status?: string
          tags?: string[]
          task_id?: string | null
          title?: string
          urgent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "pending_task_posts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "pending_task_posts_preferred_worker_id_fkey"
            columns: ["preferred_worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "pending_task_posts_quote_offer_id_fkey"
            columns: ["quote_offer_id"]
            isOneToOne: false
            referencedRelation: "quote_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_task_posts_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_messages: {
        Row: {
          body: string
          id: string
          read_at: string | null
          recipient: string
          sender: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          read_at?: string | null
          recipient: string
          sender: string
          sent_at?: string
        }
        Update: {
          body?: string
          id?: string
          read_at?: string | null
          recipient?: string
          sender?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "personal_messages_recipient_fkey"
            columns: ["recipient"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "personal_messages_sender_fkey"
            columns: ["sender"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      platform_config: {
        Row: {
          description: string | null
          enabled: boolean
          key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          enabled?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          description?: string | null
          enabled?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_owner: {
        Row: {
          singleton: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          singleton?: boolean
          user_id: string
        }
        Update: {
          singleton?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_owner_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      premium_memberships: {
        Row: {
          active: boolean
          expires_at: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          expires_at?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          expires_at?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      premium_settings: {
        Row: {
          id: boolean
          minimum_worker_rating: number | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          minimum_worker_rating?: number | null
        }
        Update: {
          id?: boolean
          minimum_worker_rating?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          access_revoked: boolean
          active_role: Database["public"]["Enums"]["app_role"] | null
          agreed_at: string | null
          agreed_to_terms: boolean
          avatar_url: string | null
          banned_at: string | null
          banned_by: string | null
          banned_reason: string | null
          billing_details: NonNullable<Json>
          bio: string | null
          business_description: string | null
          business_name: string | null
          city: string | null
          country: string | null
          created_at: string
          deactivated_at: string | null
          email: string
          first_name: string | null
          identity_verification_status: string
          industry: string | null
          last_name: string | null
          last_seen_at: string | null
          main_role: Database["public"]["Enums"]["app_role"] | null
          name: string
          notification_preferences: NonNullable<Json>
          other_tasks: string | null
          payment_method_on_file: boolean
          payout_account_state: string
          payout_check_started_at: string | null
          payout_check_version: number
          payout_eligibility_checked_at: string | null
          payout_eligibility_reasons: string[]
          payout_eligibility_status: string | null
          payout_method_saved_at: string | null
          payout_method_status: string | null
          payout_preference: string
          phone: string | null
          phone_verified_at: string | null
          plan: string
          portfolio_url: string | null
          privacy_preferences: NonNullable<Json>
          pro_upsell_daily_count: number
          pro_upsell_day: string | null
          pro_upsell_last_dismissed_at: string | null
          pro_upsell_last_shown_at: string | null
          profile_visibility: string
          rating_avg: number
          show_online_status: boolean
          skills: string[]
          state: string | null
          terms_accepted_at: string | null
          typical_needs: string | null
          user_id: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          wallet_balance: number
          whop_account_environment: string
          whop_account_id: string | null
          whop_live_account_confirmed: boolean
          whop_membership_id: string | null
          whop_sandbox_account_id: string | null
          whop_verification_status: string
          whop_verified_at: string | null
          work_categories: string[]
          worker_plan: string
          worker_stage: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          access_revoked?: boolean
          active_role?: Database["public"]["Enums"]["app_role"] | null
          agreed_at?: string | null
          agreed_to_terms?: boolean
          avatar_url?: string | null
          banned_at?: string | null
          banned_by?: string | null
          banned_reason?: string | null
          billing_details?: NonNullable<Json>
          bio?: string | null
          business_description?: string | null
          business_name?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          deactivated_at?: string | null
          email: string
          first_name?: string | null
          identity_verification_status?: string
          industry?: string | null
          last_name?: string | null
          last_seen_at?: string | null
          main_role?: Database["public"]["Enums"]["app_role"] | null
          name: string
          notification_preferences?: NonNullable<Json>
          other_tasks?: string | null
          payment_method_on_file?: boolean
          payout_account_state?: string
          payout_check_started_at?: string | null
          payout_check_version?: number
          payout_eligibility_checked_at?: string | null
          payout_eligibility_reasons?: string[]
          payout_eligibility_status?: string | null
          payout_method_saved_at?: string | null
          payout_method_status?: string | null
          payout_preference?: string
          phone?: string | null
          phone_verified_at?: string | null
          plan?: string
          portfolio_url?: string | null
          privacy_preferences?: NonNullable<Json>
          pro_upsell_daily_count?: number
          pro_upsell_day?: string | null
          pro_upsell_last_dismissed_at?: string | null
          pro_upsell_last_shown_at?: string | null
          profile_visibility?: string
          rating_avg?: number
          show_online_status?: boolean
          skills?: string[]
          state?: string | null
          terms_accepted_at?: string | null
          typical_needs?: string | null
          user_id: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          wallet_balance?: number
          whop_account_environment?: string
          whop_account_id?: string | null
          whop_live_account_confirmed?: boolean
          whop_membership_id?: string | null
          whop_sandbox_account_id?: string | null
          whop_verification_status?: string
          whop_verified_at?: string | null
          work_categories?: string[]
          worker_plan?: string
          worker_stage?: string
          years_experience?: number | null
        }
        Update: {
          access_revoked?: boolean
          active_role?: Database["public"]["Enums"]["app_role"] | null
          agreed_at?: string | null
          agreed_to_terms?: boolean
          avatar_url?: string | null
          banned_at?: string | null
          banned_by?: string | null
          banned_reason?: string | null
          billing_details?: NonNullable<Json>
          bio?: string | null
          business_description?: string | null
          business_name?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          deactivated_at?: string | null
          email?: string
          first_name?: string | null
          identity_verification_status?: string
          industry?: string | null
          last_name?: string | null
          last_seen_at?: string | null
          main_role?: Database["public"]["Enums"]["app_role"] | null
          name?: string
          notification_preferences?: NonNullable<Json>
          other_tasks?: string | null
          payment_method_on_file?: boolean
          payout_account_state?: string
          payout_check_started_at?: string | null
          payout_check_version?: number
          payout_eligibility_checked_at?: string | null
          payout_eligibility_reasons?: string[]
          payout_eligibility_status?: string | null
          payout_method_saved_at?: string | null
          payout_method_status?: string | null
          payout_preference?: string
          phone?: string | null
          phone_verified_at?: string | null
          plan?: string
          portfolio_url?: string | null
          privacy_preferences?: NonNullable<Json>
          pro_upsell_daily_count?: number
          pro_upsell_day?: string | null
          pro_upsell_last_dismissed_at?: string | null
          pro_upsell_last_shown_at?: string | null
          profile_visibility?: string
          rating_avg?: number
          show_online_status?: boolean
          skills?: string[]
          state?: string | null
          terms_accepted_at?: string | null
          typical_needs?: string | null
          user_id?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          wallet_balance?: number
          whop_account_environment?: string
          whop_account_id?: string | null
          whop_live_account_confirmed?: boolean
          whop_membership_id?: string | null
          whop_sandbox_account_id?: string | null
          whop_verification_status?: string
          whop_verified_at?: string | null
          work_categories?: string[]
          worker_plan?: string
          worker_stage?: string
          years_experience?: number | null
        }
        Relationships: []
      }
      project_blueprints: {
        Row: {
          agreed_at: string | null
          ai_model: string
          analysis: NonNullable<Json>
          blueprint_hash: string
          budget_cents: number
          client_confirmed_at: string | null
          client_confirmed_hash: string | null
          client_id: string
          confidence: number
          config_version: string
          created_at: string
          currency: string
          deadline: string | null
          id: string
          input_hash: string
          prompt_version: string
          status: string
          task_id: string
          timezone: string
          total_hours: number
          version: number
          work_packages: NonNullable<Json>
          worker_accepted_at: string | null
          worker_accepted_hash: string | null
          worker_id: string | null
          workload_ratio: number | null
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string | null
          ai_model: string
          analysis?: NonNullable<Json>
          blueprint_hash: string
          budget_cents: number
          client_confirmed_at?: string | null
          client_confirmed_hash?: string | null
          client_id: string
          confidence: number
          config_version: string
          created_at?: string
          currency?: string
          deadline?: string | null
          id?: string
          input_hash: string
          prompt_version: string
          status?: string
          task_id: string
          timezone?: string
          total_hours: number
          version: number
          work_packages: NonNullable<Json>
          worker_accepted_at?: string | null
          worker_accepted_hash?: string | null
          worker_id?: string | null
          workload_ratio?: number | null
        }
        Update: {
          agreed_at?: string | null
          ai_model?: string
          analysis?: NonNullable<Json>
          blueprint_hash?: string
          budget_cents?: number
          client_confirmed_at?: string | null
          client_confirmed_hash?: string | null
          client_id?: string
          confidence?: number
          config_version?: string
          created_at?: string
          currency?: string
          deadline?: string | null
          id?: string
          input_hash?: string
          prompt_version?: string
          status?: string
          task_id?: string
          timezone?: string
          total_hours?: number
          version?: number
          work_packages?: NonNullable<Json>
          worker_accepted_at?: string | null
          worker_accepted_hash?: string | null
          worker_id?: string | null
          workload_ratio?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_blueprints_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      public_task_listings: {
        Row: {
          created_at: string
          listed: boolean
          public_id: string
          task_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listed?: boolean
          public_id?: string
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          listed?: boolean
          public_id?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_task_listings_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      push_config: {
        Row: {
          dispatch_token: string
          email_function_url: string
          function_url: string
          id: boolean
        }
        ComputedFields: never
        Insert: {
          dispatch_token: string
          email_function_url?: string
          function_url: string
          id?: boolean
        }
        Update: {
          dispatch_token?: string
          email_function_url?: string
          function_url?: string
          id?: boolean
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          session_id: string | null
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          session_id?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          session_id?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      qualification_reviews: {
        Row: {
          admin_email: string
          admin_id: string
          comment: string | null
          created_at: string
          decision: string
          id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          admin_email: string
          admin_id: string
          comment?: string | null
          created_at?: string
          decision: string
          id?: string
          worker_id: string
        }
        Update: {
          admin_email?: string
          admin_id?: string
          comment?: string | null
          created_at?: string
          decision?: string
          id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qualification_reviews_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      qualification_submissions: {
        Row: {
          id: string
          qualification_task_id: string
          response_text: string
          response_url: string | null
          submitted_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          qualification_task_id: string
          response_text: string
          response_url?: string | null
          submitted_at?: string
          worker_id: string
        }
        Update: {
          id?: string
          qualification_task_id?: string
          response_text?: string
          response_url?: string | null
          submitted_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qualification_submissions_qualification_task_id_fkey"
            columns: ["qualification_task_id"]
            isOneToOne: false
            referencedRelation: "qualification_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualification_submissions_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      qualification_tasks: {
        Row: {
          active: boolean
          created_at: string
          id: string
          instructions: string
          kind: string
          position: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          instructions: string
          kind?: string
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          instructions?: string
          kind?: string
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      quote_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          quote_request_id: string
          quoted_amount: number | null
          sender_id: string
          sender_name: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          quote_request_id: string
          quoted_amount?: number | null
          sender_id: string
          sender_name: string
          worker_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          quote_request_id?: string
          quoted_amount?: number | null
          sender_id?: string
          sender_name?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_messages_quote_request_id_fkey"
            columns: ["quote_request_id"]
            isOneToOne: false
            referencedRelation: "quote_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "quote_messages_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      quote_notifications: {
        Row: {
          body: string
          cleared_at: string | null
          created_at: string
          id: string
          in_app: boolean
          kind: string
          quote_request_id: string
          read_at: string | null
          title: string
          user_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          cleared_at?: string | null
          created_at?: string
          id?: string
          in_app?: boolean
          kind: string
          quote_request_id: string
          read_at?: string | null
          title: string
          user_id: string
          worker_id: string
        }
        Update: {
          body?: string
          cleared_at?: string | null
          created_at?: string
          id?: string
          in_app?: boolean
          kind?: string
          quote_request_id?: string
          read_at?: string | null
          title?: string
          user_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_notifications_quote_request_id_fkey"
            columns: ["quote_request_id"]
            isOneToOne: false
            referencedRelation: "quote_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "quote_notifications_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      quote_offers: {
        Row: {
          amount: number
          created_at: string
          decided_at: string | null
          details: string
          id: string
          post_id: string | null
          quote_request_id: string
          status: string
          task_id: string | null
          updated_at: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          decided_at?: string | null
          details: string
          id?: string
          post_id?: string | null
          quote_request_id: string
          status?: string
          task_id?: string | null
          updated_at?: string
          worker_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          decided_at?: string | null
          details?: string
          id?: string
          post_id?: string | null
          quote_request_id?: string
          status?: string
          task_id?: string | null
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_offers_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "pending_task_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_offers_quote_request_id_fkey"
            columns: ["quote_request_id"]
            isOneToOne: false
            referencedRelation: "quote_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_offers_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_offers_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      quote_requests: {
        Row: {
          accepted_worker_id: string | null
          brief: string
          budget_band: string | null
          category: string
          client_id: string
          closed_at: string | null
          created_at: string
          deliverables: string
          featured: boolean
          goals: string
          id: string
          reference_url: string | null
          requirements: string | null
          start_date: string | null
          status: string
          tags: string[]
          target_date: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          accepted_worker_id?: string | null
          brief: string
          budget_band?: string | null
          category: string
          client_id: string
          closed_at?: string | null
          created_at?: string
          deliverables: string
          featured?: boolean
          goals: string
          id?: string
          reference_url?: string | null
          requirements?: string | null
          start_date?: string | null
          status?: string
          tags?: string[]
          target_date?: string | null
          title: string
        }
        Update: {
          accepted_worker_id?: string | null
          brief?: string
          budget_band?: string | null
          category?: string
          client_id?: string
          closed_at?: string | null
          created_at?: string
          deliverables?: string
          featured?: boolean
          goals?: string
          id?: string
          reference_url?: string | null
          requirements?: string | null
          start_date?: string | null
          status?: string
          tags?: string[]
          target_date?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_requests_accepted_worker_id_fkey"
            columns: ["accepted_worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "quote_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      ratings: {
        Row: {
          comment: string | null
          communication: number | null
          created_at: string
          factor_average: number | null
          id: string
          professionalism_reliability: number | null
          quality_of_work: number | null
          ratee_id: string
          rater_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          score: number
          status: string
          task_id: string
          technical_competence: number | null
          timely_delivery: number | null
          would_rehire: boolean | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          communication?: number | null
          created_at?: string
          factor_average?: never
          id?: string
          professionalism_reliability?: number | null
          quality_of_work?: number | null
          ratee_id: string
          rater_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          score: number
          status?: string
          task_id: string
          technical_competence?: number | null
          timely_delivery?: number | null
          would_rehire?: boolean | null
        }
        Update: {
          comment?: string | null
          communication?: number | null
          created_at?: string
          factor_average?: never
          id?: string
          professionalism_reliability?: number | null
          quality_of_work?: number | null
          ratee_id?: string
          rater_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          score?: number
          status?: string
          task_id?: string
          technical_competence?: number | null
          timely_delivery?: number | null
          would_rehire?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "ratings_ratee_id_fkey"
            columns: ["ratee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "ratings_rater_id_fkey"
            columns: ["rater_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "ratings_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_task_schedules: {
        Row: {
          client_id: string
          configuration: NonNullable<Json>
          created_at: string
          end_local: string | null
          frequency: string
          id: string
          interval_days: number
          max_occurrences: number | null
          name: string
          next_index: number
          next_run_at: string | null
          start_local: string
          status: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          configuration: NonNullable<Json>
          created_at?: string
          end_local?: string | null
          frequency: string
          id?: string
          interval_days?: number
          max_occurrences?: number | null
          name: string
          next_index?: number
          next_run_at?: string | null
          start_local: string
          status?: string
          timezone: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          configuration?: NonNullable<Json>
          created_at?: string
          end_local?: string | null
          frequency?: string
          id?: string
          interval_days?: number
          max_occurrences?: number | null
          name?: string
          next_index?: number
          next_run_at?: string | null
          start_local?: string
          status?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_task_schedules_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          description: string
          id: string
          reason: string
          report_code: string
          reported_user_id: string
          reporter_id: string
          status: string
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          reason: string
          report_code?: string
          reported_user_id: string
          reporter_id?: string
          status?: string
          task_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          reason?: string
          report_code?: string
          reported_user_id?: string
          reporter_id?: string
          status?: string
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "reports_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      reset_archive: {
        Row: {
          archived_at: string
          id: number
          record: NonNullable<Json>
          source: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          id?: never
          record: NonNullable<Json>
          source: string
        }
        Update: {
          archived_at?: string
          id?: never
          record?: NonNullable<Json>
          source?: string
        }
        Relationships: []
      }
      revision_rounds: {
        Row: {
          client_id: string
          created_at: string
          decided_at: string | null
          decision_note: string | null
          id: string
          initiated_by: string
          request_note: string
          responded_at: string | null
          response_note: string | null
          response_url: string | null
          status: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          decided_at?: string | null
          decision_note?: string | null
          id?: string
          initiated_by?: string
          request_note: string
          responded_at?: string | null
          response_note?: string | null
          response_url?: string | null
          status?: string
          task_id: string
          worker_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          decided_at?: string | null
          decision_note?: string | null
          id?: string
          initiated_by?: string
          request_note?: string
          responded_at?: string | null
          response_note?: string | null
          response_url?: string | null
          status?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revision_rounds_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "revision_rounds_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revision_rounds_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      scheduled_calls: {
        Row: {
          client_id: string
          created_at: string
          id: string
          meeting_link: string | null
          scheduled_at: string
          slot_id: string | null
          status: string
          task_id: string
          timezone: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          meeting_link?: string | null
          scheduled_at: string
          slot_id?: string | null
          status?: string
          task_id: string
          timezone: string
          worker_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          meeting_link?: string | null
          scheduled_at?: string
          slot_id?: string | null
          status?: string
          task_id?: string
          timezone?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_calls_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "scheduled_calls_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_calls_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      submissions: {
        Row: {
          deliverable_file_path: string | null
          deliverable_text: string | null
          deliverable_url: string | null
          id: string
          submitted_at: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          deliverable_file_path?: string | null
          deliverable_text?: string | null
          deliverable_url?: string | null
          id?: string
          submitted_at?: string
          task_id: string
          worker_id: string
        }
        Update: {
          deliverable_file_path?: string | null
          deliverable_text?: string | null
          deliverable_url?: string | null
          id?: string
          submitted_at?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      suggestions: {
        Row: {
          body: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      support_ticket_replies: {
        Row: {
          author_id: string
          author_name: string
          body: string
          created_at: string
          id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_name: string
          body: string
          created_at?: string
          id?: string
          ticket_id: string
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_replies_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          attachment_path: string | null
          category: string
          created_at: string
          description: string
          id: string
          status: string
          subject: string
          ticket_code: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_path?: string | null
          category: string
          created_at?: string
          description: string
          id?: string
          status?: string
          subject: string
          ticket_code?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attachment_path?: string | null
          category?: string
          created_at?: string
          description?: string
          id?: string
          status?: string
          subject?: string
          ticket_code?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      task_agreements: {
        Row: {
          client_agreed_at: string | null
          client_id: string
          client_name: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          description: string
          id: string
          price: number
          source: string
          status: string
          task_id: string
          title: string
          worker_agreed_at: string | null
          worker_id: string
          worker_name: string
        }
        ComputedFields: never
        Insert: {
          client_agreed_at?: string | null
          client_id: string
          client_name: string
          created_at?: string
          deadline?: string | null
          decided_at?: string | null
          declined_by?: string | null
          description: string
          id?: string
          price: number
          source: string
          status?: string
          task_id: string
          title: string
          worker_agreed_at?: string | null
          worker_id: string
          worker_name: string
        }
        Update: {
          client_agreed_at?: string | null
          client_id?: string
          client_name?: string
          created_at?: string
          deadline?: string | null
          decided_at?: string | null
          declined_by?: string | null
          description?: string
          id?: string
          price?: number
          source?: string
          status?: string
          task_id?: string
          title?: string
          worker_agreed_at?: string | null
          worker_id?: string
          worker_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_agreements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "task_agreements_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_agreements_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      task_assignments: {
        Row: {
          id: string
          locked_at: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          locked_at?: string
          task_id: string
          worker_id: string
        }
        Update: {
          id?: string
          locked_at?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_assignments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_budget_proposals: {
        Row: {
          amount: number
          call_id: string
          client_id: string
          created_at: string
          decided_at: string | null
          id: string
          proposed_by: string
          status: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          call_id: string
          client_id: string
          created_at?: string
          decided_at?: string | null
          id?: string
          proposed_by: string
          status?: string
          task_id: string
          worker_id: string
        }
        Update: {
          amount?: number
          call_id?: string
          client_id?: string
          created_at?: string
          decided_at?: string | null
          id?: string
          proposed_by?: string
          status?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_budget_proposals_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "scheduled_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_budget_proposals_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_events: {
        Row: {
          actor_email: string | null
          actor_id: string | null
          created_at: string
          event: string
          id: string
          previous_state: Json | null
          task_id: string
          task_state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          event: string
          id?: string
          previous_state?: Json | null
          task_id: string
          task_state: NonNullable<Json>
        }
        Update: {
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          event?: string
          id?: string
          previous_state?: Json | null
          task_id?: string
          task_state?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "task_events_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_extra_charge_payments: {
        Row: {
          charge_id: string
          checkout_id: string | null
          checkout_origin: string | null
          checkout_started_at: string | null
          checkout_url: string | null
          client_fee: number
          client_id: string
          created_at: string
          credited_at: string | null
          financial_environment: string
          gross_amount: number
          paid_at: string | null
          payment_reference: string | null
          task_id: string
          title: string
          total_amount: number
          worker_fee: number
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          charge_id: string
          checkout_id?: string | null
          checkout_origin?: string | null
          checkout_started_at?: string | null
          checkout_url?: string | null
          client_fee: number
          client_id: string
          created_at?: string
          credited_at?: string | null
          financial_environment?: string
          gross_amount: number
          paid_at?: string | null
          payment_reference?: string | null
          task_id: string
          title: string
          total_amount: number
          worker_fee: number
          worker_id: string
        }
        Update: {
          charge_id?: string
          checkout_id?: string | null
          checkout_origin?: string | null
          checkout_started_at?: string | null
          checkout_url?: string | null
          client_fee?: number
          client_id?: string
          created_at?: string
          credited_at?: string | null
          financial_environment?: string
          gross_amount?: number
          paid_at?: string | null
          payment_reference?: string | null
          task_id?: string
          title?: string
          total_amount?: number
          worker_fee?: number
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_extra_charge_payments_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: true
            referencedRelation: "task_extra_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_extra_charge_payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "task_extra_charge_payments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_extra_charge_payments_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      task_extra_charges: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          description: string
          extra_charge_amount: number
          id: string
          proposed_by: string
          proposer_role: string
          status: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          description: string
          extra_charge_amount: number
          id?: string
          proposed_by: string
          proposer_role: string
          status?: string
          task_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          description?: string
          extra_charge_amount?: number
          id?: string
          proposed_by?: string
          proposer_role?: string
          status?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_extra_charges_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_message_reads: {
        Row: {
          message_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          message_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          message_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_message_reads_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "task_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      task_messages: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          body: string
          contact_flagged: boolean
          created_at: string
          flag_reasons: string[]
          id: string
          negotiation_id: string | null
          sender_id: string
          sender_name: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          body: string
          contact_flagged?: boolean
          created_at?: string
          flag_reasons?: string[]
          id?: string
          negotiation_id?: string | null
          sender_id: string
          sender_name: string
          task_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          body?: string
          contact_flagged?: boolean
          created_at?: string
          flag_reasons?: string[]
          id?: string
          negotiation_id?: string | null
          sender_id?: string
          sender_name?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_messages_negotiation_id_fkey"
            columns: ["negotiation_id"]
            isOneToOne: false
            referencedRelation: "task_negotiations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_messages_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_negotiations: {
        Row: {
          accept_on_payment: boolean
          client_id: string
          decided_at: string | null
          expires_at: string
          id: string
          started_at: string
          status: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          accept_on_payment?: boolean
          client_id: string
          decided_at?: string | null
          expires_at?: string
          id?: string
          started_at?: string
          status?: string
          task_id: string
          worker_id: string
        }
        Update: {
          accept_on_payment?: boolean
          client_id?: string
          decided_at?: string | null
          expires_at?: string
          id?: string
          started_at?: string
          status?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_negotiations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "task_negotiations_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_negotiations_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      task_recordings: {
        Row: {
          created_at: string
          id: string
          label: string | null
          party: string
          task_id: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          party: string
          task_id: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          party?: string
          task_id?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_recordings_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_refunds: {
        Row: {
          amount: number
          baseline_amount: number | null
          client_id: string
          completed_at: string | null
          created_at: string
          currency: string
          error: string | null
          financial_environment: string
          id: string
          payment_id: string
          provider_reference: string | null
          status: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          baseline_amount?: number | null
          client_id: string
          completed_at?: string | null
          created_at?: string
          currency?: string
          error?: string | null
          financial_environment?: string
          id?: string
          payment_id: string
          provider_reference?: string | null
          status?: string
          task_id: string
        }
        Update: {
          amount?: number
          baseline_amount?: number | null
          client_id?: string
          completed_at?: string | null
          created_at?: string
          currency?: string
          error?: string | null
          financial_environment?: string
          id?: string
          payment_id?: string
          provider_reference?: string | null
          status?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_refunds_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "task_refunds_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_reopen_offers: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          id: string
          note: string | null
          proposed_by: string
          request_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id: string
          created_at?: string
          id?: string
          note?: string | null
          proposed_by: string
          request_id: string
          worker_id: string
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          id?: string
          note?: string | null
          proposed_by?: string
          request_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_reopen_offers_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "task_reopen_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      task_reopen_requests: {
        Row: {
          amount: number | null
          amount_by: string | null
          client_id: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          id: string
          new_task_id: string | null
          post_id: string | null
          scope: string
          status: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          amount_by?: string | null
          client_id: string
          created_at?: string
          deadline?: string | null
          decided_at?: string | null
          declined_by?: string | null
          id?: string
          new_task_id?: string | null
          post_id?: string | null
          scope: string
          status?: string
          task_id: string
          worker_id: string
        }
        Update: {
          amount?: number | null
          amount_by?: string | null
          client_id?: string
          created_at?: string
          deadline?: string | null
          decided_at?: string | null
          declined_by?: string | null
          id?: string
          new_task_id?: string | null
          post_id?: string | null
          scope?: string
          status?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_reopen_requests_new_task_id_fkey"
            columns: ["new_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_reopen_requests_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "pending_task_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_reopen_requests_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_templates: {
        Row: {
          client_id: string
          configuration: NonNullable<Json>
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          configuration: NonNullable<Json>
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          configuration?: NonNullable<Json>
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_templates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      task_time_entries: {
        Row: {
          ended_at: string | null
          id: string
          started_at: string
          task_id: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          ended_at?: string | null
          id?: string
          started_at?: string
          task_id: string
          worker_id: string
        }
        Update: {
          ended_at?: string | null
          id?: string
          started_at?: string
          task_id?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_time_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_time_slots: {
        Row: {
          created_at: string
          id: string
          starts_at: string
          task_id: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          starts_at: string
          task_id: string
          timezone: string
        }
        Update: {
          created_at?: string
          id?: string
          starts_at?: string
          task_id?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_time_slots_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        ComputedFields: never
        Insert: {
          active_negotiation_id?: string | null
          approved_price?: number | null
          auto_approved_at?: string | null
          cancellation_fee?: number | null
          cancellation_fee_rate?: number | null
          cancellation_worker_amount?: number | null
          cancelled_at?: string | null
          category: string
          client_id: string
          client_overdue_read_at?: string | null
          created_at?: string
          deadline?: string | null
          delivered_final_at?: string | null
          description: string
          dispute_deadline?: string | null
          dispute_raised_by?: string | null
          dispute_reason?: string | null
          expired_at?: string | null
          finalized_price?: number | null
          financial_environment?: string
          flagged_for_admin?: boolean
          hourly_charge_attempts?: number
          hourly_charge_status?: string | null
          hourly_rate?: number | null
          hours_approved_at?: string | null
          hours_worked?: number | null
          id?: string
          is_premium?: boolean
          lock_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_hours?: number | null
          max_price?: number | null
          min_price?: number | null
          paid_at?: string | null
          payment_confirmed_by?: string | null
          payment_reference?: string | null
          platform_fee?: number | null
          preferred_worker_id?: string | null
          premium?: boolean
          premium_selected_worker_id?: string | null
          price?: number
          pricing_review_comment?: string | null
          pricing_reviewed_at?: string | null
          pricing_reviewed_by?: string | null
          pricing_tier?: never
          pricing_type?: string
          project_protection?: boolean
          protection_fee?: number | null
          received_payment_amount?: number | null
          received_payment_currency?: string | null
          refund_amount?: number | null
          refund_status?: string | null
          rehire_comment?: string | null
          rejected_at?: string | null
          revision_note?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          support_alerted_at?: string | null
          tags?: string[]
          taken_down_at?: string | null
          taken_down_by?: string | null
          taken_down_reason?: string | null
          title: string
          urgent?: boolean
          worker_revision_proposal?: string | null
          worker_revision_proposed_at?: string | null
          would_rehire?: boolean | null
        }
        Update: {
          active_negotiation_id?: string | null
          approved_price?: number | null
          auto_approved_at?: string | null
          cancellation_fee?: number | null
          cancellation_fee_rate?: number | null
          cancellation_worker_amount?: number | null
          cancelled_at?: string | null
          category?: string
          client_id?: string
          client_overdue_read_at?: string | null
          created_at?: string
          deadline?: string | null
          delivered_final_at?: string | null
          description?: string
          dispute_deadline?: string | null
          dispute_raised_by?: string | null
          dispute_reason?: string | null
          expired_at?: string | null
          finalized_price?: number | null
          financial_environment?: string
          flagged_for_admin?: boolean
          hourly_charge_attempts?: number
          hourly_charge_status?: string | null
          hourly_rate?: number | null
          hours_approved_at?: string | null
          hours_worked?: number | null
          id?: string
          is_premium?: boolean
          lock_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_hours?: number | null
          max_price?: number | null
          min_price?: number | null
          paid_at?: string | null
          payment_confirmed_by?: string | null
          payment_reference?: string | null
          platform_fee?: number | null
          preferred_worker_id?: string | null
          premium?: boolean
          premium_selected_worker_id?: string | null
          price?: number
          pricing_review_comment?: string | null
          pricing_reviewed_at?: string | null
          pricing_reviewed_by?: string | null
          pricing_tier?: never
          pricing_type?: string
          project_protection?: boolean
          protection_fee?: number | null
          received_payment_amount?: number | null
          received_payment_currency?: string | null
          refund_amount?: number | null
          refund_status?: string | null
          rehire_comment?: string | null
          rejected_at?: string | null
          revision_note?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          support_alerted_at?: string | null
          tags?: string[]
          taken_down_at?: string | null
          taken_down_by?: string | null
          taken_down_reason?: string | null
          title?: string
          urgent?: boolean
          worker_revision_proposal?: string | null
          worker_revision_proposed_at?: string | null
          would_rehire?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_active_negotiation_id_fkey"
            columns: ["active_negotiation_id"]
            isOneToOne: false
            referencedRelation: "task_negotiations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "tasks_locked_by_fkey"
            columns: ["locked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "tasks_preferred_worker_id_fkey"
            columns: ["preferred_worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "tasks_premium_selected_worker_id_fkey"
            columns: ["premium_selected_worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_team_roles: {
        Row: {
          team_role: Database["public"]["Enums"]["team_role"]
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          team_role: Database["public"]["Enums"]["team_role"]
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          team_role?: Database["public"]["Enums"]["team_role"]
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      verification_reminders: {
        Row: {
          body: string
          cleared_at: string | null
          created_at: string
          id: string
          read_at: string | null
          reminder_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          cleared_at?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          reminder_date?: string
          user_id: string
        }
        Update: {
          body?: string
          cleared_at?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          reminder_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_reminders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      wallet_commission_settings: {
        Row: {
          commission_type: string | null
          commission_value: number | null
          id: boolean
        }
        ComputedFields: never
        Insert: {
          commission_type?: string | null
          commission_value?: number | null
          id?: boolean
        }
        Update: {
          commission_type?: string | null
          commission_value?: number | null
          id?: boolean
        }
        Relationships: []
      }
      whop_event_receipts: {
        Row: {
          attempts: number
          body_hash: string
          created_at: string
          event_id: string
          event_timestamp: string | null
          event_type: string
          lease_until: string
          processed_at: string | null
          safety_account: string | null
          safety_scope: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body_hash: string
          created_at?: string
          event_id: string
          event_timestamp?: string | null
          event_type: string
          lease_until: string
          processed_at?: string | null
          safety_account?: string | null
          safety_scope?: string | null
          state: string
        }
        Update: {
          attempts?: number
          body_hash?: string
          created_at?: string
          event_id?: string
          event_timestamp?: string | null
          event_type?: string
          lease_until?: string
          processed_at?: string | null
          safety_account?: string | null
          safety_scope?: string | null
          state?: string
        }
        Relationships: []
      }
      whop_financial_hold_events: {
        Row: {
          active: boolean
          id: string
          reason: string
          recorded_at: string
          reference: string
          reviewed_by: string | null
          scope: string
          task_id: string | null
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          active: boolean
          id?: string
          reason: string
          recorded_at?: string
          reference: string
          reviewed_by?: string | null
          scope?: string
          task_id?: string | null
          worker_id?: string | null
        }
        Update: {
          active?: boolean
          id?: string
          reason?: string
          recorded_at?: string
          reference?: string
          reviewed_by?: string | null
          scope?: string
          task_id?: string | null
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whop_financial_hold_events_reference_fkey"
            columns: ["reference"]
            isOneToOne: false
            referencedRelation: "whop_financial_holds"
            referencedColumns: ["reference"]
          },
        ]
      }
      whop_financial_holds: {
        Row: {
          active: boolean
          hold_revision: string
          reason: string
          reference: string
          scope: string
          task_id: string | null
          updated_at: string
          worker_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          hold_revision?: string
          reason: string
          reference: string
          scope?: string
          task_id?: string | null
          updated_at?: string
          worker_id?: string | null
        }
        Update: {
          active?: boolean
          hold_revision?: string
          reason?: string
          reference?: string
          scope?: string
          task_id?: string | null
          updated_at?: string
          worker_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whop_financial_holds_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whop_financial_holds_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      whop_legacy_profiles: {
        Row: {
          archived_at: string
          reason: string
          snapshot: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string
          reason?: string
          snapshot: NonNullable<Json>
          user_id: string
        }
        Update: {
          archived_at?: string
          reason?: string
          snapshot?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      whop_payment_references: {
        Row: {
          created_at: string
          financial_environment: string
          reference: string
          target_id: string
          target_kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          financial_environment?: string
          reference: string
          target_id: string
          target_kind: string
        }
        Update: {
          created_at?: string
          financial_environment?: string
          reference?: string
          target_id?: string
          target_kind?: string
        }
        Relationships: []
      }
      whop_production_control: {
        Row: {
          approval_note: string | null
          approved_at: string | null
          launch_mode: string
          money_enabled: boolean
          singleton: boolean
          test_accounts: string[]
          test_max_payment: number | null
          test_until: string | null
        }
        ComputedFields: never
        Insert: {
          approval_note?: string | null
          approved_at?: string | null
          launch_mode?: string
          money_enabled?: boolean
          singleton?: boolean
          test_accounts?: string[]
          test_max_payment?: number | null
          test_until?: string | null
        }
        Update: {
          approval_note?: string | null
          approved_at?: string | null
          launch_mode?: string
          money_enabled?: boolean
          singleton?: boolean
          test_accounts?: string[]
          test_max_payment?: number | null
          test_until?: string | null
        }
        Relationships: []
      }
      whop_webhook_inbox: {
        Row: {
          body_hash: string
          event_id: string
          event_timestamp: string | null
          event_type: string
          payload: NonNullable<Json>
          received_at: string
          state: string
        }
        ComputedFields: never
        Insert: {
          body_hash: string
          event_id: string
          event_timestamp?: string | null
          event_type: string
          payload: NonNullable<Json>
          received_at?: string
          state?: string
        }
        Update: {
          body_hash?: string
          event_id?: string
          event_timestamp?: string | null
          event_type?: string
          payload?: NonNullable<Json>
          received_at?: string
          state?: string
        }
        Relationships: []
      }
      worker_monthly_task_access: {
        Row: {
          created_at: string
          month_start: string
          task_ids: string[]
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          month_start: string
          task_ids?: string[]
          worker_id: string
        }
        Update: {
          created_at?: string
          month_start?: string
          task_ids?: string[]
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_monthly_task_access_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      worker_notifications: {
        Row: {
          body: string
          cleared_at: string | null
          created_at: string
          id: string
          in_app: boolean
          kind: string
          negotiation_id: string | null
          read_at: string | null
          task_id: string
          title: string
          worker_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          cleared_at?: string | null
          created_at?: string
          id?: string
          in_app?: boolean
          kind: string
          negotiation_id?: string | null
          read_at?: string | null
          task_id: string
          title: string
          worker_id: string
        }
        Update: {
          body?: string
          cleared_at?: string | null
          created_at?: string
          id?: string
          in_app?: boolean
          kind?: string
          negotiation_id?: string | null
          read_at?: string | null
          task_id?: string
          title?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worker_notifications_negotiation_id_fkey"
            columns: ["negotiation_id"]
            isOneToOne: false
            referencedRelation: "task_negotiations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_notifications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "worker_notifications_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
    }
    Views: {
      support_identities: {
        Row: {
          email: string | null
          name: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      accept_reopen_price: {
        Args: { _request_id: string }
        Returns: {
          amount: number | null
          amount_by: string | null
          client_id: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          id: string
          new_task_id: string | null
          post_id: string | null
          scope: string
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_reopen_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      accept_terms: { Args: Record<PropertyKey, never>; Returns: string }
      account_export: { Args: { _uid: string }; Returns: Json }
      account_obligations: { Args: { _uid: string }; Returns: Json }
      account_settings: {
        Args: { action: string; payload?: Json }
        Returns: Json
      }
      account_settings_view: { Args: { _uid: string }; Returns: Json }
      activate_employee_profile: {
        Args: {
          accepted: boolean
          chosen: Database["public"]["Enums"]["app_role"]
          country_code: string
          display_name: string
          region: string
        }
        Returns: undefined
      }
      activate_task_blueprint_internal: {
        Args: { _task_id: string }
        Returns: undefined
      }
      active_push_subscriptions: {
        Args: { _user_id: string }
        Returns: {
          auth: string
          endpoint: string
          id: string
          p256dh: string
        }[]
      }
      active_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      add_dispute_evidence: {
        Args: { _task_id: string; _url: string }
        Returns: {
          created_at: string
          file_name: string | null
          file_path: string | null
          id: string
          party: string
          task_id: string
          url: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "dispute_evidence_links"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_dispute_evidence_file: {
        Args: { _name: string; _path: string; _task_id: string }
        Returns: {
          created_at: string
          file_name: string | null
          file_path: string | null
          id: string
          party: string
          task_id: string
          url: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "dispute_evidence_links"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_task_recording: {
        Args: { _label?: string; _task_id: string; _url: string }
        Returns: {
          created_at: string
          id: string
          label: string | null
          party: string
          task_id: string
          url: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_recordings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_activity_list: {
        Args: { _action_type?: string; _admin_id?: string; _page?: number }
        Returns: Json
      }
      admin_ban_user: {
        Args: { _reason: string; _user_id: string }
        Returns: undefined
      }
      admin_deletion_requests: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_direct_threads: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_dto_waitlist: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_employee_activity: {
        Args: { _employee: string; _page?: number }
        Returns: Json
      }
      admin_feature_flags: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_financial_holds: { Args: { _page?: number }; Returns: Json }
      admin_flagged_messages: { Args: { _page?: number }; Returns: Json }
      admin_founding_audit: { Args: { _user: string }; Returns: Json }
      admin_founding_backfill_preview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_founding_memberships: {
        Args: {
          _from?: string
          _page?: number
          _role?: string
          _search?: string
          _status?: string
          _to?: string
        }
        Returns: Json
      }
      admin_founding_overview: { Args: { _search?: string }; Returns: Json }
      admin_funnel_report: { Args: { _days?: number }; Returns: Json }
      admin_hourly_award: {
        Args: { _award: number; _claim: string; _reason: string }
        Returns: string
      }
      admin_hourly_incident: {
        Args: { _attribution: string; _id: string; _note: string }
        Returns: undefined
      }
      admin_hourly_misses: { Args: { _page?: number }; Returns: Json }
      admin_identity_verification_queue: {
        Args: { _page?: number }
        Returns: Json
      }
      admin_mark_task_paid: {
        Args: { _note?: string; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_mark_verified: { Args: { _user_id: string }; Returns: undefined }
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_payout_reconciliation: {
        Args: { _open?: boolean; _page?: number }
        Returns: Json
      }
      admin_payout_requests: { Args: { _page?: number }; Returns: Json }
      admin_payout_restricted_workers: {
        Args: { _page?: number }
        Returns: Json
      }
      admin_reconcile_payout: {
        Args: { _action: string; _id: string; _reason: string }
        Returns: {
          amount: number
          completed_at: string | null
          completed_by: string | null
          completed_by_email: string | null
          currency: string
          failed_at: string | null
          failure_reason: string | null
          financial_environment: string
          id: string
          payout_preference: string
          provider_status: string | null
          reconciliation_reason: string | null
          reconciliation_required: boolean
          recovery_transfer_id: string | null
          requested_at: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          reversed_at: string | null
          status: string
          updated_at: string
          wallet_restored_at: string | null
          whop_payout_id: string | null
          whop_transfer_id: string | null
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payout_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_report_list: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_resend_founding_welcome: {
        Args: { _user: string }
        Returns: undefined
      }
      admin_resolve_dispute: {
        Args: {
          _action: string
          _client_amount?: number
          _note?: string
          _task_id: string
          _worker_amount?: number
        }
        Returns: {
          action: string
          admin_email: string
          admin_id: string
          admin_name: string
          client_amount: number
          created_at: string
          id: string
          note: string | null
          payment_state: string
          task_id: string
          worker_amount: number
        }
        SetofOptions: {
          from: "*"
          to: "dispute_resolutions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_revenue_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_review_deletion_request: {
        Args: { _decision: string; _id: string; _note?: string }
        Returns: undefined
      }
      admin_review_founding_member: {
        Args: { _reason: string; _restore: boolean; _user: string }
        Returns: undefined
      }
      admin_review_identity_verification: {
        Args: { _reason?: string; _submission_id: string; _verified: boolean }
        Returns: {
          file_path: string
          id: string
          note: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "identity_verification_submissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_review_task_pricing: {
        Args: {
          _action: string
          _approved_price?: number
          _comment?: string
          _task_id: string
        }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_run_founding_backfill: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      admin_save_feature_flag: {
        Args: {
          _audience: string
          _description: string
          _enabled: boolean
          _ends_at: string
          _key: string
          _name: string
          _requires_pro: boolean
          _roles: string[]
          _starts_at: string
        }
        Returns: undefined
      }
      admin_set_admin: {
        Args: { _make_admin: boolean; _user_id: string }
        Returns: undefined
      }
      admin_set_community_exclusion: {
        Args: { _excluded: boolean; _reason: string; _user: string }
        Returns: undefined
      }
      admin_set_connecting_flag: {
        Args: { _enabled: boolean; _key: string }
        Returns: undefined
      }
      admin_set_feature_user: {
        Args: { _add: boolean; _email: string; _key: string }
        Returns: undefined
      }
      admin_set_founding_campaign: {
        Args: {
          _client_cap: number
          _completed: boolean
          _enabled: boolean
          _worker_cap: number
        }
        Returns: undefined
      }
      admin_set_founding_membership: {
        Args: { _action: string; _reason: string; _user: string }
        Returns: undefined
      }
      admin_set_payment_method: {
        Args: { _on_file: boolean; _user_id: string }
        Returns: undefined
      }
      admin_set_plan: {
        Args: { _plan: string; _user_id: string }
        Returns: undefined
      }
      admin_set_premium_membership: {
        Args: { _active: boolean; _expires_at?: string; _user_id: string }
        Returns: undefined
      }
      admin_set_team_role: {
        Args: {
          _team_role?: Database["public"]["Enums"]["team_role"]
          _user_id: string
        }
        Returns: undefined
      }
      admin_set_user_access: {
        Args: { _revoked: boolean; _user_id: string }
        Returns: undefined
      }
      admin_set_user_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: undefined
      }
      admin_suggestions: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_support_tickets: { Args: { _status?: string }; Returns: Json }
      admin_take_down_task: {
        Args: { _reason: string; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_task_detail: { Args: { _task_id: string }; Returns: Json }
      admin_task_list: {
        Args: { _from?: string; _page?: number; _status?: string; _to?: string }
        Returns: Json
      }
      admin_update_support_ticket: {
        Args: { _reply?: string; _status: string; _ticket_id: string }
        Returns: {
          attachment_path: string | null
          category: string
          created_at: string
          description: string
          id: string
          status: string
          subject: string
          ticket_code: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "support_tickets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_user_list: {
        Args: { _page: number; _search: string }
        Returns: Json
      }
      admin_users: {
        Args: {
          _export?: boolean
          _page?: number
          _role?: string
          _search?: string
          _sort?: string
          _verification?: string
        }
        Returns: Json
      }
      answer_rehire_question: {
        Args: { _comment?: string; _task_id: string; _would_rehire: boolean }
        Returns: undefined
      }
      approve_dispute_settlement: {
        Args: { _note: string; _task_id: string }
        Returns: string
      }
      approve_hourly_hours: {
        Args: { _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      approve_task_completion: {
        Args: { _task_id: string; _would_rehire: boolean }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assert_finance_step_up: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      assert_worker_financial_clearance: {
        Args: { _worker_id: string }
        Returns: undefined
      }
      assert_workspace_access: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      attach_post_blueprint_internal: {
        Args: { _post_id: string; _task_id: string }
        Returns: string
      }
      authorize_dispute_settlement_resume: {
        Args: { _id: string; _note: string }
        Returns: {
          approved_at: string
          approved_by: string
          client_refund: number
          credit_delta: number
          id: string
          note: string
          payment_id: string
          provider_refund_id: string | null
          refund_delta: number
          refund_id: string | null
          resolution_id: string
          settled_at: string | null
          state: string
          task_id: string
          worker_fee: number
          worker_gross: number
          worker_id: string
          worker_net: number
        }
        SetofOptions: {
          from: "*"
          to: "dispute_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      auto_approve_overdue_submissions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      award_founding_backlog: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      award_founding_membership_if_eligible: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      begin_dispute_settlement_internal: {
        Args: { _actor: string; _id: string }
        Returns: {
          approved_at: string
          approved_by: string
          client_refund: number
          credit_delta: number
          id: string
          note: string
          payment_id: string
          provider_refund_id: string | null
          refund_delta: number
          refund_id: string | null
          resolution_id: string
          settled_at: string | null
          state: string
          task_id: string
          worker_fee: number
          worker_gross: number
          worker_id: string
          worker_net: number
        }
        SetofOptions: {
          from: "*"
          to: "dispute_settlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      begin_hourly_charge_internal: {
        Args: { _client_id: string; _task_id: string }
        Returns: Json
      }
      begin_hourly_payment: {
        Args: { _id: string; _user: string }
        Returns: Json
      }
      book_task_call: {
        Args: { _slot_id: string }
        Returns: {
          client_id: string
          created_at: string
          id: string
          meeting_link: string | null
          scheduled_at: string
          slot_id: string | null
          status: string
          task_id: string
          timezone: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "scheduled_calls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      browse_rated_workers: {
        Args: { _min_rating?: number; _page?: number }
        Returns: Json
      }
      can_read_negotiation: { Args: { _id: string }; Returns: boolean }
      can_read_task_thread: { Args: { _task_id: string }; Returns: boolean }
      can_view_profile: { Args: { _target: string }; Returns: boolean }
      cancellation_fee_rate: {
        Args: { _assigned_at: string; _at: string; _deadline: string }
        Returns: number
      }
      cancellation_terms_internal: { Args: { _task_id: string }; Returns: Json }
      check_payment_method_removal: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      check_request_access: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      claim_dispute_refund_attempt: {
        Args: { _id: string }
        Returns: undefined
      }
      claim_pro_upsell: { Args: Record<PropertyKey, never>; Returns: boolean }
      claim_whop_event: {
        Args: { _hash: string; _id: string; _timestamp: string; _type: string }
        Returns: boolean
      }
      claim_whop_payment: {
        Args: { _id: string; _kind: string; _reference: string }
        Returns: boolean
      }
      claim_worker_safety_event: {
        Args: {
          _account: string
          _hash: string
          _id: string
          _scope: string
          _timestamp: string
          _type: string
        }
        Returns: boolean
      }
      clean_task_configuration: { Args: { _config: Json }; Returns: Json }
      clear_all_worker_notifications: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      client_activity_records: {
        Args: {
          _event?: string
          _from?: string
          _oldest?: boolean
          _page?: number
          _search?: string
          _status?: string
          _to?: string
        }
        Returns: Json
      }
      client_cancel_finalized_task: {
        Args: { _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      client_cancel_task: {
        Args: { _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      client_edit_task: {
        Args: {
          _deadline: string
          _description: string
          _task_id: string
          _title: string
        }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      client_plan_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      client_public_profile: { Args: { _client_id: string }; Returns: Json }
      client_quote_access: { Args: { _uid: string }; Returns: boolean }
      client_spending_records: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      client_tools_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      client_unreconciled_payment_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      close_quote_request: {
        Args: { _quote_id: string }
        Returns: {
          accepted_worker_id: string | null
          brief: string
          budget_band: string | null
          category: string
          client_id: string
          closed_at: string | null
          created_at: string
          deliverables: string
          featured: boolean
          goals: string
          id: string
          reference_url: string | null
          requirements: string | null
          start_date: string | null
          status: string
          tags: string[]
          target_date: string | null
          title: string
        }
        SetofOptions: {
          from: "*"
          to: "quote_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      close_revision_round: {
        Args: { _approve: boolean; _note?: string; _round_id: string }
        Returns: {
          client_id: string
          created_at: string
          decided_at: string | null
          decision_note: string | null
          id: string
          initiated_by: string
          request_note: string
          responded_at: string | null
          response_note: string | null
          response_url: string | null
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "revision_rounds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      community_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      complete_missing_country: { Args: { _country: string }; Returns: string }
      configure_fixed_call: {
        Args: { _post: string; _required: boolean; _url: string }
        Returns: undefined
      }
      confirm_blueprint: {
        Args: { _blueprint_id: string }
        Returns: {
          agreed_at: string | null
          ai_model: string
          analysis: NonNullable<Json>
          blueprint_hash: string
          budget_cents: number
          client_confirmed_at: string | null
          client_confirmed_hash: string | null
          client_id: string
          confidence: number
          config_version: string
          created_at: string
          currency: string
          deadline: string | null
          id: string
          input_hash: string
          prompt_version: string
          status: string
          task_id: string
          timezone: string
          total_hours: number
          version: number
          work_packages: NonNullable<Json>
          worker_accepted_at: string | null
          worker_accepted_hash: string | null
          worker_id: string | null
          workload_ratio: number | null
        }
        SetofOptions: {
          from: "*"
          to: "project_blueprints"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_blueprint_internal: {
        Args: { _blueprint_id: string; _uid: string }
        Returns: {
          agreed_at: string | null
          ai_model: string
          analysis: NonNullable<Json>
          blueprint_hash: string
          budget_cents: number
          client_confirmed_at: string | null
          client_confirmed_hash: string | null
          client_id: string
          confidence: number
          config_version: string
          created_at: string
          currency: string
          deadline: string | null
          id: string
          input_hash: string
          prompt_version: string
          status: string
          task_id: string
          timezone: string
          total_hours: number
          version: number
          work_packages: NonNullable<Json>
          worker_accepted_at: string | null
          worker_accepted_hash: string | null
          worker_id: string | null
          workload_ratio: number | null
        }
        SetofOptions: {
          from: "*"
          to: "project_blueprints"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_dispute_refund_internal: {
        Args: { _id: string; _reference: string }
        Returns: undefined
      }
      confirm_payment_method_internal: {
        Args: { _on_file: boolean; _user_id: string }
        Returns: undefined
      }
      confirm_pro_payment_internal: {
        Args: { _active: boolean; _user_id: string }
        Returns: undefined
      }
      confirm_task_budget: {
        Args: { _proposal_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_task_payment_internal: {
        Args: {
          _actor: string
          _amount: number
          _reference: string
          _task_id: string
        }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      connecting_earning: { Args: { _id: string }; Returns: Json }
      connecting_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      create_journey_share: { Args: { _task_id: string }; Returns: string }
      create_paid_task_internal: {
        Args: { _amount: number; _post_id: string; _reference: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_quote_request: {
        Args: {
          _brief: string
          _budget_band?: string
          _category: string
          _deliverables: string
          _goals: string
          _reference_url?: string
          _requirements?: string
          _start_date?: string
          _tags?: string[]
          _target_date?: string
          _title: string
        }
        Returns: {
          accepted_worker_id: string | null
          brief: string
          budget_band: string | null
          category: string
          client_id: string
          closed_at: string | null
          created_at: string
          deliverables: string
          featured: boolean
          goals: string
          id: string
          reference_url: string | null
          requirements: string | null
          start_date: string | null
          status: string
          tags: string[]
          target_date: string | null
          title: string
        }
        SetofOptions: {
          from: "*"
          to: "quote_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_task_agreement_internal: {
        Args: { _source: string; _task_id: string; _worker_id: string }
        Returns: {
          client_agreed_at: string | null
          client_id: string
          client_name: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          description: string
          id: string
          price: number
          source: string
          status: string
          task_id: string
          title: string
          worker_agreed_at: string | null
          worker_id: string
          worker_name: string
        }
        SetofOptions: {
          from: "*"
          to: "task_agreements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      credit_extra_charge_internal: {
        Args: { _charge_id: string }
        Returns: undefined
      }
      current_plan: { Args: Record<PropertyKey, never>; Returns: string }
      current_team_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["team_role"]
      }
      current_worker_task_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      decide_extra_charge: {
        Args: { _approve: boolean; _charge_id: string }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          description: string
          extra_charge_amount: number
          id: string
          proposed_by: string
          proposer_role: string
          status: string
          task_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_extra_charges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_quote_offer: {
        Args: { _accept: boolean; _offer_id: string }
        Returns: {
          amount: number
          created_at: string
          decided_at: string | null
          details: string
          id: string
          post_id: string | null
          quote_request_id: string
          status: string
          task_id: string | null
          updated_at: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "quote_offers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_revision_round: {
        Args: { _accept: boolean; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_task_negotiation: {
        Args: { _accept: boolean; _negotiation_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decline_task_reopen: {
        Args: { _request_id: string }
        Returns: {
          amount: number | null
          amount_by: string | null
          client_id: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          id: string
          new_task_id: string | null
          post_id: string | null
          scope: string
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_reopen_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_task_template: { Args: { _id: string }; Returns: undefined }
      direct_message_unread: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      direct_thread: { Args: { _member_id?: string }; Returns: Json }
      dismiss_pro_upsell: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dispute_settlement_quote: { Args: { _task_id: string }; Returns: Json }
      dispute_window: { Args: Record<PropertyKey, never>; Returns: string }
      email_copy_recipient: {
        Args: { _new: Json; _old: Json; _op: string; _src: string }
        Returns: string
      }
      email_copy_recipient_base: {
        Args: { _new: Json; _old: Json; _op: string; _src: string }
        Returns: string
      }
      email_refire_window: { Args: Record<PropertyKey, never>; Returns: string }
      employee_delivery_result: {
        Args: {
          attempt: string
          detail: string
          employee_id: string
          outcome: string
        }
        Returns: undefined
      }
      expire_dashtask_posts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      fail_hourly_charge_internal: {
        Args: { _task_id: string }
        Returns: undefined
      }
      fail_hourly_payment: { Args: { _id: string }; Returns: undefined }
      fast_task_window: { Args: Record<PropertyKey, never>; Returns: string }
      feature_access_for: {
        Args: { _key: string; _user: string }
        Returns: boolean
      }
      feature_enabled: { Args: { _key: string }; Returns: boolean }
      ffo49_config: { Args: Record<PropertyKey, never>; Returns: Json }
      financial_record_is_live: {
        Args: { _id: string; _table: string }
        Returns: boolean
      }
      finish_dispute_settlement_checked: {
        Args: { _available_usd: number; _id: string; _refund_reference: string }
        Returns: undefined
      }
      finish_dispute_settlement_internal: {
        Args: { _id: string; _refund_reference?: string }
        Returns: undefined
      }
      finish_task_refund_internal: {
        Args: {
          _currency: string
          _error?: string
          _id: string
          _payment_id: string
          _refunded_amount: number
        }
        Returns: {
          amount: number
          baseline_amount: number | null
          client_id: string
          completed_at: string | null
          created_at: string
          currency: string
          error: string | null
          financial_environment: string
          id: string
          payment_id: string
          provider_reference: string | null
          status: string
          task_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_refunds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finish_whop_event: {
        Args: { _id: string; _ok: boolean }
        Returns: undefined
      }
      fixed_board: { Args: { _ids: string[] }; Returns: Json }
      fixed_decision: {
        Args: {
          _action: string
          _call_completed?: boolean
          _note?: string
          _price: number
          _task: string
          _worker: string
        }
        Returns: undefined
      }
      founding_backfill_plan: {
        Args: Record<PropertyKey, never>
        Returns: {
          proposed: number
          qualified_at: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }[]
      }
      founding_check: { Args: { _user: string }; Returns: Json }
      founding_close_if_full: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      founding_identity_key: { Args: { _email: string }; Returns: string }
      founding_log: {
        Args: {
          _action: string
          _by: string
          _from: string
          _reason: string
          _to: string
          _user: string
        }
        Returns: undefined
      }
      founding_role_for: {
        Args: { _user: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      founding_status: { Args: Record<PropertyKey, never>; Returns: Json }
      founding_welcome_dispatch: { Args: { _id: string }; Returns: undefined }
      generate_recurring_drafts_internal: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      has_feature_access: { Args: { feature_key: string }; Returns: boolean }
      has_premium_membership: { Args: { _user_id: string }; Returns: boolean }
      hourly_budget: { Args: { _project: string }; Returns: Json }
      hourly_carried_access: { Args: { _path: string }; Returns: boolean }
      hourly_change: {
        Args: {
          _deadline: string
          _extra: number
          _reason: string
          _task: string
        }
        Returns: string
      }
      hourly_complete_full: {
        Args: { _claim: string; _expected_total: number }
        Returns: string
      }
      hourly_completion_quote: { Args: { _claim: string }; Returns: Json }
      hourly_cutoff: { Args: { _task: string }; Returns: string }
      hourly_decide_change: {
        Args: {
          _approve: boolean
          _id: string
          _increase?: number
          _part: string
        }
        Returns: undefined
      }
      hourly_end: { Args: { _note: string; _task: string }; Returns: undefined }
      hourly_ensure: { Args: { _task: string }; Returns: undefined }
      hourly_items: {
        Args: { _admin?: boolean; _page?: number }
        Returns: Json
      }
      hourly_make_payment: {
        Args: { _amount: number; _claim: string; _kind: string }
        Returns: string
      }
      hourly_notice: {
        Args: {
          _detail: Json
          _kind: string
          _recipient?: string
          _task: string
        }
        Returns: undefined
      }
      hourly_reopen: {
        Args: {
          _deadline: string
          _hours: number
          _increase?: number
          _rate: number
          _scope: string
          _task: string
        }
        Returns: string
      }
      hourly_reopen_selected: {
        Args: {
          _deadline: string
          _files?: string[]
          _hours: number
          _increase?: number
          _rate: number
          _scope: string
          _task: string
        }
        Returns: string
      }
      hourly_request_guard: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      hourly_response: {
        Args: { _claim: string; _note: string }
        Returns: undefined
      }
      hourly_restriction: { Args: { _worker: string }; Returns: string }
      hourly_review: {
        Args: {
          _action: string
          _claim: string
          _contested?: number
          _reason?: string
        }
        Returns: string
      }
      hourly_seconds: { Args: { _task: string }; Returns: number }
      hourly_submit: {
        Args: {
          _difference?: string
          _evidence?: string
          _file?: string
          _hours: number
          _summary: string
          _task: string
          _url?: string
        }
        Returns: string
      }
      hourly_sync: { Args: { _task: string }; Returns: undefined }
      hourly_timer: {
        Args: {
          _action: string
          _note?: string
          _reason?: string
          _task: string
        }
        Returns: undefined
      }
      hourly_view: { Args: { _task: string }; Returns: Json }
      hourly_work_files: { Args: { _task: string }; Returns: Json }
      initialize_worker_task_access: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_blocked_between: { Args: { _a: string; _b: string }; Returns: boolean }
      is_drive_link: { Args: { _url: string }; Returns: boolean }
      is_finance_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_push_endpoint: { Args: { _url: string }; Returns: boolean }
      is_secure_link: { Args: { _url: string }; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_team_viewer: { Args: Record<PropertyKey, never>; Returns: boolean }
      join_dto_waitlist: {
        Args: {
          _can_work_on: string
          _country_code: string
          _email: string
          _experience: string
          _intro: string
          _phone: string
        }
        Returns: {
          can_work_on: string
          created_at: string
          email: string
          experience: string
          id: string
          intro: string
          phone: string
          phone_country_code: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "dto_waitlist"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      link_client_task_draft: {
        Args: { _id: string; _post_id?: string; _task_id?: string }
        Returns: undefined
      }
      live_financial_liability: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      live_money_enabled: { Args: Record<PropertyKey, never>; Returns: boolean }
      lock_task: {
        Args: { _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lock_task_to_worker_internal: {
        Args: { _task_id: string; _worker_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      manage_employee: { Args: { op: string; payload?: Json }; Returns: Json }
      mark_account_notifications: {
        Args: { _clear?: boolean; _id?: string }
        Returns: undefined
      }
      mark_all_worker_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_client_draft_notifications: {
        Args: { _clear?: boolean; _id?: string }
        Returns: undefined
      }
      mark_direct_messages_read: {
        Args: { _member_id?: string }
        Returns: undefined
      }
      mark_founding_seen: { Args: { _what: string }; Returns: undefined }
      mark_overdue_tasks_read: {
        Args: { _task_ids: string[] }
        Returns: string
      }
      mark_quote_notification_read: {
        Args: { _id: string }
        Returns: undefined
      }
      mark_task_delivered_final: {
        Args: { _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_task_messages_read: {
        Args: { _message_ids: string[] }
        Returns: undefined
      }
      mark_verification_reminder_read: {
        Args: { _id: string }
        Returns: undefined
      }
      mark_worker_notification_read: {
        Args: { _notification_id: string }
        Returns: undefined
      }
      member_directory: {
        Args: {
          _export?: boolean
          _main?: string
          _page?: number
          _plan?: string
          _role?: string
          _search?: string
          _sort?: string
          _status?: string
          _verification?: string
        }
        Returns: Json
      }
      members_connected: { Args: { _a: string; _b: string }; Returns: boolean }
      message_contact_flags: { Args: { _body: string }; Returns: string[] }
      milestone_eligible: { Args: { _price: number }; Returns: boolean }
      milestone_max_price: { Args: Record<PropertyKey, never>; Returns: number }
      milestone_notify: {
        Args: { _body: string; _kind: string; _task: string; _user: string }
        Returns: undefined
      }
      milestone_revision_limit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      milestone_task_worker: { Args: { _task_id: string }; Returns: string }
      milestone_valuation: { Args: { _task_id: string }; Returns: Json }
      money_start_allowed: {
        Args: { _amount?: number; _user: string }
        Returns: boolean
      }
      my_fixed_projects: { Args: Record<PropertyKey, never>; Returns: Json }
      my_journey_share: { Args: { _task_id: string }; Returns: string }
      my_login_sessions: { Args: Record<PropertyKey, never>; Returns: Json }
      my_scheduled_calls: { Args: Record<PropertyKey, never>; Returns: Json }
      my_track_record: { Args: Record<PropertyKey, never>; Returns: Json }
      my_worker_task_history: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      negotiation_conversations: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      normalized_task_tags: { Args: { _tags: string[] }; Returns: string[] }
      notification_allowed: {
        Args: { _channel: string; _kind: string; _user: string }
        Returns: boolean
      }
      notification_category: { Args: { _kind: string }; Returns: string }
      notification_category_keys: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      notify_account: {
        Args: {
          _body: string
          _kind: string
          _link: string
          _ref: string
          _title: string
          _user: string
        }
        Returns: undefined
      }
      offer_revision_round: {
        Args: { _note: string; _task_id: string; _url?: string }
        Returns: {
          client_id: string
          created_at: string
          decided_at: string | null
          decision_note: string | null
          id: string
          initiated_by: string
          request_note: string
          responded_at: string | null
          response_note: string | null
          response_url: string | null
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "revision_rounds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      open_task_board: { Args: { _fast?: boolean }; Returns: Json }
      payout_apply_internal: {
        Args: {
          _actor?: string
          _id: string
          _reason?: string
          _refs?: Json
          _to: string
        }
        Returns: {
          amount: number
          completed_at: string | null
          completed_by: string | null
          completed_by_email: string | null
          currency: string
          failed_at: string | null
          failure_reason: string | null
          financial_environment: string
          id: string
          payout_preference: string
          provider_status: string | null
          reconciliation_reason: string | null
          reconciliation_required: boolean
          recovery_transfer_id: string | null
          requested_at: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          reversed_at: string | null
          status: string
          updated_at: string
          wallet_restored_at: string | null
          whop_payout_id: string | null
          whop_transfer_id: string | null
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payout_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      payout_country_rule: {
        Args: { _country: string; _state: string }
        Returns: string[]
      }
      payout_country_status: {
        Args: { _country: string; _state: string }
        Returns: string
      }
      payout_finish_internal: {
        Args: { _completed: boolean; _id: string; _reason: string }
        Returns: {
          amount: number
          completed_at: string | null
          completed_by: string | null
          completed_by_email: string | null
          currency: string
          failed_at: string | null
          failure_reason: string | null
          financial_environment: string
          id: string
          payout_preference: string
          provider_status: string | null
          reconciliation_reason: string | null
          reconciliation_required: boolean
          recovery_transfer_id: string | null
          requested_at: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          reversed_at: string | null
          status: string
          updated_at: string
          wallet_restored_at: string | null
          whop_payout_id: string | null
          whop_transfer_id: string | null
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payout_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      payout_flag_internal: {
        Args: { _id: string; _provider_status?: string; _reason: string }
        Returns: {
          amount: number
          completed_at: string | null
          completed_by: string | null
          completed_by_email: string | null
          currency: string
          failed_at: string | null
          failure_reason: string | null
          financial_environment: string
          id: string
          payout_preference: string
          provider_status: string | null
          reconciliation_reason: string | null
          reconciliation_required: boolean
          recovery_transfer_id: string | null
          requested_at: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          reversed_at: string | null
          status: string
          updated_at: string
          wallet_restored_at: string | null
          whop_payout_id: string | null
          whop_transfer_id: string | null
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payout_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      payout_mark_processing_internal: {
        Args: {
          _id: string
          _note: string
          _payout_id: string
          _transfer_id: string
        }
        Returns: {
          amount: number
          completed_at: string | null
          completed_by: string | null
          completed_by_email: string | null
          currency: string
          failed_at: string | null
          failure_reason: string | null
          financial_environment: string
          id: string
          payout_preference: string
          provider_status: string | null
          reconciliation_reason: string | null
          reconciliation_required: boolean
          recovery_transfer_id: string | null
          requested_at: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          reversed_at: string | null
          status: string
          updated_at: string
          wallet_restored_at: string | null
          whop_payout_id: string | null
          whop_transfer_id: string | null
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payout_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      payout_needs_review: {
        Args: {
          _flagged: boolean
          _requested_at: string
          _status: string
          _updated_at: string
        }
        Returns: boolean
      }
      payout_reminder_period: { Args: { _date: string }; Returns: string }
      payout_transition_allowed: {
        Args: { _from: string; _to: string }
        Returns: boolean
      }
      personal_inbox: {
        Args: { mark_seen?: boolean; message?: string; peer?: string }
        Returns: Json
      }
      plan_config: { Args: Record<PropertyKey, never>; Returns: Json }
      plan_month: { Args: Record<PropertyKey, never>; Returns: string }
      post_client_hourly_draft: {
        Args: { _configuration: Json; _draft_id: string; _worker_id?: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      post_hourly_task: {
        Args: {
          _category: string
          _deadline: string
          _description: string
          _max_hours: number
          _rate: number
          _tags?: string[]
          _title: string
          _urgent?: boolean
        }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      premium_task_workers: {
        Args: { _task_id: string }
        Returns: {
          matched_tags: string[]
          name: string
          payout_verified: boolean
          rating_avg: number
          user_id: string
          verified: boolean
        }[]
      }
      premium_worker_matches: {
        Args: { _task_id: string; _worker_id: string }
        Returns: boolean
      }
      prepare_extra_charge_checkout: {
        Args: { _charge_id: string; _origin: string }
        Returns: {
          charge_id: string
          checkout_id: string | null
          checkout_origin: string | null
          checkout_started_at: string | null
          checkout_url: string | null
          client_fee: number
          client_id: string
          created_at: string
          credited_at: string | null
          financial_environment: string
          gross_amount: number
          paid_at: string | null
          payment_reference: string | null
          task_id: string
          title: string
          total_amount: number
          worker_fee: number
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_extra_charge_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      prepare_recurring_occurrence: {
        Args: { _schedule_id: string }
        Returns: {
          cleared_at: string | null
          client_id: string
          configuration: NonNullable<Json>
          created_at: string
          deadline_at: string | null
          id: string
          occurrence_index: number | null
          post_id: string | null
          read_at: string | null
          schedule_id: string | null
          scheduled_at: string | null
          source_task_id: string | null
          status: string
          task_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "client_task_drafts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      preview_recurring_occurrences: {
        Args: {
          _end_local?: string
          _frequency: string
          _interval_days: number
          _max_occurrences?: number
          _next_index?: number
          _start_local: string
          _timezone: string
        }
        Returns: Json
      }
      profile_discoverable: { Args: { _target: string }; Returns: boolean }
      propose_extra_charge: {
        Args: { _amount: number; _description: string; _task_id: string }
        Returns: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          description: string
          extra_charge_amount: number
          id: string
          proposed_by: string
          proposer_role: string
          status: string
          task_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_extra_charges"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      propose_reopen_price: {
        Args: { _amount: number; _note?: string; _request_id: string }
        Returns: {
          amount: number | null
          amount_by: string | null
          client_id: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          id: string
          new_task_id: string | null
          post_id: string | null
          scope: string
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_reopen_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      propose_revision_round: {
        Args: { _note: string; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      propose_task_budget: {
        Args: { _amount: number; _call_id: string }
        Returns: {
          amount: number
          call_id: string
          client_id: string
          created_at: string
          decided_at: string | null
          id: string
          proposed_by: string
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_budget_proposals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      public_explore: { Args: Record<PropertyKey, never>; Returns: Json }
      public_journey: { Args: { _id: string }; Returns: Json }
      public_text: { Args: { _max: number; _t: string }; Returns: string }
      public_worker_rating: { Args: { _worker_id: string }; Returns: number }
      queue_whop_event: {
        Args: {
          _hash: string
          _id: string
          _payload: Json
          _timestamp: string
          _type: string
        }
        Returns: undefined
      }
      quote_access: { Args: { _user_id: string }; Returns: boolean }
      quote_center: { Args: Record<PropertyKey, never>; Returns: Json }
      rating_is_visible: {
        Args: { _created_at: string; _status: string }
        Returns: boolean
      }
      reconcile_whop_financial_hold: {
        Args: { _note: string; _reference: string }
        Returns: undefined
      }
      record_company_internal: {
        Args: { _reason: string; _reference: string }
        Returns: undefined
      }
      record_task_receipt_internal: {
        Args: {
          _amount: number
          _currency: string
          _reference: string
          _task_id: string
        }
        Returns: undefined
      }
      record_whop_company_review: {
        Args: { _reason: string; _reference: string }
        Returns: undefined
      }
      recurring_occurrence: {
        Args: {
          _days: number
          _frequency: string
          _index: number
          _start: string
          _timezone: string
        }
        Returns: string
      }
      recurring_task_discoverable: { Args: { _task: string }; Returns: boolean }
      reissue_open_blueprint_internal: {
        Args: { _task_id: string }
        Returns: string
      }
      reject_call_worker: {
        Args: { _call_id: string }
        Returns: {
          client_id: string
          created_at: string
          id: string
          meeting_link: string | null
          scheduled_at: string
          slot_id: string | null
          status: string
          task_id: string
          timezone: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "scheduled_calls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reject_reopen_price: {
        Args: { _request_id: string }
        Returns: {
          amount: number | null
          amount_by: string | null
          client_id: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          id: string
          new_task_id: string | null
          post_id: string | null
          scope: string
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_reopen_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      release_expired_locks: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      release_reviewed_account_hold: {
        Args: { _expected: string; _reason: string; _reference: string }
        Returns: undefined
      }
      remove_push_subscription: {
        Args: { _endpoint: string }
        Returns: undefined
      }
      report_task_hours: {
        Args: { _hours: number; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_revision_round: {
        Args: { _note: string; _task_id: string }
        Returns: {
          client_id: string
          created_at: string
          decided_at: string | null
          decision_note: string | null
          id: string
          initiated_by: string
          request_note: string
          responded_at: string | null
          response_note: string | null
          response_url: string | null
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "revision_rounds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_task_refund: {
        Args: { _task_id: string }
        Returns: {
          amount: number
          baseline_amount: number | null
          client_id: string
          completed_at: string | null
          created_at: string
          currency: string
          error: string | null
          financial_environment: string
          id: string
          payment_id: string
          provider_reference: string | null
          status: string
          task_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_refunds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_task_reopen: {
        Args: {
          _amount: number
          _deadline: string
          _scope: string
          _task_id: string
        }
        Returns: {
          amount: number | null
          amount_by: string | null
          client_id: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          id: string
          new_task_id: string | null
          post_id: string | null
          scope: string
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_reopen_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_withdrawal: {
        Args: { _amount: number }
        Returns: {
          amount: number
          completed_at: string | null
          completed_by: string | null
          completed_by_email: string | null
          currency: string
          failed_at: string | null
          failure_reason: string | null
          financial_environment: string
          id: string
          payout_preference: string
          provider_status: string | null
          reconciliation_reason: string | null
          reconciliation_required: boolean
          recovery_transfer_id: string | null
          requested_at: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          reversed_at: string | null
          status: string
          updated_at: string
          wallet_restored_at: string | null
          whop_payout_id: string | null
          whop_transfer_id: string | null
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payout_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      require_client_tools: { Args: { _pro?: boolean }; Returns: string }
      require_live_money: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      resolve_public_task: { Args: { _public_id: string }; Returns: string }
      respond_revision_round: {
        Args: { _note: string; _round_id: string; _url?: string }
        Returns: {
          client_id: string
          created_at: string
          decided_at: string | null
          decision_note: string | null
          id: string
          initiated_by: string
          request_note: string
          responded_at: string | null
          response_note: string | null
          response_url: string | null
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "revision_rounds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      respond_task_agreement: {
        Args: { _agree: boolean; _agreement_id: string }
        Returns: {
          client_agreed_at: string | null
          client_id: string
          client_name: string
          created_at: string
          deadline: string | null
          decided_at: string | null
          declined_by: string | null
          description: string
          id: string
          price: number
          source: string
          status: string
          task_id: string
          title: string
          worker_agreed_at: string | null
          worker_id: string
          worker_name: string
        }
        SetofOptions: {
          from: "*"
          to: "task_agreements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_milestone: {
        Args: { _feedback: string; _milestone_id: string; _verify: boolean }
        Returns: {
          acceptance_criteria: NonNullable<Json>
          allocation_cents: number
          blueprint_id: string
          client_id: string
          created_at: string
          depends_on: NonNullable<Json>
          description: string
          estimated_hours: number
          evidence_requirements: NonNullable<Json>
          expected_output: string
          id: string
          revision_rounds_used: number
          sequence: number
          status: string
          target_date: string | null
          task_id: string
          title: string
          verified_at: string | null
          work_package_ids: NonNullable<Json>
          work_value: number
          worker_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "blueprint_milestones"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_milestone_with_file: {
        Args: {
          _attachment_name: string
          _attachment_path: string
          _feedback: string
          _milestone_id: string
          _verify: boolean
        }
        Returns: {
          acceptance_criteria: NonNullable<Json>
          allocation_cents: number
          blueprint_id: string
          client_id: string
          created_at: string
          depends_on: NonNullable<Json>
          description: string
          estimated_hours: number
          evidence_requirements: NonNullable<Json>
          expected_output: string
          id: string
          revision_rounds_used: number
          sequence: number
          status: string
          target_date: string | null
          task_id: string
          title: string
          verified_at: string | null
          work_package_ids: NonNullable<Json>
          work_value: number
          worker_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "blueprint_milestones"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_post_blueprint: {
        Args: { _post_id: string }
        Returns: {
          blueprint: Json | null
          blueprint_reasons: NonNullable<Json>
          blueprint_reviewed_at: string | null
          blueprint_status: string
          category: string
          client_id: string
          created_at: string
          deadline: string
          description: string
          financial_environment: string
          id: string
          paid_at: string | null
          payment_reference: string | null
          platform_fee: number
          preferred_worker_id: string | null
          price: number
          public_preview: boolean
          quote_offer_id: string | null
          reopen_request_id: string | null
          status: string
          tags: string[]
          task_id: string | null
          title: string
          urgent: boolean
        }
        SetofOptions: {
          from: "*"
          to: "pending_task_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_submission: {
        Args: { _action: string; _comment?: string; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_window: { Args: Record<PropertyKey, never>; Returns: string }
      revoke_journey_share: { Args: { _id: string }; Returns: undefined }
      revoke_login_session: { Args: { _session_id: string }; Returns: boolean }
      save_client_profile: {
        Args: { _business_name: string; _typical_needs: string }
        Returns: undefined
      }
      save_client_profile_details: {
        Args: {
          _business_description: string
          _business_name: string
          _industry: string
          _typical_needs: string
        }
        Returns: undefined
      }
      save_no_pick_draft_internal: {
        Args: { _task_id: string }
        Returns: undefined
      }
      save_preferred_worker_note: {
        Args: { _note: string; _worker_id: string }
        Returns: undefined
      }
      save_professional_profile: {
        Args: {
          _bio: string
          _portfolio_url: string
          _skills?: string[]
          _years: number
        }
        Returns: undefined
      }
      save_push_subscription: {
        Args: {
          _auth: string
          _endpoint: string
          _p256dh: string
          _user_agent?: string
        }
        Returns: undefined
      }
      save_recurring_schedule: {
        Args: {
          _configuration: Json
          _end_local: string
          _frequency: string
          _id: string
          _interval_days: number
          _max_occurrences: number
          _name: string
          _start_local: string
          _timezone: string
        }
        Returns: {
          client_id: string
          configuration: NonNullable<Json>
          created_at: string
          end_local: string | null
          frequency: string
          id: string
          interval_days: number
          max_occurrences: number | null
          name: string
          next_index: number
          next_run_at: string | null
          start_local: string
          status: string
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "recurring_task_schedules"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_task_template: {
        Args: { _configuration: Json; _id: string; _name: string }
        Returns: {
          client_id: string
          configuration: NonNullable<Json>
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "task_templates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      scheduled_project_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      scheduling_task_board: { Args: Record<PropertyKey, never>; Returns: Json }
      select_premium_worker: {
        Args: { _task_id: string; _worker_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      select_rated_worker: {
        Args: { _task_id: string; _worker_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_direct_message: {
        Args: {
          _body: string
          _kind?: string
          _member_id: string
          _report_id?: string
        }
        Returns: {
          body: string
          created_at: string
          from_staff: boolean
          id: string
          kind: string
          member_id: string
          read_at: string | null
          report_id: string | null
          sender_id: string
          sender_name: string
        }
        SetofOptions: {
          from: "*"
          to: "direct_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_negotiation_message: {
        Args: { _body: string; _negotiation_id: string }
        Returns: {
          attachment_name: string | null
          attachment_path: string | null
          body: string
          contact_flagged: boolean
          created_at: string
          flag_reasons: string[]
          id: string
          negotiation_id: string | null
          sender_id: string
          sender_name: string
          task_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_quote_message: {
        Args: {
          _amount?: number
          _body: string
          _quote_id: string
          _worker_id: string
        }
        Returns: {
          body: string
          created_at: string
          id: string
          quote_request_id: string
          quoted_amount: number | null
          sender_id: string
          sender_name: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "quote_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_task_attachment: {
        Args: { _body?: string; _name: string; _path: string; _task_id: string }
        Returns: {
          attachment_name: string | null
          attachment_path: string | null
          body: string
          contact_flagged: boolean
          created_at: string
          flag_reasons: string[]
          id: string
          negotiation_id: string | null
          sender_id: string
          sender_name: string
          task_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_task_message: {
        Args: { _body: string; _task_id: string }
        Returns: {
          attachment_name: string | null
          attachment_path: string | null
          body: string
          contact_flagged: boolean
          created_at: string
          flag_reasons: string[]
          id: string
          negotiation_id: string | null
          sender_id: string
          sender_name: string
          task_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      session_is_active: { Args: Record<PropertyKey, never>; Returns: boolean }
      session_is_assured: { Args: Record<PropertyKey, never>; Returns: boolean }
      set_call_meeting_link: {
        Args: { _call_id: string; _link: string }
        Returns: {
          client_id: string
          created_at: string
          id: string
          meeting_link: string | null
          scheduled_at: string
          slot_id: string | null
          status: string
          task_id: string
          timezone: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "scheduled_calls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_favorite_worker: {
        Args: { _favorite: boolean; _worker_id: string }
        Returns: boolean
      }
      set_payout_preference: {
        Args: { _preference: string }
        Returns: undefined
      }
      set_post_public_preview: {
        Args: { _on: boolean; _post_id: string }
        Returns: undefined
      }
      set_preferred_worker: {
        Args: { _preferred: boolean; _worker_id: string }
        Returns: boolean
      }
      set_profile_avatar: { Args: { _path: string }; Returns: string }
      set_recurring_schedule_status: {
        Args: { _id: string; _status: string }
        Returns: undefined
      }
      set_task_preferred_worker: {
        Args: { _post_id: string; _task_id: string; _worker_id: string }
        Returns: undefined
      }
      set_task_protection: {
        Args: { _protect: boolean; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_task_public_listing: {
        Args: { _listed: boolean; _task_id: string }
        Returns: Json
      }
      set_task_time_slots: {
        Args: { _slots: Json; _task_id: string }
        Returns: number
      }
      set_task_timer: {
        Args: { _running: boolean; _task_id: string }
        Returns: undefined
      }
      set_whop_financial_hold: {
        Args: {
          _active: boolean
          _reason: string
          _reference: string
          _task_id: string
          _worker_id: string
        }
        Returns: undefined
      }
      settle_extra_charge_internal: {
        Args: {
          _amount: number
          _charge_id: string
          _checkout_id: string
          _currency: string
          _reference: string
        }
        Returns: undefined
      }
      settle_hourly_payment: {
        Args: { _amount: number; _id: string; _reference: string }
        Returns: undefined
      }
      settle_hourly_task_internal: {
        Args: { _amount: number; _reference: string; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settlement_funding_liability: {
        Args: { _task_id: string }
        Returns: number
      }
      start_client_draft_post: {
        Args: { _configuration: Json; _draft_id: string; _worker_id?: string }
        Returns: {
          blueprint: Json | null
          blueprint_reasons: NonNullable<Json>
          blueprint_reviewed_at: string | null
          blueprint_status: string
          category: string
          client_id: string
          created_at: string
          deadline: string
          description: string
          financial_environment: string
          id: string
          paid_at: string | null
          payment_reference: string | null
          platform_fee: number
          preferred_worker_id: string | null
          price: number
          public_preview: boolean
          quote_offer_id: string | null
          reopen_request_id: string | null
          status: string
          tags: string[]
          task_id: string | null
          title: string
          urgent: boolean
        }
        SetofOptions: {
          from: "*"
          to: "pending_task_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_quote_post: {
        Args: { _deadline: string; _offer_id: string }
        Returns: {
          blueprint: Json | null
          blueprint_reasons: NonNullable<Json>
          blueprint_reviewed_at: string | null
          blueprint_status: string
          category: string
          client_id: string
          created_at: string
          deadline: string
          description: string
          financial_environment: string
          id: string
          paid_at: string | null
          payment_reference: string | null
          platform_fee: number
          preferred_worker_id: string | null
          price: number
          public_preview: boolean
          quote_offer_id: string | null
          reopen_request_id: string | null
          status: string
          tags: string[]
          task_id: string | null
          title: string
          urgent: boolean
        }
        SetofOptions: {
          from: "*"
          to: "pending_task_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_reopen_post: {
        Args: { _deadline: string; _request_id: string }
        Returns: {
          blueprint: Json | null
          blueprint_reasons: NonNullable<Json>
          blueprint_reviewed_at: string | null
          blueprint_status: string
          category: string
          client_id: string
          created_at: string
          deadline: string
          description: string
          financial_environment: string
          id: string
          paid_at: string | null
          payment_reference: string | null
          platform_fee: number
          preferred_worker_id: string | null
          price: number
          public_preview: boolean
          quote_offer_id: string | null
          reopen_request_id: string | null
          status: string
          tags: string[]
          task_id: string | null
          title: string
          urgent: boolean
        }
        SetofOptions: {
          from: "*"
          to: "pending_task_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_task_negotiation: {
        Args: { _task_id: string }
        Returns: {
          accept_on_payment: boolean
          client_id: string
          decided_at: string | null
          expires_at: string
          id: string
          started_at: string
          status: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_negotiations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_task_post: {
        Args: {
          _category: string
          _deadline: string
          _description: string
          _price: number
          _tags?: string[]
          _title: string
          _urgent?: boolean
        }
        Returns: {
          blueprint: Json | null
          blueprint_reasons: NonNullable<Json>
          blueprint_reviewed_at: string | null
          blueprint_status: string
          category: string
          client_id: string
          created_at: string
          deadline: string
          description: string
          financial_environment: string
          id: string
          paid_at: string | null
          payment_reference: string | null
          platform_fee: number
          preferred_worker_id: string | null
          price: number
          public_preview: boolean
          quote_offer_id: string | null
          reopen_request_id: string | null
          status: string
          tags: string[]
          task_id: string | null
          title: string
          urgent: boolean
        }
        SetofOptions: {
          from: "*"
          to: "pending_task_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_task_refund_internal: {
        Args: { _baseline: number; _id: string }
        Returns: {
          amount: number
          baseline_amount: number | null
          client_id: string
          completed_at: string | null
          created_at: string
          currency: string
          error: string | null
          financial_environment: string
          id: string
          payment_id: string
          provider_reference: string | null
          status: string
          task_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_refunds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      store_blueprint_internal: {
        Args: { _blueprint: Json; _task_id: string }
        Returns: {
          agreed_at: string | null
          ai_model: string
          analysis: NonNullable<Json>
          blueprint_hash: string
          budget_cents: number
          client_confirmed_at: string | null
          client_confirmed_hash: string | null
          client_id: string
          confidence: number
          config_version: string
          created_at: string
          currency: string
          deadline: string | null
          id: string
          input_hash: string
          prompt_version: string
          status: string
          task_id: string
          timezone: string
          total_hours: number
          version: number
          work_packages: NonNullable<Json>
          worker_accepted_at: string | null
          worker_accepted_hash: string | null
          worker_id: string | null
          workload_ratio: number | null
        }
        SetofOptions: {
          from: "*"
          to: "project_blueprints"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      store_post_blueprint_internal: {
        Args: { _blueprint: Json; _post_id: string }
        Returns: {
          blueprint: Json | null
          blueprint_reasons: NonNullable<Json>
          blueprint_reviewed_at: string | null
          blueprint_status: string
          category: string
          client_id: string
          created_at: string
          deadline: string
          description: string
          financial_environment: string
          id: string
          paid_at: string | null
          payment_reference: string | null
          platform_fee: number
          preferred_worker_id: string | null
          price: number
          public_preview: boolean
          quote_offer_id: string | null
          reopen_request_id: string | null
          status: string
          tags: string[]
          task_id: string | null
          title: string
          urgent: boolean
        }
        SetofOptions: {
          from: "*"
          to: "pending_task_posts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_identity_verification: {
        Args: { _file_path: string; _note?: string }
        Returns: {
          file_path: string
          id: string
          note: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "identity_verification_submissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_milestone: {
        Args: {
          _file_path?: string
          _milestone_id: string
          _note: string
          _url: string
        }
        Returns: {
          acceptance_criteria: NonNullable<Json>
          allocation_cents: number
          blueprint_id: string
          client_id: string
          created_at: string
          depends_on: NonNullable<Json>
          description: string
          estimated_hours: number
          evidence_requirements: NonNullable<Json>
          expected_output: string
          id: string
          revision_rounds_used: number
          sequence: number
          status: string
          target_date: string | null
          task_id: string
          title: string
          verified_at: string | null
          work_package_ids: NonNullable<Json>
          work_value: number
          worker_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "blueprint_milestones"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_quote_offer: {
        Args: { _amount: number; _details: string; _quote_id: string }
        Returns: {
          amount: number
          created_at: string
          decided_at: string | null
          details: string
          id: string
          post_id: string | null
          quote_request_id: string
          status: string
          task_id: string | null
          updated_at: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "quote_offers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_task_for_pricing: {
        Args: {
          _category: string
          _deadline: string
          _description: string
          _max_price: number
          _min_price: number
          _task_id?: string
          _title: string
        }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_task_placement: {
        Args: {
          _category: string
          _deadline: string
          _description: string
          _max_price: number
          _min_price: number
          _premium?: boolean
          _project_protection?: boolean
          _tags?: string[]
          _task_id?: string
          _title: string
        }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_task_work: {
        Args: {
          _deliverable_file_path?: string
          _deliverable_text: string
          _deliverable_url: string
          _task_id: string
        }
        Returns: {
          deliverable_file_path: string | null
          deliverable_text: string | null
          deliverable_url: string | null
          id: string
          submitted_at: string
          task_id: string
          worker_id: string
        }
        SetofOptions: {
          from: "*"
          to: "submissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      switch_active_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      sync_all_reminders: { Args: Record<PropertyKey, never>; Returns: number }
      sync_deadline_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      sync_deadline_reminders_for: { Args: { _uid: string }; Returns: number }
      sync_hourly_work: { Args: Record<PropertyKey, never>; Returns: number }
      sync_phase_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      sync_phase_reminders_for: { Args: { _uid: string }; Returns: number }
      sync_verification_reminder: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      task_amount_due: { Args: { _task_id: string }; Returns: number }
      task_cancellation_quote: { Args: { _task_id: string }; Returns: Json }
      task_client_presence: {
        Args: { _task_ids: string[] }
        Returns: {
          client_name: string
          last_seen_at: string
          task_id: string
        }[]
      }
      task_conversations: { Args: Record<PropertyKey, never>; Returns: Json }
      task_is_public: { Args: { _task_id: string }; Returns: boolean }
      task_is_urgent: {
        Args: { _deadline: string; _posted: string; _urgent: boolean }
        Returns: boolean
      }
      task_marketplace_fee: { Args: { _price: number }; Returns: number }
      task_message_unread: {
        Args: Record<PropertyKey, never>
        Returns: {
          negotiation_id: string
          task_id: string
          unread: number
        }[]
      }
      task_phase_overview: {
        Args: { _task_ids: string[] }
        Returns: {
          sequence: number
          status: string
          task_id: string
          title: string
        }[]
      }
      task_post_expires_at: {
        Args: {
          _created_at: string
          _deadline: string
          _pricing_type: string
          _urgent: boolean
        }
        Returns: string
      }
      task_protection_fee: {
        Args: { _price: number; _protected: boolean }
        Returns: number
      }
      task_public_listing: { Args: { _task_id: string }; Returns: Json }
      task_public_plan: { Args: { _task_id: string }; Returns: Json }
      task_timeline: { Args: { _task_id: string }; Returns: Json }
      team_can: { Args: { operation: string }; Returns: boolean }
      team_recipients: { Args: { term: string }; Returns: Json }
      touch_last_seen: { Args: Record<PropertyKey, never>; Returns: undefined }
      track_funnel_event: {
        Args: {
          _campaign?: string
          _name: string
          _role?: string
          _source?: string
          _visitor: string
        }
        Returns: undefined
      }
      transition_whop_dispute: {
        Args: {
          _active: boolean
          _expected: string
          _reason: string
          _reference: string
          _task_id: string
          _worker_id: string
        }
        Returns: string
      }
      try_award_founding: { Args: { _user: string }; Returns: boolean }
      valid_registration_state: {
        Args: { country_code: string; state_name: string }
        Returns: boolean
      }
      whop_mode: { Args: Record<PropertyKey, never>; Returns: string }
      worker_available_earned_balance: {
        Args: { _worker_id: string }
        Returns: number
      }
      worker_badges: {
        Args: { _worker_ids: string[] }
        Returns: {
          name: string
          rating_avg: number
          user_id: string
          verified: boolean
        }[]
      }
      worker_decline_task: {
        Args: { _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      worker_directory: { Args: { _sort?: string }; Returns: Json }
      worker_funding_references: {
        Args: { _worker_id: string }
        Returns: string[]
      }
      worker_payout_check: {
        Args: {
          _account: string
          _fields: Json
          _operation: string
          _version: number
          _worker: string
        }
        Returns: number
      }
      worker_payout_verified: { Args: { _user_id: string }; Returns: boolean }
      worker_pro_required: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      worker_public_profile: { Args: { _worker_id: string }; Returns: Json }
      worker_raise_dispute: {
        Args: { _reason: string; _task_id: string }
        Returns: {
          active_negotiation_id: string | null
          approved_price: number | null
          auto_approved_at: string | null
          cancellation_fee: number | null
          cancellation_fee_rate: number | null
          cancellation_worker_amount: number | null
          cancelled_at: string | null
          category: string
          client_id: string
          client_overdue_read_at: string | null
          created_at: string
          deadline: string | null
          delivered_final_at: string | null
          description: string
          dispute_deadline: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          expired_at: string | null
          finalized_price: number | null
          financial_environment: string
          flagged_for_admin: boolean
          hourly_charge_attempts: number
          hourly_charge_status: string | null
          hourly_rate: number | null
          hours_approved_at: string | null
          hours_worked: number | null
          id: string
          is_premium: boolean
          lock_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_hours: number | null
          max_price: number | null
          min_price: number | null
          paid_at: string | null
          payment_confirmed_by: string | null
          payment_reference: string | null
          platform_fee: number | null
          preferred_worker_id: string | null
          premium: boolean
          premium_selected_worker_id: string | null
          price: number
          pricing_review_comment: string | null
          pricing_reviewed_at: string | null
          pricing_reviewed_by: string | null
          pricing_tier: string | null
          pricing_type: string
          project_protection: boolean
          protection_fee: number | null
          received_payment_amount: number | null
          received_payment_currency: string | null
          refund_amount: number | null
          refund_status: string | null
          rehire_comment: string | null
          rejected_at: string | null
          revision_note: string | null
          status: Database["public"]["Enums"]["task_status"]
          support_alerted_at: string | null
          tags: string[]
          taken_down_at: string | null
          taken_down_by: string | null
          taken_down_reason: string | null
          title: string
          urgent: boolean
          worker_revision_proposal: string | null
          worker_revision_proposed_at: string | null
          would_rehire: boolean | null
        }
        SetofOptions: {
          from: "*"
          to: "tasks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      worker_rating_summary: { Args: { _worker_id: string }; Returns: Json }
      worker_task_feed: { Args: Record<PropertyKey, never>; Returns: Json }
      worker_whop_approved: { Args: { _user_id: string }; Returns: boolean }
      write_hold_internal: {
        Args: {
          _active: boolean
          _reason: string
          _reference: string
          _task_id: string
          _worker_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "client" | "worker"
      task_status:
        | "open"
        | "locked"
        | "submitted"
        | "approved"
        | "disputed"
        | "resolved"
        | "pending_price_review"
        | "needs_client_revision"
        | "declined"
        | "payment_due"
        | "taken_down"
        | "scheduling_open"
        | "agreement_pending"
        | "cancelled"
        | "price_finalized"
        | "cancelled_fee_charged"
        | "assignment_ended"
      team_role:
        | "super_admin"
        | "support"
        | "verifier"
        | "moderator"
        | "finance"
        | "admin"
      verification_status: "unverified" | "pending" | "verified"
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
      app_role: ["client", "worker"],
      task_status: [
        "open",
        "locked",
        "submitted",
        "approved",
        "disputed",
        "resolved",
        "pending_price_review",
        "needs_client_revision",
        "declined",
        "payment_due",
        "taken_down",
        "scheduling_open",
        "agreement_pending",
        "cancelled",
        "price_finalized",
        "cancelled_fee_charged",
        "assignment_ended",
      ],
      team_role: [
        "super_admin",
        "support",
        "verifier",
        "moderator",
        "finance",
        "admin",
      ],
      verification_status: ["unverified", "pending", "verified"],
    },
  },
} as const
