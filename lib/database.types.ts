export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      app_opens: {
        Row: {
          id: string
          notification_id: string | null
          notification_permission: string | null
          platform: string
          source: string
          started_at: string
          user_id: string
        }
        Insert: {
          id?: string
          notification_id?: string | null
          notification_permission?: string | null
          platform: string
          source: string
          started_at?: string
          user_id: string
        }
        Update: {
          id?: string
          notification_id?: string | null
          notification_permission?: string | null
          platform?: string
          source?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_opens_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_opens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      board_layouts: {
        Row: {
          group_id: string | null
          id: string
          layout: Json
          page_id: string
          scope: string
          updated_at: string
          updated_by: string | null
          user_id: string | null
          view: string
        }
        Insert: {
          group_id?: string | null
          id?: string
          layout?: Json
          page_id: string
          scope: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
          view?: string
        }
        Update: {
          group_id?: string | null
          id?: string
          layout?: Json
          page_id?: string
          scope?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
          view?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_layouts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_layouts_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_layouts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_layouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      category_mappings: {
        Row: {
          created_at: string
          group_category_id: string
          group_id: string
          id: string
          is_default: boolean
          is_home: boolean
          my_category_id: string
          share_by_default: boolean | null
          user_id: string
        }
        Insert: {
          created_at?: string
          group_category_id: string
          group_id: string
          id?: string
          is_default?: boolean
          is_home?: boolean
          my_category_id: string
          share_by_default?: boolean | null
          user_id: string
        }
        Update: {
          created_at?: string
          group_category_id?: string
          group_id?: string
          id?: string
          is_default?: boolean
          is_home?: boolean
          my_category_id?: string
          share_by_default?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "category_mappings_group_category_fkey"
            columns: ["group_category_id", "group_id"]
            isOneToOne: false
            referencedRelation: "group_categories"
            referencedColumns: ["id", "group_id"]
          },
          {
            foreignKeyName: "category_mappings_group_category_id_fkey"
            columns: ["group_category_id"]
            isOneToOne: false
            referencedRelation: "group_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "category_mappings_my_category_id_fkey"
            columns: ["my_category_id"]
            isOneToOne: false
            referencedRelation: "my_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "category_mappings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_categories: {
        Row: {
          description: string | null
          group_id: string
          icon: string | null
          id: string
          name: string
          position: number
        }
        Insert: {
          description?: string | null
          group_id: string
          icon?: string | null
          id?: string
          name: string
          position?: number
        }
        Update: {
          description?: string | null
          group_id?: string
          icon?: string | null
          id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_categories_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_invites: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          group_id: string
          id: string
          revoked_at: string | null
          token: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          group_id: string
          id?: string
          revoked_at?: string | null
          token: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          group_id?: string
          id?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          include_history: boolean
          joined_at: string
          keep_on_leave: boolean | null
          left_at: string | null
          on_home: boolean
          user_id: string
        }
        Insert: {
          group_id: string
          include_history?: boolean
          joined_at?: string
          keep_on_leave?: boolean | null
          left_at?: string | null
          on_home?: boolean
          user_id: string
        }
        Update: {
          group_id?: string
          include_history?: boolean
          joined_at?: string
          keep_on_leave?: boolean | null
          left_at?: string | null
          on_home?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_notification_defaults: {
        Row: {
          group_id: string
          type: string
          value: string
        }
        Insert: {
          group_id: string
          type: string
          value: string
        }
        Update: {
          group_id?: string
          type?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_notification_defaults_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_removed_members: {
        Row: {
          group_id: string
          removed_at: string
          removed_by: string | null
          user_id: string
        }
        Insert: {
          group_id: string
          removed_at?: string
          removed_by?: string | null
          user_id: string
        }
        Update: {
          group_id?: string
          removed_at?: string
          removed_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_removed_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_removed_members_removed_by_fkey"
            columns: ["removed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_removed_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_seen: {
        Row: {
          group_id: string
          seen_at: string
          user_id: string
        }
        Insert: {
          group_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_seen_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_seen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          born_from_page: string | null
          created_at: string
          ephemeral: boolean
          id: string
          invite_all_by_default: boolean
          invite_code: string | null
          kind: Database["public"]["Enums"]["group_kind"] | null
          name: string
          owner_id: string | null
          photo_path: string | null
          photo_version: number | null
          theme: string | null
          theme_mode: string | null
          visibility: Database["public"]["Enums"]["group_visibility"]
        }
        Insert: {
          born_from_page?: string | null
          created_at?: string
          ephemeral?: boolean
          id?: string
          invite_all_by_default?: boolean
          invite_code?: string | null
          kind?: Database["public"]["Enums"]["group_kind"] | null
          name: string
          owner_id?: string | null
          photo_path?: string | null
          photo_version?: number | null
          theme?: string | null
          theme_mode?: string | null
          visibility?: Database["public"]["Enums"]["group_visibility"]
        }
        Update: {
          born_from_page?: string | null
          created_at?: string
          ephemeral?: boolean
          id?: string
          invite_all_by_default?: boolean
          invite_code?: string | null
          kind?: Database["public"]["Enums"]["group_kind"] | null
          name?: string
          owner_id?: string | null
          photo_path?: string | null
          photo_version?: number | null
          theme?: string | null
          theme_mode?: string | null
          visibility?: Database["public"]["Enums"]["group_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "groups_born_from_page_fkey"
            columns: ["born_from_page"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      home_filing: {
        Row: {
          created_at: string
          my_category_id: string
          page_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          my_category_id: string
          page_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          my_category_id?: string
          page_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_filing_my_category_id_fkey"
            columns: ["my_category_id"]
            isOneToOne: false
            referencedRelation: "my_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_filing_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_filing_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_link_opens: {
        Row: {
          id: number
          invite_id: string
          opened_at: string
        }
        Insert: {
          id?: never
          invite_id: string
          opened_at?: string
        }
        Update: {
          id?: never
          invite_id?: string
          opened_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invite_link_opens_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "group_invites"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_opens: {
        Row: {
          group_id: string
          opened_at: string
          user_id: string
        }
        Insert: {
          group_id: string
          opened_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          opened_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invite_opens_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invite_opens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      joint_invitees: {
        Row: {
          group_id: string | null
          id: string
          invited_at: string
          page_id: string
          user_id: string
        }
        Insert: {
          group_id?: string | null
          id?: string
          invited_at?: string
          page_id: string
          user_id: string
        }
        Update: {
          group_id?: string | null
          id?: string
          invited_at?: string
          page_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "joint_invitees_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "joint_invitees_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "joint_invitees_placement_fkey"
            columns: ["page_id", "group_id"]
            isOneToOne: false
            referencedRelation: "page_placements"
            referencedColumns: ["page_id", "group_id"]
          },
          {
            foreignKeyName: "joint_invitees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      links: {
        Row: {
          created_at: string
          user_a: string
          user_b: string
        }
        Insert: {
          created_at?: string
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          user_a?: string
          user_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "links_user_a_fkey"
            columns: ["user_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "links_user_b_fkey"
            columns: ["user_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      list_members: {
        Row: {
          list_id: string
          member_id: string
        }
        Insert: {
          list_id: string
          member_id: string
        }
        Update: {
          list_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_members_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lists: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lists_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_group_settings: {
        Row: {
          group_id: string
          theme: string | null
          theme_mode: string | null
          user_id: string
        }
        Insert: {
          group_id: string
          theme?: string | null
          theme_mode?: string | null
          user_id: string
        }
        Update: {
          group_id?: string
          theme?: string | null
          theme_mode?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_group_settings_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_group_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_notification_prefs: {
        Row: {
          group_id: string
          type: string
          user_id: string
          value: string
        }
        Insert: {
          group_id: string
          type: string
          user_id: string
          value: string
        }
        Update: {
          group_id?: string
          type?: string
          user_id?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_notification_prefs_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_notification_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      my_categories: {
        Row: {
          created_at: string
          default_mode: Database["public"]["Enums"]["note_mode"]
          icon: string | null
          id: string
          name: string
          position: number
          user_id: string
        }
        Insert: {
          created_at?: string
          default_mode?: Database["public"]["Enums"]["note_mode"]
          icon?: string | null
          id?: string
          name: string
          position?: number
          user_id: string
        }
        Update: {
          created_at?: string
          default_mode?: Database["public"]["Enums"]["note_mode"]
          icon?: string | null
          id?: string
          name?: string
          position?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "my_categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      my_theme_settings: {
        Row: {
          apply_everywhere: boolean
          home_color: string
          mode: string
          user_id: string
        }
        Insert: {
          apply_everywhere?: boolean
          home_color?: string
          mode?: string
          user_id: string
        }
        Update: {
          apply_everywhere?: boolean
          home_color?: string
          mode?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "my_theme_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      note_audience: {
        Row: {
          group_id: string | null
          list_id: string | null
          note_id: string
          target_type: Database["public"]["Enums"]["audience_target"]
        }
        Insert: {
          group_id?: string | null
          list_id?: string | null
          note_id: string
          target_type: Database["public"]["Enums"]["audience_target"]
        }
        Update: {
          group_id?: string | null
          list_id?: string | null
          note_id?: string
          target_type?: Database["public"]["Enums"]["audience_target"]
        }
        Relationships: [
          {
            foreignKeyName: "note_audience_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_audience_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_audience_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
        ]
      }
      note_reactions: {
        Row: {
          created_at: string
          emoji: string
          note_id: string
          thread_closed: boolean
          thread_group_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          note_id: string
          thread_closed?: boolean
          thread_group_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          note_id?: string
          thread_closed?: boolean
          thread_group_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_reactions_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_reactions_thread_group_id_fkey"
            columns: ["thread_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      note_replies: {
        Row: {
          author_id: string
          body: string
          created_at: string
          edited_at: string | null
          hidden_at: string | null
          hidden_by: string | null
          id: string
          note_id: string
          quote: string | null
          quote_at: number | null
          thread_closed: boolean
          thread_group_id: string | null
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          id?: string
          note_id: string
          quote?: string | null
          quote_at?: number | null
          thread_closed?: boolean
          thread_group_id?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          edited_at?: string | null
          hidden_at?: string | null
          hidden_by?: string | null
          id?: string
          note_id?: string
          quote?: string | null
          quote_at?: number | null
          thread_closed?: boolean
          thread_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "note_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_replies_hidden_by_fkey"
            columns: ["hidden_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_replies_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_replies_thread_group_id_fkey"
            columns: ["thread_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      note_views: {
        Row: {
          note_id: string
          viewed_at: string
          viewer_id: string
        }
        Insert: {
          note_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          note_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_views_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          author_id: string | null
          body: string | null
          created_at: string
          ended_at: string | null
          id: string
          is_welcome: boolean
          media: string[]
          media_meta: Json
          occurred_on: string | null
          occurred_time: string | null
          page_id: string | null
          parent_note_id: string | null
          participants: string[]
          planned: boolean
          started_at: string | null
          thread_group_id: string | null
          video_previews: boolean
          written_on: string
        }
        Insert: {
          author_id?: string | null
          body?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          is_welcome?: boolean
          media?: string[]
          media_meta?: Json
          occurred_on?: string | null
          occurred_time?: string | null
          page_id?: string | null
          parent_note_id?: string | null
          participants?: string[]
          planned?: boolean
          started_at?: string | null
          thread_group_id?: string | null
          video_previews?: boolean
          written_on?: string
        }
        Update: {
          author_id?: string | null
          body?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          is_welcome?: boolean
          media?: string[]
          media_meta?: Json
          occurred_on?: string | null
          occurred_time?: string | null
          page_id?: string | null
          parent_note_id?: string | null
          participants?: string[]
          planned?: boolean
          started_at?: string | null
          thread_group_id?: string | null
          video_previews?: boolean
          written_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_parent_note_id_fkey"
            columns: ["parent_note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_thread_placement_fkey"
            columns: ["page_id", "thread_group_id"]
            isOneToOne: false
            referencedRelation: "page_placements"
            referencedColumns: ["page_id", "group_id"]
          },
        ]
      }
      notification_settings: {
        Row: {
          paused: boolean
          show_titles: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          paused?: boolean
          show_titles?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          paused?: boolean
          show_titles?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string
          clicked_at: string | null
          count: number
          created_at: string
          delivered_at: string | null
          group_id: string
          id: string
          invited: boolean
          note_id: string | null
          page_id: string | null
          pushed_at: string | null
          read_at: string | null
          recipient_id: string
          reply_id: string | null
          type: string
        }
        Insert: {
          actor_id: string
          clicked_at?: string | null
          count?: number
          created_at?: string
          delivered_at?: string | null
          group_id: string
          id?: string
          invited?: boolean
          note_id?: string | null
          page_id?: string | null
          pushed_at?: string | null
          read_at?: string | null
          recipient_id: string
          reply_id?: string | null
          type: string
        }
        Update: {
          actor_id?: string
          clicked_at?: string | null
          count?: number
          created_at?: string
          delivered_at?: string | null
          group_id?: string
          id?: string
          invited?: boolean
          note_id?: string | null
          page_id?: string | null
          pushed_at?: string | null
          read_at?: string | null
          recipient_id?: string
          reply_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: false
            referencedRelation: "note_replies"
            referencedColumns: ["id"]
          },
        ]
      }
      page_origins: {
        Row: {
          group_category_icon: string | null
          group_category_name: string
          group_name: string
          id: string
          page_id: string
          recorded_at: string
        }
        Insert: {
          group_category_icon?: string | null
          group_category_name: string
          group_name: string
          id?: string
          page_id: string
          recorded_at?: string
        }
        Update: {
          group_category_icon?: string | null
          group_category_name?: string
          group_name?: string
          id?: string
          page_id?: string
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_origins_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      page_placements: {
        Row: {
          created_at: string
          group_category_id: string
          group_id: string
          handed_at: string | null
          handed_to: string | null
          invite_all: boolean
          origin_group_category_icon: string | null
          origin_group_category_name: string | null
          origin_group_name: string | null
          page_id: string
          shared: boolean
          updated_at: string
        }
        Insert: {
          created_at?: string
          group_category_id: string
          group_id: string
          handed_at?: string | null
          handed_to?: string | null
          invite_all?: boolean
          origin_group_category_icon?: string | null
          origin_group_category_name?: string | null
          origin_group_name?: string | null
          page_id: string
          shared?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          group_category_id?: string
          group_id?: string
          handed_at?: string | null
          handed_to?: string | null
          invite_all?: boolean
          origin_group_category_icon?: string | null
          origin_group_category_name?: string | null
          origin_group_name?: string | null
          page_id?: string
          shared?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_placements_group_category_fkey"
            columns: ["group_category_id", "group_id"]
            isOneToOne: false
            referencedRelation: "group_categories"
            referencedColumns: ["id", "group_id"]
          },
          {
            foreignKeyName: "page_placements_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "page_placements_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      page_seen: {
        Row: {
          page_id: string
          seen_at: string
          user_id: string
        }
        Insert: {
          page_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          page_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_seen_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "page_seen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pages: {
        Row: {
          created_at: string
          created_by: string | null
          declared_category_id: string | null
          declared_end: string | null
          declared_start: string | null
          description: string | null
          ends_at: string | null
          group_category_id: string | null
          group_id: string | null
          icon: string | null
          id: string
          is_welcome: boolean
          joint_invite_all: boolean
          own_group_id: string | null
          owner_id: string | null
          pinned_at: string | null
          prompt: string | null
          session_id: string | null
          title: string
          type: Database["public"]["Enums"]["page_type"]
          written_on: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          declared_category_id?: string | null
          declared_end?: string | null
          declared_start?: string | null
          description?: string | null
          ends_at?: string | null
          group_category_id?: string | null
          group_id?: string | null
          icon?: string | null
          id?: string
          is_welcome?: boolean
          joint_invite_all?: boolean
          own_group_id?: string | null
          owner_id?: string | null
          pinned_at?: string | null
          prompt?: string | null
          session_id?: string | null
          title: string
          type?: Database["public"]["Enums"]["page_type"]
          written_on?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          declared_category_id?: string | null
          declared_end?: string | null
          declared_start?: string | null
          description?: string | null
          ends_at?: string | null
          group_category_id?: string | null
          group_id?: string | null
          icon?: string | null
          id?: string
          is_welcome?: boolean
          joint_invite_all?: boolean
          own_group_id?: string | null
          owner_id?: string | null
          pinned_at?: string | null
          prompt?: string | null
          session_id?: string | null
          title?: string
          type?: Database["public"]["Enums"]["page_type"]
          written_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "pages_created_by_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pages_created_by_fkey1"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pages_declared_category_id_fkey"
            columns: ["declared_category_id"]
            isOneToOne: false
            referencedRelation: "my_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pages_group_category_fkey"
            columns: ["group_category_id", "group_id"]
            isOneToOne: false
            referencedRelation: "group_categories"
            referencedColumns: ["id", "group_id"]
          },
          {
            foreignKeyName: "pages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pages_own_group_id_fkey"
            columns: ["own_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          avatar_url: string | null
          avatar_version: number | null
          created_at: string
          display_name: string
          id: string
          last_active_at: string
          theme_color: string
          theme_mode: string
          timezone: string
          welcome_page_created: boolean
        }
        Insert: {
          avatar_path?: string | null
          avatar_url?: string | null
          avatar_version?: number | null
          created_at?: string
          display_name: string
          id: string
          last_active_at?: string
          theme_color?: string
          theme_mode?: string
          timezone?: string
          welcome_page_created?: boolean
        }
        Update: {
          avatar_path?: string | null
          avatar_url?: string | null
          avatar_version?: number | null
          created_at?: string
          display_name?: string
          id?: string
          last_active_at?: string
          theme_color?: string
          theme_mode?: string
          timezone?: string
          welcome_page_created?: boolean
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          category_id: string | null
          created_at: string
          declared_end: string | null
          declared_start: string | null
          id: string
          kind: Database["public"]["Enums"]["session_kind"]
          month: string | null
          owner_id: string
          title: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          declared_end?: string | null
          declared_start?: string | null
          id?: string
          kind: Database["public"]["Enums"]["session_kind"]
          month?: string | null
          owner_id: string
          title: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          declared_end?: string | null
          declared_start?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["session_kind"]
          month?: string | null
          owner_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "my_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _answered_by_others: {
        Args: { owner: string; pid: string; rid: string }
        Returns: boolean
      }
      _board_layout_clear: { Args: { l: Json; paths: string[] }; Returns: Json }
      _board_layout_merge: { Args: { base: Json; patch: Json }; Returns: Json }
      _board_layout_prune: { Args: { l: Json; media: string[] }; Returns: Json }
      _detach_thread: {
        Args: { made?: Json; pid: string; sid: string }
        Returns: undefined
      }
      _group_heir: { Args: { leaving: string; pid: string }; Returns: string }
      _hand_over_thread: {
        Args: { p_group: string; p_page: string }
        Returns: string
      }
      _home_category_for: {
        Args: { sid: string; uid: string }
        Returns: string
      }
      _invite_group: { Args: { p_token: string }; Returns: string }
      _joint_group: { Args: { sid: string }; Returns: string }
      _layout_group: { Args: { g: Json; kind: string }; Returns: boolean }
      _layout_number: {
        Args: { hi: number; lo: number; v: Json }
        Returns: boolean
      }
      _leave_member: {
        Args: { keep: boolean; pid: string; uid: string }
        Returns: undefined
      }
      _leave_placeholder: {
        Args: { owner: string; pid: string; rid: string; target: string }
        Returns: undefined
      }
      _leave_thread_placeholder: {
        Args: { owner: string; rid: string }
        Returns: undefined
      }
      _note_groups: { Args: { rid: string }; Returns: string[] }
      _notification_group: {
        Args: { actor: string; recipient: string; rid: string }
        Returns: string
      }
      _notification_value: {
        Args: { p_type: string; pid: string; uid: string }
        Returns: string
      }
      _notify_new_post: {
        Args: { p_group: string; p_page: string }
        Returns: undefined
      }
      _page_category: { Args: { sid: string }; Returns: string }
      _place_on: {
        Args: { cid: string; plid: string; sid: string; uid: string }
        Returns: undefined
      }
      _require_member: { Args: { pid: string }; Returns: string }
      _require_only_mine: {
        Args: { sid: string; uid: string }
        Returns: undefined
      }
      _require_owner: { Args: { pid: string }; Returns: string }
      _require_uid: { Args: never; Returns: string }
      _response_thread: {
        Args: { rid: string; uid: string; wanted: string }
        Returns: string
      }
      _set_links: {
        Args: { p_links: Json; pid: string; uid: string }
        Returns: undefined
      }
      _settle_category_default: {
        Args: { cid: string; pid: string }
        Returns: undefined
      }
      _settle_group_owner: { Args: { pid: string }; Returns: string }
      _teardown_group: { Args: { p_group: string }; Returns: undefined }
      _theme_color_ok: { Args: { c: string }; Returns: boolean }
      account_deletion_preview: { Args: never; Returns: Json }
      add_joint_invitees: {
        Args: { p_everyone?: boolean; p_page: string; p_users: string[] }
        Returns: undefined
      }
      add_quoted_reply: {
        Args: {
          p_body: string
          p_group: string
          p_id: string
          p_note: string
          p_quote: string
          p_quote_at: number
        }
        Returns: string
      }
      add_reply:
        | {
            Args: { p_body: string; p_id?: string; p_note: string }
            Returns: string
          }
        | {
            Args: {
              p_body: string
              p_group: string
              p_id: string
              p_note: string
            }
            Returns: string
          }
      admin_app_opens: {
        Args: { p_users?: string[] }
        Returns: {
          id: string
          kind: string
          notification_group_id: string
          platform: string
          started_at: string
          user_id: string
        }[]
      }
      admin_group_events: {
        Args: { p_group?: string }
        Returns: {
          at: string
          group_id: string
          has_media: boolean
          kind: string
          page_id: string
          user_id: string
        }[]
      }
      admin_group_people: {
        Args: { p_group?: string }
        Returns: {
          display_name: string
          group_id: string
          invited_at: string
          is_owner: boolean
          joined_at: string
          left_at: string
          user_id: string
        }[]
      }
      admin_groups: {
        Args: never
        Returns: {
          created_at: string
          group_id: string
          name: string
          owner_id: string
        }[]
      }
      admin_invite_link_visits: {
        Args: never
        Returns: {
          group_id: string
          opened_at: string
        }[]
      }
      admin_notifications: {
        Args: never
        Returns: {
          clicked_at: string
          delivered_at: string
          group_id: string
          influenced_open_at: string
          notification_id: string
          type: string
          user_id: string
        }[]
      }
      admin_open_permissions: {
        Args: never
        Returns: {
          at: string
          permission: string
          user_id: string
        }[]
      }
      admin_push_status: {
        Args: never
        Returns: {
          last_used_at: string
          subscriptions: number
          user_id: string
        }[]
      }
      admin_tracking_start: { Args: never; Returns: string }
      admin_user_events: {
        Args: { p_user?: string }
        Returns: {
          at: string
          group_id: string
          has_media: boolean
          item_key: string
          kind: string
          page_id: string
          user_id: string
        }[]
      }
      admin_user_records: {
        Args: { p_user?: string }
        Returns: {
          created_at: string
          group_count: number
          has_media: boolean
          is_home: boolean
          page_id: string
          user_id: string
        }[]
      }
      admin_users: {
        Args: never
        Returns: {
          display_name: string
          signed_up_at: string
          user_id: string
        }[]
      }
      applied_migrations: { Args: never; Returns: string[] }
      board_layout_valid: { Args: { l: Json }; Returns: boolean }
      can_read_responses: { Args: { rid: string }; Returns: boolean }
      can_respond: { Args: { rid: string }; Returns: boolean }
      can_see_note: { Args: { rid: string }; Returns: boolean }
      category_is_mine_in: { Args: { plid: string }; Returns: boolean }
      count_invite_link_open: { Args: { p_token: string }; Returns: undefined }
      create_group: {
        Args: {
          p_categories: Json
          p_include_history: boolean
          p_kind: Database["public"]["Enums"]["group_kind"]
          p_name: string
        }
        Returns: string
      }
      create_invite: {
        Args: { p_group: string }
        Returns: {
          expires_at: string
          token: string
        }[]
      }
      create_own_group_page: {
        Args: {
          p_declared_start?: string
          p_group: string
          p_group_category: string
          p_icon?: string
          p_id: string
          p_title: string
        }
        Returns: string
      }
      create_together_page: {
        Args: {
          p_declared_start: string
          p_group: string
          p_group_category: string
          p_icon: string
          p_id: string
          p_invite_all: boolean
          p_title: string
        }
        Returns: string
      }
      delete_group: { Args: { p_group: string }; Returns: undefined }
      delete_joint_page: { Args: { p_page: string }; Returns: undefined }
      delete_my_account: { Args: never; Returns: Json }
      delete_reply: { Args: { p_reply: string }; Returns: undefined }
      edit_reply: {
        Args: { p_body: string; p_reply: string }
        Returns: undefined
      }
      group_creator_is_me: { Args: { pid: string }; Returns: boolean }
      hide_reply: {
        Args: { p_hidden?: boolean; p_reply: string }
        Returns: undefined
      }
      invite_members: {
        Args: { p_token: string }
        Returns: {
          avatar_path: string
          display_name: string
        }[]
      }
      invite_photo: {
        Args: { p_token: string }
        Returns: {
          photo_path: string
          photo_version: number
        }[]
      }
      invite_preview: {
        Args: { p_token: string }
        Returns: {
          group_name: string
          member_initials: string[]
        }[]
      }
      is_current_member: { Args: { pid: string }; Returns: boolean }
      is_group_creator: { Args: { object_name: string }; Returns: boolean }
      is_group_member_object: {
        Args: { object_name: string }
        Returns: boolean
      }
      is_linked: { Args: { other: string }; Returns: boolean }
      join_group: {
        Args: { p_include_history: boolean; p_links: Json; p_token: string }
        Returns: string
      }
      joint_together: {
        Args: { p_pages: string[] }
        Returns: {
          page_id: string
          user_id: string
        }[]
      }
      leave_group: {
        Args: { p_group: string; p_keep: boolean }
        Returns: undefined
      }
      log_app_open: {
        Args: { p_notification?: string; p_platform: string; p_source: string }
        Returns: undefined
      }
      mark_notifications_read: {
        Args: { p_ids?: string[] }
        Returns: undefined
      }
      mark_seen: {
        Args: { p_groups?: string[]; p_pages?: string[]; p_read?: boolean }
        Returns: number
      }
      member_visible: { Args: { pid: string; uid: string }; Returns: boolean }
      move_group_page: {
        Args: { p_group_category: string; p_page: string }
        Returns: undefined
      }
      move_to_home: {
        Args: { p_my_category: string; p_page: string }
        Returns: undefined
      }
      my_left_group_notes: {
        Args: never
        Returns: {
          group_id: string
          note_id: string
        }[]
      }
      my_notification_value: {
        Args: { p_group: string; p_type: string }
        Returns: string
      }
      my_thread_notes: {
        Args: never
        Returns: {
          declared_end: string
          declared_start: string
          group_category_icon: string
          group_category_id: string
          group_category_name: string
          group_id: string
          group_name: string
          icon: string
          note_id: string
          owner_id: string
          page_id: string
          shared: boolean
          title: string
        }[]
      }
      note_author: { Args: { rid: string }; Returns: string }
      note_in_my_groups: { Args: { rid: string }; Returns: boolean }
      note_is_locked: { Args: { rid: string }; Returns: boolean }
      note_replies_for: {
        Args: { p_notes: string[] }
        Returns: {
          author_id: string
          body: string
          created_at: string
          edited_at: string
          former: boolean
          hidden: boolean
          id: string
          note_id: string
        }[]
      }
      note_replies_in: {
        Args: { p_notes: string[] }
        Returns: {
          author_id: string
          body: string
          created_at: string
          edited_at: string
          former: boolean
          hidden: boolean
          id: string
          note_id: string
          thread_group_id: string
        }[]
      }
      note_reply_quotes_in: {
        Args: { p_notes: string[] }
        Returns: {
          id: string
          quote: string
          quote_at: number
        }[]
      }
      note_span: { Args: { ended: string; started: string }; Returns: unknown }
      note_writable: { Args: { sid: string; tp: string }; Returns: boolean }
      page_in_group: { Args: { pid: string; sid: string }; Returns: boolean }
      page_in_my_groups: { Args: { sid: string }; Returns: boolean }
      page_owner: { Args: { sid: string }; Returns: string }
      page_to_mine: {
        Args: { p_my_category: string; p_page: string; p_place_on?: string }
        Returns: undefined
      }
      page_to_together: {
        Args: {
          p_group_category: string
          p_invite_all: boolean
          p_page: string
        }
        Returns: undefined
      }
      page_writable: { Args: { sid: string }; Returns: boolean }
      placement_together: {
        Args: { p_pages: string[] }
        Returns: {
          group_id: string
          page_id: string
          user_id: string
        }[]
      }
      record_app_open: {
        Args: {
          p_notification?: string
          p_permission?: string
          p_platform: string
          p_source: string
        }
        Returns: undefined
      }
      record_invite_open: { Args: { p_token: string }; Returns: undefined }
      record_note_view: { Args: { rid: string }; Returns: undefined }
      remove_group_member: {
        Args: { p_group: string; p_user: string }
        Returns: undefined
      }
      rename_group: {
        Args: { p_group: string; p_name: string }
        Returns: undefined
      }
      responder_former: { Args: { rid: string; uid: string }; Returns: boolean }
      responder_visible: {
        Args: { rid: string; uid: string }
        Returns: boolean
      }
      response_readable:
        | {
            Args: { rid: string; tp: string; writer: string }
            Returns: boolean
          }
        | {
            Args: { closed: boolean; rid: string; tp: string; writer: string }
            Returns: boolean
          }
      revoke_invite: { Args: { p_invite: string }; Returns: undefined }
      save_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_p256dh: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      set_board_layout: {
        Args: {
          p_clear?: string[]
          p_group: string
          p_page: string
          p_patch: Json
          p_view?: string
        }
        Returns: Json
      }
      set_category_links: {
        Args: { p_group: string; p_links: Json }
        Returns: undefined
      }
      set_group_invite_all: {
        Args: { p_group: string; p_on: boolean }
        Returns: undefined
      }
      set_group_on_home: {
        Args: { p_group: string; p_on: boolean }
        Returns: undefined
      }
      set_group_photo: {
        Args: { p_group: string; p_on: boolean }
        Returns: undefined
      }
      set_group_theme:
        | { Args: { p_group: string; p_theme: string }; Returns: undefined }
        | {
            Args: { p_group: string; p_mode: string; p_theme: string }
            Returns: undefined
          }
      set_joint_together: {
        Args: { p_everyone: boolean; p_page: string; p_users: string[] }
        Returns: undefined
      }
      set_page_category: {
        Args: { p_my_category: string; p_page: string; p_place_on?: string }
        Returns: undefined
      }
      set_placement_together: {
        Args: {
          p_everyone: boolean
          p_group: string
          p_page: string
          p_users: string[]
        }
        Returns: undefined
      }
      shares_group: { Args: { other: string }; Returns: boolean }
      transfer_group_owner: {
        Args: { p_group: string; p_to: string }
        Returns: undefined
      }
      visible_avatars: { Args: { uids: string[] }; Returns: string[] }
      visible_group_photos: { Args: { pids: string[] }; Returns: string[] }
    }
    Enums: {
      audience_target: "list" | "group" | "lock"
      group_kind:
        | "couple_diary"
        | "study"
        | "running_crew"
        | "faith_group"
        | "friends"
      group_visibility: "private" | "open"
      note_mode: "drop" | "timed"
      page_type: "free" | "prompted"
      session_kind: "monthly" | "custom"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      audience_target: ["list", "group", "lock"],
      group_kind: [
        "couple_diary",
        "study",
        "running_crew",
        "faith_group",
        "friends",
      ],
      group_visibility: ["private", "open"],
      note_mode: ["drop", "timed"],
      page_type: ["free", "prompted"],
      session_kind: ["monthly", "custom"],
    },
  },
} as const

