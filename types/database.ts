
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "drivers": {
                  Row: {
                    "created_at": string,"driver_code": string | null,"full_name": string,"id": string,"is_active": boolean,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"driver_code"?: string | null,"full_name": string,"id"?: string,"is_active"?: boolean,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"driver_code"?: string | null,"full_name"?: string,"id"?: string,"is_active"?: boolean,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"goods_receipt_items": {
                  Row: {
                    "base_quantity": number,"condition": string,"conversion_factor_snapshot": number,"created_at": string,"id": string,"notes": string | null,"product_id": string,"quantity": number,"receipt_id": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_quantity": number,"condition"?: string,"conversion_factor_snapshot": number,"created_at"?: string,"id"?: string,"notes"?: string | null,"product_id": string,"quantity": number,"receipt_id": string,"unit_id": string
                  }
                  Update: {
                    "base_quantity"?: number,"condition"?: string,"conversion_factor_snapshot"?: number,"created_at"?: string,"id"?: string,"notes"?: string | null,"product_id"?: string,"quantity"?: number,"receipt_id"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goods_receipt_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipt_items_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "goods_receipts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipt_items_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"goods_receipts": {
                  Row: {
                    "created_at": string,"destination_location_id": string,"id": string,"notes": string | null,"posted_at": string | null,"posted_by": string | null,"receipt_date": string,"receipt_no": string,"recorded_by": string | null,"status": string,"supplier_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"destination_location_id": string,"id"?: string,"notes"?: string | null,"posted_at"?: string | null,"posted_by"?: string | null,"receipt_date": string,"receipt_no": string,"recorded_by"?: string | null,"status"?: string,"supplier_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"destination_location_id"?: string,"id"?: string,"notes"?: string | null,"posted_at"?: string | null,"posted_by"?: string | null,"receipt_date"?: string,"receipt_no"?: string,"recorded_by"?: string | null,"status"?: string,"supplier_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goods_receipts_destination_location_id_fkey"
      columns: ["destination_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_posted_by_fkey"
      columns: ["posted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goods_receipts_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "created_at": string,"id": string,"movement_type": string,"notes": string | null,"occurred_at": string,"product_id": string,"quantity_delta_base": number,"recorded_by": string | null,"reference_id": string,"reference_line_id": string | null,"reference_type": string,"reversal_of_id": string | null,"stock_condition": string,"stock_location_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"movement_type": string,"notes"?: string | null,"occurred_at"?: string,"product_id": string,"quantity_delta_base": number,"recorded_by"?: string | null,"reference_id": string,"reference_line_id"?: string | null,"reference_type": string,"reversal_of_id"?: string | null,"stock_condition": string,"stock_location_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"movement_type"?: string,"notes"?: string | null,"occurred_at"?: string,"product_id"?: string,"quantity_delta_base"?: number,"recorded_by"?: string | null,"reference_id"?: string,"reference_line_id"?: string | null,"reference_type"?: string,"reversal_of_id"?: string | null,"stock_condition"?: string,"stock_location_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_reversal_of_id_fkey"
      columns: ["reversal_of_id"]
isOneToOne: false
      referencedRelation: "inventory_movements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_stock_location_id_fkey"
      columns: ["stock_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    }
                  ]
                },"product_categories": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_active": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_unit_conversions": {
                  Row: {
                    "created_at": string,"factor_to_base": number,"id": string,"is_active": boolean,"product_id": string,"unit_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"factor_to_base": number,"id"?: string,"is_active"?: boolean,"product_id": string,"unit_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"factor_to_base"?: number,"id"?: string,"is_active"?: boolean,"product_id"?: string,"unit_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_unit_conversions_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_unit_conversions_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "base_unit_id": string,"category_id": string | null,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"name": string,"sku": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_unit_id": string,"category_id"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"sku": string,"updated_at"?: string
                  }
                  Update: {
                    "base_unit_id"?: string,"category_id"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"sku"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_base_unit_id_fkey"
      columns: ["base_unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"is_active": boolean,"role": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"id": string,"is_active"?: boolean,"role": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"is_active"?: boolean,"role"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"salespeople": {
                  Row: {
                    "created_at": string,"full_name": string,"id": string,"is_active": boolean,"phone": string | null,"salesperson_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name": string,"id"?: string,"is_active"?: boolean,"phone"?: string | null,"salesperson_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"phone"?: string | null,"salesperson_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stock_locations": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"location_type": string,"name": string,"salesperson_id": string | null,"transfer_id": string | null,"updated_at": string,"vehicle_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"location_type": string,"name": string,"salesperson_id"?: string | null,"transfer_id"?: string | null,"updated_at"?: string,"vehicle_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"location_type"?: string,"name"?: string,"salesperson_id"?: string | null,"transfer_id"?: string | null,"updated_at"?: string,"vehicle_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_locations_salesperson_id_fkey"
      columns: ["salesperson_id"]
isOneToOne: false
      referencedRelation: "salespeople"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_locations_transfer_fk"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "stock_transfers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_locations_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_return_items": {
                  Row: {
                    "base_quantity": number,"condition": string,"conversion_factor_snapshot": number,"created_at": string,"id": string,"notes": string | null,"product_id": string,"quantity": number,"return_id": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_quantity": number,"condition": string,"conversion_factor_snapshot": number,"created_at"?: string,"id"?: string,"notes"?: string | null,"product_id": string,"quantity": number,"return_id": string,"unit_id": string
                  }
                  Update: {
                    "base_quantity"?: number,"condition"?: string,"conversion_factor_snapshot"?: number,"created_at"?: string,"id"?: string,"notes"?: string | null,"product_id"?: string,"quantity"?: number,"return_id"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_return_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_return_items_return_id_fkey"
      columns: ["return_id"]
isOneToOne: false
      referencedRelation: "stock_returns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_return_items_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_returns": {
                  Row: {
                    "created_at": string,"destination_location_id": string,"id": string,"notes": string | null,"posted_at": string | null,"posted_by": string | null,"recorded_by": string | null,"return_date": string,"return_no": string,"source_location_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"destination_location_id": string,"id"?: string,"notes"?: string | null,"posted_at"?: string | null,"posted_by"?: string | null,"recorded_by"?: string | null,"return_date": string,"return_no": string,"source_location_id": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"destination_location_id"?: string,"id"?: string,"notes"?: string | null,"posted_at"?: string | null,"posted_by"?: string | null,"recorded_by"?: string | null,"return_date"?: string,"return_no"?: string,"source_location_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_returns_destination_location_id_fkey"
      columns: ["destination_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_returns_posted_by_fkey"
      columns: ["posted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_returns_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_returns_source_location_id_fkey"
      columns: ["source_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_transfer_items": {
                  Row: {
                    "base_quantity": number,"conversion_factor_snapshot": number,"created_at": string,"id": string,"product_id": string,"quantity": number,"transfer_id": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_quantity": number,"conversion_factor_snapshot": number,"created_at"?: string,"id"?: string,"product_id": string,"quantity": number,"transfer_id": string,"unit_id": string
                  }
                  Update: {
                    "base_quantity"?: number,"conversion_factor_snapshot"?: number,"created_at"?: string,"id"?: string,"product_id"?: string,"quantity"?: number,"transfer_id"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_transfer_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfer_items_transfer_id_fkey"
      columns: ["transfer_id"]
isOneToOne: false
      referencedRelation: "stock_transfers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfer_items_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_transfers": {
                  Row: {
                    "created_at": string,"destination_location_id": string,"dispatched_at": string | null,"dispatched_by": string | null,"driver_id_snapshot": string | null,"id": string,"notes": string | null,"received_at": string | null,"received_by": string | null,"recorded_by": string | null,"source_location_id": string,"status": string,"transfer_date": string,"transfer_no": string,"transfer_type": string,"transit_location_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"destination_location_id": string,"dispatched_at"?: string | null,"dispatched_by"?: string | null,"driver_id_snapshot"?: string | null,"id"?: string,"notes"?: string | null,"received_at"?: string | null,"received_by"?: string | null,"recorded_by"?: string | null,"source_location_id": string,"status"?: string,"transfer_date": string,"transfer_no": string,"transfer_type": string,"transit_location_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"destination_location_id"?: string,"dispatched_at"?: string | null,"dispatched_by"?: string | null,"driver_id_snapshot"?: string | null,"id"?: string,"notes"?: string | null,"received_at"?: string | null,"received_by"?: string | null,"recorded_by"?: string | null,"source_location_id"?: string,"status"?: string,"transfer_date"?: string,"transfer_no"?: string,"transfer_type"?: string,"transit_location_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_transfers_destination_location_id_fkey"
      columns: ["destination_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_dispatched_by_fkey"
      columns: ["dispatched_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_driver_id_snapshot_fkey"
      columns: ["driver_id_snapshot"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_received_by_fkey"
      columns: ["received_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_source_location_id_fkey"
      columns: ["source_location_id"]
isOneToOne: false
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_transit_location_id_fkey"
      columns: ["transit_location_id"]
isOneToOne: true
      referencedRelation: "stock_locations"
      referencedColumns: ["id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "address": string | null,"created_at": string,"id": string,"is_active": boolean,"name": string,"phone": string | null,"supplier_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"phone"?: string | null,"supplier_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"phone"?: string | null,"supplier_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"units": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"is_active": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vehicle_driver_assignments": {
                  Row: {
                    "assigned_by": string | null,"assigned_from": string,"assigned_until": string | null,"created_at": string,"driver_id": string,"id": string,"reason": string | null,"vehicle_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"assigned_from": string,"assigned_until"?: string | null,"created_at"?: string,"driver_id": string,"id"?: string,"reason"?: string | null,"vehicle_id": string
                  }
                  Update: {
                    "assigned_by"?: string | null,"assigned_from"?: string,"assigned_until"?: string | null,"created_at"?: string,"driver_id"?: string,"id"?: string,"reason"?: string | null,"vehicle_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicle_driver_assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicle_driver_assignments_driver_id_fkey"
      columns: ["driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicle_driver_assignments_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"vehicles": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"license_plate": string,"name": string,"notes": string | null,"updated_at": string,"vehicle_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"license_plate": string,"name": string,"notes"?: string | null,"updated_at"?: string,"vehicle_code": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"license_plate"?: string,"name"?: string,"notes"?: string | null,"updated_at"?: string,"vehicle_code"?: string
                  }
                  Relationships: [
                    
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
