// Hand-written to match supabase/migrations/20261201000000_init.sql.
// Regenerate once local Supabase is running:
//   supabase gen types typescript --local > src/types/database.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          date_of_birth: string | null;
          sex: string | null;
          height_cm: number | null;
          activity_level: string | null;
          experience_level: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          date_of_birth?: string | null;
          sex?: string | null;
          height_cm?: number | null;
          activity_level?: string | null;
          experience_level?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      body_metrics: {
        Row: {
          id: string;
          user_id: string;
          measured_on: string;
          weight_kg: number;
          body_fat_pct: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          measured_on?: string;
          weight_kg: number;
          body_fat_pct?: number | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["body_metrics"]["Insert"]>;
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          user_id: string;
          version: number;
          goal: string;
          start_weight_kg: number;
          target_weight_kg: number | null;
          target_body_fat_pct: number | null;
          weekly_rate_kg: number;
          target_date: string | null;
          bmr: number;
          tdee: number;
          calorie_target: number;
          protein_g: number;
          fat_g: number;
          carb_g: number;
          safety_flags: string[];
          training_days: number;
          minutes_per_session: number;
          cardio_types: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          version: number;
          goal: string;
          start_weight_kg: number;
          target_weight_kg?: number | null;
          target_body_fat_pct?: number | null;
          weekly_rate_kg?: number;
          target_date?: string | null;
          bmr: number;
          tdee: number;
          calorie_target: number;
          protein_g: number;
          fat_g: number;
          carb_g: number;
          safety_flags?: string[];
          training_days: number;
          minutes_per_session: number;
          cardio_types?: string[];
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["plans"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
