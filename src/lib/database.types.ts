
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "booking_files": {
                  Row: {
                    "booking_id": string,"created_at": string,"id": string,"name": string,"path": string,"size": number,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_id": string,"created_at"?: string,"id"?: string,"name": string,"path": string,"size": number,"trip_id": string
                  }
                  Update: {
                    "booking_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"path"?: string,"size"?: number,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_files_booking_id_trip_id_fkey"
      columns: ["booking_id","trip_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id","trip_id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "address": string | null,"booking_ref": string | null,"cost": number | null,"created_at": string,"end_date": string,"end_time": string | null,"from_lat": number | null,"from_lng": number | null,"from_place": string | null,"id": string,"kind": string,"lat": number | null,"link": string | null,"lng": number | null,"notes": string | null,"start_date": string,"start_time": string | null,"title": string,"to_lat": number | null,"to_lng": number | null,"to_place": string | null,"transfer_mode": string | null,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"booking_ref"?: string | null,"cost"?: number | null,"created_at"?: string,"end_date": string,"end_time"?: string | null,"from_lat"?: number | null,"from_lng"?: number | null,"from_place"?: string | null,"id"?: string,"kind": string,"lat"?: number | null,"link"?: string | null,"lng"?: number | null,"notes"?: string | null,"start_date": string,"start_time"?: string | null,"title": string,"to_lat"?: number | null,"to_lng"?: number | null,"to_place"?: string | null,"transfer_mode"?: string | null,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"booking_ref"?: string | null,"cost"?: number | null,"created_at"?: string,"end_date"?: string,"end_time"?: string | null,"from_lat"?: number | null,"from_lng"?: number | null,"from_place"?: string | null,"id"?: string,"kind"?: string,"lat"?: number | null,"link"?: string | null,"lng"?: number | null,"notes"?: string | null,"start_date"?: string,"start_time"?: string | null,"title"?: string,"to_lat"?: number | null,"to_lng"?: number | null,"to_place"?: string | null,"transfer_mode"?: string | null,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_splits": {
                  Row: {
                    "expense_id": string,"share": number,"trip_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expense_id": string,"share": number,"trip_id": string,"user_id": string
                  }
                  Update: {
                    "expense_id"?: string,"share"?: number,"trip_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_splits_expense_id_trip_id_fkey"
      columns: ["expense_id","trip_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id","trip_id"]
    },{
      foreignKeyName: "expense_splits_trip_id_user_id_fkey"
      columns: ["trip_id","user_id"]
isOneToOne: false
      referencedRelation: "trip_members"
      referencedColumns: ["trip_id","user_id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"booking_id": string | null,"category": string,"created_at": string,"id": string,"item_id": string | null,"paid_by": string,"settles": boolean,"spent_on": string,"title": string,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"booking_id"?: string | null,"category": string,"created_at"?: string,"id"?: string,"item_id"?: string | null,"paid_by": string,"settles"?: boolean,"spent_on": string,"title": string,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"booking_id"?: string | null,"category"?: string,"created_at"?: string,"id"?: string,"item_id"?: string | null,"paid_by"?: string,"settles"?: boolean,"spent_on"?: string,"title"?: string,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_booking_id_trip_id_fkey"
      columns: ["booking_id","trip_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id","trip_id"]
    },{
      foreignKeyName: "expenses_item_id_trip_id_fkey"
      columns: ["item_id","trip_id"]
isOneToOne: false
      referencedRelation: "items"
      referencedColumns: ["id","trip_id"]
    },{
      foreignKeyName: "expenses_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_trip_id_paid_by_fkey"
      columns: ["trip_id","paid_by"]
isOneToOne: false
      referencedRelation: "trip_members"
      referencedColumns: ["trip_id","user_id"]
    }
                  ]
                },"feedback": {
                  Row: {
                    "created_at": string,"device": string,"id": string,"message": string,"page": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"device": string,"id"?: string,"message": string,"page": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"device"?: string,"id"?: string,"message"?: string,"page"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"items": {
                  Row: {
                    "address": string | null,"booking_ref": string | null,"created_at": string,"day_index": number | null,"id": string,"lat": number | null,"link": string | null,"lng": number | null,"notes": string | null,"opening_hours": Json | null,"planned_cost": number | null,"position": number,"time": string | null,"title": string,"travel_mode": string | null,"trip_id": string,"type": string,"updated_at": string,"visit_minutes": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"booking_ref"?: string | null,"created_at"?: string,"day_index"?: number | null,"id"?: string,"lat"?: number | null,"link"?: string | null,"lng"?: number | null,"notes"?: string | null,"opening_hours"?: Json | null,"planned_cost"?: number | null,"position": number,"time"?: string | null,"title": string,"travel_mode"?: string | null,"trip_id": string,"type": string,"updated_at"?: string,"visit_minutes"?: number | null
                  }
                  Update: {
                    "address"?: string | null,"booking_ref"?: string | null,"created_at"?: string,"day_index"?: number | null,"id"?: string,"lat"?: number | null,"link"?: string | null,"lng"?: number | null,"notes"?: string | null,"opening_hours"?: Json | null,"planned_cost"?: number | null,"position"?: number,"time"?: string | null,"title"?: string,"travel_mode"?: string | null,"trip_id"?: string,"type"?: string,"updated_at"?: string,"visit_minutes"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_allowances": {
                  Row: {
                    "days": number,"user_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "days": number,"user_id"?: string,"year": number
                  }
                  Update: {
                    "days"?: number,"user_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_allowances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_days": {
                  Row: {
                    "day": string,"portion": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"portion"?: string,"user_id"?: string
                  }
                  Update: {
                    "day"?: string,"portion"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_days_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"packing_items": {
                  Row: {
                    "assigned_to": string | null,"created_at": string,"id": string,"packed": boolean,"title": string,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"created_at"?: string,"id"?: string,"packed"?: boolean,"title": string,"trip_id": string
                  }
                  Update: {
                    "assigned_to"?: string | null,"created_at"?: string,"id"?: string,"packed"?: boolean,"title"?: string,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "packing_items_trip_id_assigned_to_fkey"
      columns: ["trip_id","assigned_to"]
isOneToOne: false
      referencedRelation: "trip_members"
      referencedColumns: ["trip_id","user_id"]
    },{
      foreignKeyName: "packing_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "country_code": string | null,"created_at": string,"display_name": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "country_code"?: string | null,"created_at"?: string,"display_name": string,"id": string
                  }
                  Update: {
                    "country_code"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settlements": {
                  Row: {
                    "amount": number,"created_at": string,"from_user": string,"id": string,"paid_on": string,"to_user": string,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"from_user": string,"id"?: string,"paid_on": string,"to_user": string,"trip_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"from_user"?: string,"id"?: string,"paid_on"?: string,"to_user"?: string,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlements_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlements_trip_id_from_user_fkey"
      columns: ["trip_id","from_user"]
isOneToOne: false
      referencedRelation: "trip_members"
      referencedColumns: ["trip_id","user_id"]
    },{
      foreignKeyName: "settlements_trip_id_to_user_fkey"
      columns: ["trip_id","to_user"]
isOneToOne: false
      referencedRelation: "trip_members"
      referencedColumns: ["trip_id","user_id"]
    }
                  ]
                },"skipped_meals": {
                  Row: {
                    "day_index": number,"meal": string,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day_index": number,"meal": string,"trip_id": string
                  }
                  Update: {
                    "day_index"?: number,"meal"?: string,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "skipped_meals_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_invites": {
                  Row: {
                    "created_at": string,"created_by": string,"expires_at": string,"id": string,"revoked_at": string | null,"token_hash": string,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"expires_at"?: string,"id"?: string,"revoked_at"?: string | null,"token_hash": string,"trip_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"expires_at"?: string,"id"?: string,"revoked_at"?: string | null,"token_hash"?: string,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_invites_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_invites_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_members": {
                  Row: {
                    "joined_at": string,"left_at": string | null,"role": string,"trip_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "joined_at"?: string,"left_at"?: string | null,"role": string,"trip_id": string,"user_id": string
                  }
                  Update: {
                    "joined_at"?: string,"left_at"?: string | null,"role"?: string,"trip_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_members_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_view_links": {
                  Row: {
                    "created_at": string,"token_hash": string,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"token_hash": string,"trip_id": string
                  }
                  Update: {
                    "created_at"?: string,"token_hash"?: string,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_view_links_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: true
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trips": {
                  Row: {
                    "budget": number | null,"cover_path": string | null,"created_at": string,"currency": string,"end_date": string,"id": string,"name": string,"owner_id": string,"start_date": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "budget"?: number | null,"cover_path"?: string | null,"created_at"?: string,"currency": string,"end_date": string,"id"?: string,"name": string,"owner_id": string,"start_date": string,"updated_at"?: string
                  }
                  Update: {
                    "budget"?: number | null,"cover_path"?: string | null,"created_at"?: string,"currency"?: string,"end_date"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"start_date"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trips_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "app_numbers":
{ Args: Record<PropertyKey, never>; Returns: {
              "people": number,"recent": number,"step": string
            }[]
                           },
"arrange_items":
{ Args: { "places": Json,"trip": string }; Returns: undefined
                           },
"create_invite":
{ Args: { "trip": string }; Returns: string
                           },
"create_trip":
{ Args: { "budget"?: number,"currency": string,"end_date": string,"name": string,"start_date": string }; Returns: {
              "budget": number | null,
"cover_path": string | null,
"created_at": string,
"currency": string,
"end_date": string,
"id": string,
"name": string,
"owner_id": string,
"start_date": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "trips"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_view_link":
{ Args: { "trip": string }; Returns: string
                           },
"delete_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"insert_day":
{ Args: { "at_day": number,"trip": string }; Returns: undefined
                           },
"join_trip":
{ Args: { "token": string }; Returns: string
                           },
"leave_trip":
{ Args: { "trip": string }; Returns: undefined
                           },
"mark_feedback_seen":
{ Args: { "up_to": string }; Returns: undefined
                           },
"move_item":
{ Args: { "before_item": string,"item": string,"to_day": number }; Returns: undefined
                           },
"my_files":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"new_feedback_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"preview_invite":
{ Args: { "token": string }; Returns: {
              "end_date": string,"invited_by": string,"joined": boolean,"name": string,"start_date": string,"trip_id": string
            }[]
                           },
"read_feedback":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"device": string,"email": string,"id": string,"is_new": boolean,"message": string,"name": string,"page": string
            }[]
                           },
"remove_empty_day":
{ Args: { "at_day": number,"trip": string }; Returns: undefined
                           },
"remove_member":
{ Args: { "member": string,"trip": string }; Returns: undefined
                           },
"revoke_invite":
{ Args: { "trip": string }; Returns: undefined
                           },
"revoke_view_link":
{ Args: { "trip": string }; Returns: undefined
                           },
"save_expense":
{ Args: { "amount": number,"booking"?: string,"category": string,"expense": string,"item"?: string,"paid_by": string,"settles"?: boolean,"shares": Json,"spent_on": string,"title": string,"trip": string }; Returns: undefined
                           },
"trip_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "flights": number,"journeys": Json,"places": Json,"stops": number,"trip_id": string
            }[]
                           },
"view_trip":
{ Args: { "token": string }; Returns: Json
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
