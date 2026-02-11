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
      location_extractions: {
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
          user_confirmed: boolean | null
          user_removed: boolean | null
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
          user_confirmed?: boolean | null
          user_removed?: boolean | null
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
          user_confirmed?: boolean | null
          user_removed?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "location_extractions_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "location_extractions_resolved_location_id_fkey"
            columns: ["resolved_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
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
        }
        Relationships: []
      }
      profiles: {
        Row: {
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
          trip_id: string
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
          trip_id: string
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
          trip_id?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "reels_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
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
          removed_at: string | null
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
          removed_at?: string | null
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
          removed_at?: string | null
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

// Convenient type aliases for application use
export type ItineraryStatus = Database["public"]["Enums"]["itinerary_status"];
export type ProcessingStatus = Database["public"]["Enums"]["processing_status"];
export type SubscriptionTier = Database["public"]["Enums"]["subscription_tier"];

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type ProfileInsert = Database["public"]["Tables"]["profiles"]["Insert"];
export type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];

export type Trip = Database["public"]["Tables"]["trips"]["Row"];
export type TripInsert = Database["public"]["Tables"]["trips"]["Insert"];
export type TripUpdate = Database["public"]["Tables"]["trips"]["Update"];

export type TripWithCounts = Trip & {
  itineraries: [{ count: number }];
};

export type Reel = Database["public"]["Tables"]["reels"]["Row"];
export type ReelInsert = Database["public"]["Tables"]["reels"]["Insert"];
export type ReelUpdate = Database["public"]["Tables"]["reels"]["Update"];

export type Itinerary = Database["public"]["Tables"]["itineraries"]["Row"];
export type ItineraryInsert = Database["public"]["Tables"]["itineraries"]["Insert"];
export type ItineraryUpdate = Database["public"]["Tables"]["itineraries"]["Update"];

export type ItineraryDayRow = Database["public"]["Tables"]["itinerary_days"]["Row"];
export type ItineraryDayInsert = Database["public"]["Tables"]["itinerary_days"]["Insert"];
export type ItineraryDayUpdate = Database["public"]["Tables"]["itinerary_days"]["Update"];

export type Stop = Database["public"]["Tables"]["stops"]["Row"];
export type StopInsert = Database["public"]["Tables"]["stops"]["Insert"];
export type StopUpdate = Database["public"]["Tables"]["stops"]["Update"];

export type Location = Database["public"]["Tables"]["locations"]["Row"];
export type LocationInsert = Database["public"]["Tables"]["locations"]["Insert"];
export type LocationUpdate = Database["public"]["Tables"]["locations"]["Update"];

export type LocationExtraction = Database["public"]["Tables"]["location_extractions"]["Row"];
export type LocationExtractionInsert = Database["public"]["Tables"]["location_extractions"]["Insert"];
export type LocationExtractionUpdate = Database["public"]["Tables"]["location_extractions"]["Update"];

export type RejectedReelUrl = Database["public"]["Tables"]["rejected_reel_urls"]["Row"];
export type RejectedReelUrlInsert = Database["public"]["Tables"]["rejected_reel_urls"]["Insert"];
export type RejectedReelUrlUpdate = Database["public"]["Tables"]["rejected_reel_urls"]["Update"];
