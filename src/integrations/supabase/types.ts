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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      bookings: {
        Row: {
          created_at: string
          creator_id: string
          id: string
          message: string
          requester_id: string
          service_id: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          id?: string
          message: string
          requester_id: string
          service_id: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          id?: string
          message?: string
          requester_id?: string
          service_id?: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      collaboration_invitations: {
        Row: {
          collaboration_id: string
          created_at: string
          id: string
          invitee_id: string
          inviter_id: string
          responded_at: string | null
          role: Database["public"]["Enums"]["collaboration_participant_role"]
          status: string
        }
        ComputedFields: never
        Insert: {
          collaboration_id: string
          created_at?: string
          id?: string
          invitee_id: string
          inviter_id: string
          responded_at?: string | null
          role: Database["public"]["Enums"]["collaboration_participant_role"]
          status?: string
        }
        Update: {
          collaboration_id?: string
          created_at?: string
          id?: string
          invitee_id?: string
          inviter_id?: string
          responded_at?: string | null
          role?: Database["public"]["Enums"]["collaboration_participant_role"]
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "collaboration_invitations_collaboration_id_fkey"
            columns: ["collaboration_id"]
            isOneToOne: false
            referencedRelation: "collaborations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collaboration_invitations_invitee_id_fkey"
            columns: ["invitee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collaboration_invitations_inviter_id_fkey"
            columns: ["inviter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      collaboration_participants: {
        Row: {
          collaboration_id: string
          created_at: string
          role: Database["public"]["Enums"]["collaboration_participant_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collaboration_id: string
          created_at?: string
          role: Database["public"]["Enums"]["collaboration_participant_role"]
          user_id: string
        }
        Update: {
          collaboration_id?: string
          created_at?: string
          role?: Database["public"]["Enums"]["collaboration_participant_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collaboration_participants_collaboration_id_fkey"
            columns: ["collaboration_id"]
            isOneToOne: false
            referencedRelation: "collaborations"
            referencedColumns: ["id"]
          },
        ]
      }
      collaborations: {
        Row: {
          created_at: string
          description: string | null
          id: string
          organization_id: string | null
          owner_id: string
          source_booking_id: string | null
          status: Database["public"]["Enums"]["collaboration_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          organization_id?: string | null
          owner_id: string
          source_booking_id?: string | null
          status?: Database["public"]["Enums"]["collaboration_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          organization_id?: string | null
          owner_id?: string
          source_booking_id?: string | null
          status?: Database["public"]["Enums"]["collaboration_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collaborations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collaborations_source_booking_id_fkey"
            columns: ["source_booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          status: Database["public"]["Enums"]["community_post_status"]
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["community_post_visibility"]
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["community_post_status"]
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["community_post_visibility"]
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["community_post_status"]
          title?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["community_post_visibility"]
        }
        Relationships: []
      }
      creative_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      creative_skills: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
      creator_profile_categories: {
        Row: {
          category_id: string
          created_at: string
          creator_profile_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          creator_profile_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          creator_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_profile_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "creative_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_profile_categories_creator_profile_id_fkey"
            columns: ["creator_profile_id"]
            isOneToOne: false
            referencedRelation: "creator_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_profile_skills: {
        Row: {
          created_at: string
          creator_profile_id: string
          skill_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_profile_id: string
          skill_id: string
        }
        Update: {
          created_at?: string
          creator_profile_id?: string
          skill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_profile_skills_creator_profile_id_fkey"
            columns: ["creator_profile_id"]
            isOneToOne: false
            referencedRelation: "creator_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_profile_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "creative_skills"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_profiles: {
        Row: {
          about: string | null
          availability: Database["public"]["Enums"]["creator_availability"]
          created_at: string
          creator_name: string | null
          experience_level: Database["public"]["Enums"]["creator_experience"]
          headline: string
          id: string
          links: NonNullable<Json>
          location: string | null
          primary_category_id: string | null
          updated_at: string
          user_id: string
          visibility: Database["public"]["Enums"]["creator_visibility"]
          website: string | null
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          availability?: Database["public"]["Enums"]["creator_availability"]
          created_at?: string
          creator_name?: string | null
          experience_level?: Database["public"]["Enums"]["creator_experience"]
          headline: string
          id?: string
          links?: NonNullable<Json>
          location?: string | null
          primary_category_id?: string | null
          updated_at?: string
          user_id: string
          visibility?: Database["public"]["Enums"]["creator_visibility"]
          website?: string | null
          years_experience?: number | null
        }
        Update: {
          about?: string | null
          availability?: Database["public"]["Enums"]["creator_availability"]
          created_at?: string
          creator_name?: string | null
          experience_level?: Database["public"]["Enums"]["creator_experience"]
          headline?: string
          id?: string
          links?: NonNullable<Json>
          location?: string | null
          primary_category_id?: string | null
          updated_at?: string
          user_id?: string
          visibility?: Database["public"]["Enums"]["creator_visibility"]
          website?: string | null
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "creator_profiles_primary_category_id_fkey"
            columns: ["primary_category_id"]
            isOneToOne: false
            referencedRelation: "creative_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          description: string | null
          id: string
          links: NonNullable<Json>
          location: string | null
          logo_path: string | null
          name: string
          organization_type: string
          owner_id: string
          short_description: string
          slug: string
          updated_at: string
          visibility: Database["public"]["Enums"]["organization_visibility"]
          website: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          links?: NonNullable<Json>
          location?: string | null
          logo_path?: string | null
          name: string
          organization_type: string
          owner_id: string
          short_description?: string
          slug: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["organization_visibility"]
          website?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          links?: NonNullable<Json>
          location?: string | null
          logo_path?: string | null
          name?: string
          organization_type?: string
          owner_id?: string
          short_description?: string
          slug?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["organization_visibility"]
          website?: string | null
        }
        Relationships: []
      }
      portfolio_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      portfolio_items: {
        Row: {
          category_id: string | null
          created_at: string
          creator_profile_id: string
          description: string | null
          external_url: string | null
          id: string
          is_featured: boolean
          media_path: string | null
          media_type: Database["public"]["Enums"]["portfolio_media_type"]
          position: number
          thumbnail_path: string | null
          title: string
          updated_at: string
          user_id: string
          visibility: Database["public"]["Enums"]["creator_visibility"]
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          creator_profile_id: string
          description?: string | null
          external_url?: string | null
          id?: string
          is_featured?: boolean
          media_path?: string | null
          media_type: Database["public"]["Enums"]["portfolio_media_type"]
          position?: number
          thumbnail_path?: string | null
          title: string
          updated_at?: string
          user_id: string
          visibility?: Database["public"]["Enums"]["creator_visibility"]
        }
        Update: {
          category_id?: string | null
          created_at?: string
          creator_profile_id?: string
          description?: string | null
          external_url?: string | null
          id?: string
          is_featured?: boolean
          media_path?: string | null
          media_type?: Database["public"]["Enums"]["portfolio_media_type"]
          position?: number
          thumbnail_path?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          visibility?: Database["public"]["Enums"]["creator_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "portfolio_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portfolio_items_creator_profile_id_fkey"
            columns: ["creator_profile_id"]
            isOneToOne: false
            referencedRelation: "creator_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          id: string
          location: string | null
          updated_at: string
          username: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          location?: string | null
          updated_at?: string
          username: string
          website?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          location?: string | null
          updated_at?: string
          username?: string
          website?: string | null
        }
        Relationships: []
      }
      reserved_usernames: {
        Row: {
          name: string
        }
        ComputedFields: never
        Insert: {
          name: string
        }
        Update: {
          name?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          category_id: string
          created_at: string
          creator_profile_id: string
          currency: string
          description: string
          id: string
          position: number
          price: number | null
          pricing_type: Database["public"]["Enums"]["service_pricing_type"]
          title: string
          turnaround_days: number | null
          updated_at: string
          user_id: string
          visibility: Database["public"]["Enums"]["creator_visibility"]
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          creator_profile_id: string
          currency?: string
          description: string
          id?: string
          position?: number
          price?: number | null
          pricing_type: Database["public"]["Enums"]["service_pricing_type"]
          title: string
          turnaround_days?: number | null
          updated_at?: string
          user_id: string
          visibility?: Database["public"]["Enums"]["creator_visibility"]
        }
        Update: {
          category_id?: string
          created_at?: string
          creator_profile_id?: string
          currency?: string
          description?: string
          id?: string
          position?: number
          price?: number | null
          pricing_type?: Database["public"]["Enums"]["service_pricing_type"]
          title?: string
          turnaround_days?: number | null
          updated_at?: string
          user_id?: string
          visibility?: Database["public"]["Enums"]["creator_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "services_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "creative_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "services_creator_profile_id_fkey"
            columns: ["creator_profile_id"]
            isOneToOne: false
            referencedRelation: "creator_profiles"
            referencedColumns: ["id"]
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cancel_booking: {
        Args: { _booking_id: string }
        Returns: {
          created_at: string
          creator_id: string
          id: string
          message: string
          requester_id: string
          service_id: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_booking: {
        Args: { _message: string; _service_id: string }
        Returns: {
          created_at: string
          creator_id: string
          id: string
          message: string
          requester_id: string
          service_id: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_collaboration_from_booking: {
        Args: { _booking_id: string; _description?: string; _title: string }
        Returns: {
          created_at: string
          description: string | null
          id: string
          organization_id: string | null
          owner_id: string
          source_booking_id: string | null
          status: Database["public"]["Enums"]["collaboration_status"]
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "collaborations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      generate_username: { Args: { _seed: string }; Returns: string }
      get_admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      get_public_creator_profile: { Args: { _username: string }; Returns: Json }
      get_public_organization: { Args: { _slug: string }; Returns: Json }
      get_public_portfolio: { Args: { _username: string }; Returns: Json }
      get_public_profile: {
        Args: { _username: string }
        Returns: {
          avatar_url: string
          bio: string
          created_at: string
          display_name: string
          location: string
          username: string
          website: string
        }[]
      }
      get_public_services: { Args: { _username: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      invite_collaboration_participant: {
        Args: {
          _collaboration_id: string
          _invitee_id: string
          _role: Database["public"]["Enums"]["collaboration_participant_role"]
        }
        Returns: {
          collaboration_id: string
          created_at: string
          id: string
          invitee_id: string
          inviter_id: string
          responded_at: string | null
          role: Database["public"]["Enums"]["collaboration_participant_role"]
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "collaboration_invitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_collaboration_participant: {
        Args: { _collaboration_id: string }
        Returns: boolean
      }
      is_username_available: { Args: { _username: string }; Returns: boolean }
      list_community_posts: { Args: { _limit?: number }; Returns: Json }
      list_public_creators: { Args: { _limit?: number }; Returns: Json }
      list_public_organizations: { Args: { _limit?: number }; Returns: Json }
      remove_collaboration_participant: {
        Args: { _collaboration_id: string; _user_id: string }
        Returns: undefined
      }
      respond_to_collaboration_invitation: {
        Args: { _invitation_id: string; _response: string }
        Returns: {
          collaboration_id: string
          created_at: string
          id: string
          invitee_id: string
          inviter_id: string
          responded_at: string | null
          role: Database["public"]["Enums"]["collaboration_participant_role"]
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "collaboration_invitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_creator_profile: {
        Args: {
          _about: string
          _availability: Database["public"]["Enums"]["creator_availability"]
          _category_ids: string[]
          _creator_name: string
          _experience_level: Database["public"]["Enums"]["creator_experience"]
          _headline: string
          _links: Json
          _location: string
          _primary_category_id: string
          _skill_ids: string[]
          _visibility: Database["public"]["Enums"]["creator_visibility"]
          _website: string
          _years_experience: number
        }
        Returns: {
          about: string | null
          availability: Database["public"]["Enums"]["creator_availability"]
          created_at: string
          creator_name: string | null
          experience_level: Database["public"]["Enums"]["creator_experience"]
          headline: string
          id: string
          links: NonNullable<Json>
          location: string | null
          primary_category_id: string | null
          updated_at: string
          user_id: string
          visibility: Database["public"]["Enums"]["creator_visibility"]
          website: string | null
          years_experience: number | null
        }
        SetofOptions: {
          from: "*"
          to: "creator_profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "creator" | "client" | "organization" | "admin"
      booking_status: "pending" | "accepted" | "rejected" | "cancelled"
      collaboration_participant_role:
        | "owner"
        | "creator"
        | "client"
        | "organization"
      collaboration_status: "draft" | "active" | "completed" | "cancelled"
      community_post_status: "draft" | "published" | "archived"
      community_post_visibility: "public" | "private"
      creator_availability: "available" | "limited" | "unavailable"
      creator_experience:
        | "beginner"
        | "intermediate"
        | "experienced"
        | "professional"
      creator_visibility: "public" | "private"
      organization_visibility: "public" | "private"
      portfolio_media_type: "image" | "video" | "audio" | "link"
      service_pricing_type: "fixed" | "starting_from" | "contact"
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
      app_role: ["creator", "client", "organization", "admin"],
      booking_status: ["pending", "accepted", "rejected", "cancelled"],
      collaboration_participant_role: [
        "owner",
        "creator",
        "client",
        "organization",
      ],
      collaboration_status: ["draft", "active", "completed", "cancelled"],
      community_post_status: ["draft", "published", "archived"],
      community_post_visibility: ["public", "private"],
      creator_availability: ["available", "limited", "unavailable"],
      creator_experience: [
        "beginner",
        "intermediate",
        "experienced",
        "professional",
      ],
      creator_visibility: ["public", "private"],
      organization_visibility: ["public", "private"],
      portfolio_media_type: ["image", "video", "audio", "link"],
      service_pricing_type: ["fixed", "starting_from", "contact"],
    },
  },
} as const
