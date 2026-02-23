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
      itineraries: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          num_days: number
          reel_id: string | null
          status: Database["public"]["Enums"]["itinerary_status"]
          trip_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          num_days?: number
          reel_id?: string | null
          status?: Database["public"]["Enums"]["itinerary_status"]
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          num_days?: number
          reel_id?: string | null
          status?: Database["public"]["Enums"]["itinerary_status"]
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "itineraries_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itineraries_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_days: {
        Row: {
          created_at: string
          day_number: number
          deleted_at: string | null
          id: string
          itinerary_id: string
          name: string | null
          planned_date: string | null
        }
        Insert: {
          created_at?: string
          day_number: number
          deleted_at?: string | null
          id?: string
          itinerary_id: string
          name?: string | null
          planned_date?: string | null
        }
        Update: {
          created_at?: string
          day_number?: number
          deleted_at?: string | null
          id?: string
          itinerary_id?: string
          name?: string | null
          planned_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_days_itinerary_id_fkey"
            columns: ["itinerary_id"]
            isOneToOne: false
            referencedRelation: "itineraries"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          cached_at: string | null
          category: string
          city: string | null
          country: string | null
          expires_at: string | null
          google_place_id: string
          id: string
          lat: number
          lng: number
          name: string
          photo_url: string | null
          price_level: number | null
          rating: number | null
        }
        Insert: {
          cached_at?: string | null
          category: string
          city?: string | null
          country?: string | null
          expires_at?: string | null
          google_place_id: string
          id?: string
          lat: number
          lng: number
          name: string
          photo_url?: string | null
          price_level?: number | null
          rating?: number | null
        }
        Update: {
          cached_at?: string | null
          category?: string
          city?: string | null
          country?: string | null
          expires_at?: string | null
          google_place_id?: string
          id?: string
          lat?: number
          lng?: number
          name?: string
          photo_url?: string | null
          price_level?: number | null
          rating?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ai_data_consent_at: string | null
          apple_refresh_token: string | null
          created_at: string | null
          deleted_at: string | null
          display_name: string | null
          email: string
          google_id: string | null
          id: string
          reels_processed_this_month: number | null
          subscription_tier:
            | Database["public"]["Enums"]["subscription_tier"]
            | null
          updated_at: string | null
        }
        Insert: {
          ai_data_consent_at?: string | null
          apple_refresh_token?: string | null
          created_at?: string | null
          deleted_at?: string | null
          display_name?: string | null
          email: string
          google_id?: string | null
          id: string
          reels_processed_this_month?: number | null
          subscription_tier?:
            | Database["public"]["Enums"]["subscription_tier"]
            | null
          updated_at?: string | null
        }
        Update: {
          ai_data_consent_at?: string | null
          apple_refresh_token?: string | null
          created_at?: string | null
          deleted_at?: string | null
          display_name?: string | null
          email?: string
          google_id?: string | null
          id?: string
          reels_processed_this_month?: number | null
          subscription_tier?:
            | Database["public"]["Enums"]["subscription_tier"]
            | null
          updated_at?: string | null
        }
        Relationships: []
      }
      reel_locations: {
        Row: {
          context: string | null
          created_at: string | null
          day_number: number | null
          highlights: string[] | null
          id: string
          raw_text: string
          reel_id: string
          resolved_location_id: string | null
          suggested_days: number | null
        }
        Insert: {
          context?: string | null
          created_at?: string | null
          day_number?: number | null
          highlights?: string[] | null
          id?: string
          raw_text: string
          reel_id: string
          resolved_location_id?: string | null
          suggested_days?: number | null
        }
        Update: {
          context?: string | null
          created_at?: string | null
          day_number?: number | null
          highlights?: string[] | null
          id?: string
          raw_text?: string
          reel_id?: string
          resolved_location_id?: string | null
          suggested_days?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "reel_locations_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reel_locations_resolved_location_id_fkey"
            columns: ["resolved_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      reels: {
        Row: {
          created_at: string
          deleted_at: string | null
          error_message: string | null
          id: string
          is_travel_reel: boolean | null
          processing_status: Database["public"]["Enums"]["processing_status"]
          recommended_start_location: string | null
          reel_type: string | null
          transcript: string | null
          updated_at: string
          url: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          error_message?: string | null
          id?: string
          is_travel_reel?: boolean | null
          processing_status?: Database["public"]["Enums"]["processing_status"]
          recommended_start_location?: string | null
          reel_type?: string | null
          transcript?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          error_message?: string | null
          id?: string
          is_travel_reel?: boolean | null
          processing_status?: Database["public"]["Enums"]["processing_status"]
          recommended_start_location?: string | null
          reel_type?: string | null
          transcript?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      rejected_reel_urls: {
        Row: {
          created_at: string
          reason: string
          url: string
        }
        Insert: {
          created_at?: string
          reason: string
          url: string
        }
        Update: {
          created_at?: string
          reason?: string
          url?: string
        }
        Relationships: []
      }
      stops: {
        Row: {
          created_at: string
          day_id: string | null
          deleted_at: string | null
          id: string
          itinerary_id: string
          location_id: string
          order_index: number
          user_notes: string | null
        }
        Insert: {
          created_at?: string
          day_id?: string | null
          deleted_at?: string | null
          id?: string
          itinerary_id: string
          location_id: string
          order_index: number
          user_notes?: string | null
        }
        Update: {
          created_at?: string
          day_id?: string | null
          deleted_at?: string | null
          id?: string
          itinerary_id?: string
          location_id?: string
          order_index?: number
          user_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stops_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "itinerary_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stops_itinerary_id_fkey"
            columns: ["itinerary_id"]
            isOneToOne: false
            referencedRelation: "itineraries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stops_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_places: {
        Row: {
          category: string
          created_at: string
          creator_tip: string | null
          deleted_at: string | null
          id: string
          location_id: string
          reel_id: string | null
          source: string
          trip_id: string
        }
        Insert: {
          category: string
          created_at?: string
          creator_tip?: string | null
          deleted_at?: string | null
          id?: string
          location_id: string
          reel_id?: string | null
          source?: string
          trip_id: string
        }
        Update: {
          category?: string
          created_at?: string
          creator_tip?: string | null
          deleted_at?: string | null
          id?: string
          location_id?: string
          reel_id?: string | null
          source?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_places_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_places_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_places_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_reels: {
        Row: {
          added_by_user_id: string
          created_at: string
          id: string
          reel_id: string
          trip_id: string
        }
        Insert: {
          added_by_user_id: string
          created_at?: string
          id?: string
          reel_id: string
          trip_id: string
        }
        Update: {
          added_by_user_id?: string
          created_at?: string
          id?: string
          reel_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_reels_added_by_user_id_fkey"
            columns: ["added_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_reels_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_reels_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          cover_image: string | null
          created_at: string | null
          deleted_at: string | null
          description: string | null
          destination: string | null
          end_date: string | null
          id: string
          name: string
          start_date: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          cover_image?: string | null
          created_at?: string | null
          deleted_at?: string | null
          description?: string | null
          destination?: string | null
          end_date?: string | null
          id?: string
          name: string
          start_date?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cover_image?: string | null
          created_at?: string | null
          deleted_at?: string | null
          description?: string | null
          destination?: string | null
          end_date?: string | null
          id?: string
          name?: string
          start_date?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trips_user_id_fkey"
            columns: ["user_id"]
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
      [_ in never]: never
    }
    Enums: {
      itinerary_status: "draft" | "confirmed" | "archived"
      processing_status: "pending" | "processing" | "completed" | "failed"
      subscription_tier: "free" | "premium"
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
      itinerary_status: ["draft", "confirmed", "archived"],
      processing_status: ["pending", "processing", "completed", "failed"],
      subscription_tier: ["free", "premium"],
    },
  },
} as const

// ── Convenience type aliases ────────────────────────────────────────────

export type Profile = Database['public']['Tables']['profiles']['Row'];

export type Trip = Database['public']['Tables']['trips']['Row'];
export type TripUpdate = Database['public']['Tables']['trips']['Update'];
export type TripWithCounts = Trip & { itineraries: [{ count: number }] };

export type Itinerary = Database['public']['Tables']['itineraries']['Row'];
export type ItineraryInsert = Database['public']['Tables']['itineraries']['Insert'];
export type ItineraryUpdate = Database['public']['Tables']['itineraries']['Update'];

export type ItineraryDayRow = Database['public']['Tables']['itinerary_days']['Row'];
export type ItineraryDayInsert = Database['public']['Tables']['itinerary_days']['Insert'];
export type ItineraryDayUpdate = Database['public']['Tables']['itinerary_days']['Update'];

export type Stop = Database['public']['Tables']['stops']['Row'];

export type ReelRow = Database['public']['Tables']['reels']['Row'];
export type TripReelRow = Database['public']['Tables']['trip_reels']['Row'];
export type TripPlaceRow = Database['public']['Tables']['trip_places']['Row'];
export type ReelLocationRow = Database['public']['Tables']['reel_locations']['Row'];
export type LocationRow = Database['public']['Tables']['locations']['Row'];
