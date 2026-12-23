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
    PostgrestVersion: "17.2"
  }
  private: {
    Tables: {
      cash_settlements: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          payment_method: string
          recorded_by: string
          settlement_date: string
          store_location_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_method?: string
          recorded_by: string
          settlement_date: string
          store_location_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_method?: string
          recorded_by?: string
          settlement_date?: string
          store_location_id?: string
        }
        Relationships: []
      }
      employee_advances: {
        Row: {
          advance_date: string
          amount: number
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          payment_method: string
          recorded_by: string
        }
        ComputedFields: never
        Insert: {
          advance_date: string
          amount: number
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          payment_method: string
          recorded_by: string
        }
        Update: {
          advance_date?: string
          amount?: number
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          payment_method?: string
          recorded_by?: string
        }
        Relationships: []
      }
      financial_accounts: {
        Row: {
          account_type: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          account_type: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          account_type?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      financial_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string
          description: string | null
          expense_date: string
          id: string
          payment_method: string
          related_employee_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          created_by: string
          description?: string | null
          expense_date: string
          id?: string
          payment_method?: string
          related_employee_id?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string
          description?: string | null
          expense_date?: string
          id?: string
          payment_method?: string
          related_employee_id?: string | null
        }
        Relationships: []
      }
      inventory_movement_costs: {
        Row: {
          created_at: string
          movement_id: string
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          movement_id: string
          unit_cost: number
        }
        Update: {
          created_at?: string
          movement_id?: string
          unit_cost?: number
        }
        Relationships: []
      }
      journal_entries: {
        Row: {
          created_at: string
          created_by: string
          entry_date: string
          entry_no: string
          id: string
          memo: string | null
          posted_at: string
          source_id: string | null
          source_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          entry_date: string
          entry_no: string
          id?: string
          memo?: string | null
          posted_at?: string
          source_id?: string | null
          source_type: string
        }
        Update: {
          created_at?: string
          created_by?: string
          entry_date?: string
          entry_no?: string
          id?: string
          memo?: string | null
          posted_at?: string
          source_id?: string | null
          source_type?: string
        }
        Relationships: []
      }
      journal_lines: {
        Row: {
          account_id: string
          created_at: string
          credit: number
          debit: number
          description: string | null
          employee_id: string | null
          id: string
          journal_entry_id: string
          location_id: string | null
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          credit?: number
          debit?: number
          description?: string | null
          employee_id?: string | null
          id?: string
          journal_entry_id: string
          location_id?: string | null
          supplier_id?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          credit?: number
          debit?: number
          description?: string | null
          employee_id?: string | null
          id?: string
          journal_entry_id?: string
          location_id?: string | null
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "financial_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_lines_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_records: {
        Row: {
          advances: number
          allowances: number
          base_salary: number
          created_at: string
          deductions: number
          employee_id: string
          entered_by: string
          id: string
          incentives: number
          net_pay: number
          notes: string | null
          paid_at: string | null
          payment_method: string | null
          payroll_month: string
          status: string
        }
        ComputedFields: never
        Insert: {
          advances?: number
          allowances?: number
          base_salary?: number
          created_at?: string
          deductions?: number
          employee_id: string
          entered_by: string
          id?: string
          incentives?: number
          net_pay?: number
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payroll_month: string
          status?: string
        }
        Update: {
          advances?: number
          allowances?: number
          base_salary?: number
          created_at?: string
          deductions?: number
          employee_id?: string
          entered_by?: string
          id?: string
          incentives?: number
          net_pay?: number
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payroll_month?: string
          status?: string
        }
        Relationships: []
      }
      receipt_line_prices: {
        Row: {
          purchase_unit_price: number
          receipt_line_id: string
          selling_unit_price: number
          set_at: string
          set_by: string
        }
        ComputedFields: never
        Insert: {
          purchase_unit_price: number
          receipt_line_id: string
          selling_unit_price: number
          set_at?: string
          set_by: string
        }
        Update: {
          purchase_unit_price?: number
          receipt_line_id?: string
          selling_unit_price?: number
          set_at?: string
          set_by?: string
        }
        Relationships: []
      }
      store_sale_line_financials: {
        Row: {
          discount_amount: number
          entered_at: string
          entered_by: string
          sale_unit_price: number
          sales_line_id: string
        }
        ComputedFields: never
        Insert: {
          discount_amount?: number
          entered_at?: string
          entered_by: string
          sale_unit_price: number
          sales_line_id: string
        }
        Update: {
          discount_amount?: number
          entered_at?: string
          entered_by?: string
          sale_unit_price?: number
          sales_line_id?: string
        }
        Relationships: []
      }
      supplier_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          payment_date: string
          payment_method: string
          recorded_by: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_date: string
          payment_method: string
          recorded_by: string
          supplier_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_date?: string
          payment_method?: string
          recorded_by?: string
          supplier_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      current_app_role: { Args: Record<PropertyKey, never>; Returns: string }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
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
      employees: {
        Row: {
          created_at: string
          employee_code: string | null
          full_name: string
          hire_date: string | null
          id: string
          is_active: boolean
          job_role: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_code?: string | null
          full_name: string
          hire_date?: string | null
          id?: string
          is_active?: boolean
          job_role: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          employee_code?: string | null
          full_name?: string
          hire_date?: string | null
          id?: string
          is_active?: boolean
          job_role?: string
          phone?: string | null
        }
        Relationships: []
      }
      gift_issue_lines: {
        Row: {
          gift_issue_id: string
          id: string
          product_id: string
          quantity: number
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          gift_issue_id: string
          id?: string
          product_id: string
          quantity: number
          unit_id: string
        }
        Update: {
          gift_issue_id?: string
          id?: string
          product_id?: string
          quantity?: number
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_issue_lines_gift_issue_id_fkey"
            columns: ["gift_issue_id"]
            isOneToOne: false
            referencedRelation: "gift_issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_issue_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_issue_lines_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_issues: {
        Row: {
          created_at: string
          id: string
          issue_no: string
          issued_at: string
          reason: string | null
          recipient_name: string | null
          recorded_by: string | null
          sales_employee_id: string | null
          source_location_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          issue_no: string
          issued_at?: string
          reason?: string | null
          recipient_name?: string | null
          recorded_by?: string | null
          sales_employee_id?: string | null
          source_location_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          issue_no?: string
          issued_at?: string
          reason?: string | null
          recipient_name?: string | null
          recorded_by?: string | null
          sales_employee_id?: string | null
          source_location_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_issues_sales_employee_id_fkey"
            columns: ["sales_employee_id"]
            isOneToOne: false
            referencedRelation: "admin_employee_activity"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "gift_issues_sales_employee_id_fkey"
            columns: ["sales_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_issues_source_location_id_fkey"
            columns: ["source_location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "gift_issues_source_location_id_fkey"
            columns: ["source_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      goods_receipt_lines: {
        Row: {
          condition: string
          created_at: string
          id: string
          product_id: string
          quantity: number
          receipt_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          condition?: string
          created_at?: string
          id?: string
          product_id: string
          quantity: number
          receipt_id: string
          unit_id: string
        }
        Update: {
          condition?: string
          created_at?: string
          id?: string
          product_id?: string
          quantity?: number
          receipt_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipt_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_lines_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "goods_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_lines_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      goods_receipts: {
        Row: {
          created_at: string
          id: string
          location_id: string
          notes: string | null
          posted_at: string | null
          posted_by: string | null
          receipt_no: string
          received_at: string
          recorded_by: string | null
          status: string
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_id: string
          notes?: string | null
          posted_at?: string | null
          posted_by?: string | null
          receipt_no: string
          received_at?: string
          recorded_by?: string | null
          status?: string
          supplier_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string
          notes?: string | null
          posted_at?: string | null
          posted_by?: string | null
          receipt_no?: string
          received_at?: string
          recorded_by?: string | null
          status?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "goods_receipts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "admin_payable_balances"
            referencedColumns: ["supplier_id"]
          },
          {
            foreignKeyName: "goods_receipts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          condition: string
          id: string
          location_id: string
          movement_type: string
          notes: string | null
          occurred_at: string
          product_id: string
          quantity_delta: number
          recorded_by: string | null
          reference_id: string | null
          reference_table: string | null
        }
        ComputedFields: never
        Insert: {
          condition: string
          id?: string
          location_id: string
          movement_type: string
          notes?: string | null
          occurred_at?: string
          product_id: string
          quantity_delta: number
          recorded_by?: string | null
          reference_id?: string | null
          reference_table?: string | null
        }
        Update: {
          condition?: string
          id?: string
          location_id?: string
          movement_type?: string
          notes?: string | null
          occurred_at?: string
          product_id?: string
          quantity_delta?: number
          recorded_by?: string | null
          reference_id?: string | null
          reference_table?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "inventory_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          code: string
          created_at: string
          id: string
          is_active: boolean
          location_type: string
          name: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          location_type: string
          name: string
        }
        Update: {
          address?: string | null
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          location_type?: string
          name?: string
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      product_unit_conversions: {
        Row: {
          factor: number
          from_unit_id: string
          id: string
          product_id: string
          to_unit_id: string
        }
        ComputedFields: never
        Insert: {
          factor: number
          from_unit_id: string
          id?: string
          product_id: string
          to_unit_id: string
        }
        Update: {
          factor?: number
          from_unit_id?: string
          id?: string
          product_id?: string
          to_unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_unit_conversions_from_unit_id_fkey"
            columns: ["from_unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_unit_conversions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_unit_conversions_to_unit_id_fkey"
            columns: ["to_unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          base_unit_id: string | null
          category_id: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          sku: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_unit_id?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          sku: string
          updated_at?: string
        }
        Update: {
          base_unit_id?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sku?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_base_unit_id_fkey"
            columns: ["base_unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          employee_id: string | null
          full_name: string
          is_active: boolean
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id?: string | null
          full_name?: string
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string | null
          full_name?: string
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "admin_employee_activity"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "profiles_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_transfer_lines: {
        Row: {
          condition: string
          id: string
          product_id: string
          quantity: number
          transfer_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          condition?: string
          id?: string
          product_id: string
          quantity: number
          transfer_id: string
          unit_id: string
        }
        Update: {
          condition?: string
          id?: string
          product_id?: string
          quantity?: number
          transfer_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfer_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_lines_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "stock_transfers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_lines_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_transfers: {
        Row: {
          created_at: string
          destination_location_id: string
          id: string
          notes: string | null
          received_at: string | null
          received_by: string | null
          recorded_by: string | null
          source_location_id: string
          status: string
          transfer_no: string
          transferred_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination_location_id: string
          id?: string
          notes?: string | null
          received_at?: string | null
          received_by?: string | null
          recorded_by?: string | null
          source_location_id: string
          status?: string
          transfer_no: string
          transferred_at?: string | null
        }
        Update: {
          created_at?: string
          destination_location_id?: string
          id?: string
          notes?: string | null
          received_at?: string | null
          received_by?: string | null
          recorded_by?: string | null
          source_location_id?: string
          status?: string
          transfer_no?: string
          transferred_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfers_destination_location_id_fkey"
            columns: ["destination_location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "stock_transfers_destination_location_id_fkey"
            columns: ["destination_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_source_location_id_fkey"
            columns: ["source_location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "stock_transfers_source_location_id_fkey"
            columns: ["source_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      store_return_lines: {
        Row: {
          condition: string
          id: string
          product_id: string
          quantity: number
          return_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          condition: string
          id?: string
          product_id: string
          quantity: number
          return_id: string
          unit_id: string
        }
        Update: {
          condition?: string
          id?: string
          product_id?: string
          quantity?: number
          return_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_return_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_return_lines_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "store_returns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_return_lines_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      store_returns: {
        Row: {
          created_at: string
          id: string
          reason: string | null
          receiving_location_id: string
          recorded_by: string | null
          return_no: string
          returned_at: string
          source_store_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason?: string | null
          receiving_location_id: string
          recorded_by?: string | null
          return_no: string
          returned_at?: string
          source_store_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string | null
          receiving_location_id?: string
          recorded_by?: string | null
          return_no?: string
          returned_at?: string
          source_store_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_returns_receiving_location_id_fkey"
            columns: ["receiving_location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "store_returns_receiving_location_id_fkey"
            columns: ["receiving_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_returns_source_store_id_fkey"
            columns: ["source_store_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "store_returns_source_store_id_fkey"
            columns: ["source_store_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      store_sales_report_lines: {
        Row: {
          id: string
          product_id: string
          quantity_sold: number
          report_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          product_id: string
          quantity_sold: number
          report_id: string
          unit_id: string
        }
        Update: {
          id?: string
          product_id?: string
          quantity_sold?: number
          report_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_sales_report_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sales_report_lines_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "store_sales_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_sales_report_lines_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      store_sales_reports: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          report_no: string
          reported_by: string | null
          sales_date: string
          status: string
          store_location_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          report_no: string
          reported_by?: string | null
          sales_date: string
          status?: string
          store_location_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          report_no?: string
          reported_by?: string | null
          sales_date?: string
          status?: string
          store_location_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_sales_reports_store_location_id_fkey"
            columns: ["store_location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "store_sales_reports_store_location_id_fkey"
            columns: ["store_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
        }
        Relationships: []
      }
      units: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      admin_cash_flow: {
        Row: {
          entry_date: string | null
          net_cash_flow: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_cash_settlements: {
        Row: {
          amount: number | null
          created_at: string | null
          id: string | null
          notes: string | null
          payment_method: string | null
          settlement_date: string | null
          store_location_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string | null
          id?: string | null
          notes?: string | null
          payment_method?: string | null
          settlement_date?: string | null
          store_location_id?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string | null
          id?: string | null
          notes?: string | null
          payment_method?: string | null
          settlement_date?: string | null
          store_location_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_settlements_store_location_id_fkey"
            columns: ["store_location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "cash_settlements_store_location_id_fkey"
            columns: ["store_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_employee_activity: {
        Row: {
          account_active: boolean | null
          account_name: string | null
          auth_user_id: string | null
          employee_code: string | null
          employee_id: string | null
          employee_name: string | null
          last_activity: string | null
          movement_count: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_employee_advances: {
        Row: {
          advance_date: string | null
          amount: number | null
          created_at: string | null
          employee_id: string | null
          employee_name: string | null
          id: string | null
          notes: string | null
          payment_method: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "employee_advances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "admin_employee_activity"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "employee_advances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_expense_records: {
        Row: {
          amount: number | null
          category: string | null
          created_at: string | null
          description: string | null
          expense_date: string | null
          id: string | null
          payment_method: string | null
          related_employee_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          category?: string | null
          created_at?: string | null
          description?: string | null
          expense_date?: string | null
          id?: string | null
          payment_method?: string | null
          related_employee_id?: string | null
        }
        Update: {
          amount?: number | null
          category?: string | null
          created_at?: string | null
          description?: string | null
          expense_date?: string | null
          id?: string | null
          payment_method?: string | null
          related_employee_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_expenses_related_employee_id_fkey"
            columns: ["related_employee_id"]
            isOneToOne: false
            referencedRelation: "admin_employee_activity"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "financial_expenses_related_employee_id_fkey"
            columns: ["related_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_opening_stock_entries: {
        Row: {
          condition: string | null
          id: string | null
          location_id: string | null
          location_name: string | null
          occurred_at: string | null
          product_id: string | null
          product_name: string | null
          quantity_delta: number | null
          unit_cost: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "inventory_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "inventory_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_payable_balances: {
        Row: {
          outstanding: number | null
          supplier_id: string | null
          supplier_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_payroll_records: {
        Row: {
          advances: number | null
          allowances: number | null
          base_salary: number | null
          created_at: string | null
          deductions: number | null
          employee_id: string | null
          id: string | null
          incentives: number | null
          net_pay: number | null
          notes: string | null
          paid_at: string | null
          payment_method: string | null
          payroll_month: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          advances?: number | null
          allowances?: number | null
          base_salary?: number | null
          created_at?: string | null
          deductions?: number | null
          employee_id?: string | null
          id?: string | null
          incentives?: number | null
          net_pay?: number | null
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payroll_month?: string | null
          status?: string | null
        }
        Update: {
          advances?: number | null
          allowances?: number | null
          base_salary?: number | null
          created_at?: string | null
          deductions?: number | null
          employee_id?: string | null
          id?: string | null
          incentives?: number | null
          net_pay?: number | null
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payroll_month?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "admin_employee_activity"
            referencedColumns: ["employee_id"]
          },
          {
            foreignKeyName: "payroll_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_profit_loss: {
        Row: {
          account_code: string | null
          account_name: string | null
          account_type: string | null
          amount: number | null
          period: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_receivable_balances: {
        Row: {
          outstanding: number | null
          store_location_id: string | null
          store_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_supplier_payments: {
        Row: {
          amount: number | null
          created_at: string | null
          id: string | null
          notes: string | null
          payment_date: string | null
          payment_method: string | null
          supplier_id: string | null
          supplier_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "admin_payable_balances"
            referencedColumns: ["supplier_id"]
          },
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_balances: {
        Row: {
          condition: string | null
          location_id: string | null
          product_id: string | null
          quantity: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "inventory_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "admin_receivable_balances"
            referencedColumns: ["store_location_id"]
          },
          {
            foreignKeyName: "inventory_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_create_payroll: {
        Args: {
          p_advances: number
          p_allowances: number
          p_base_salary: number
          p_deductions: number
          p_employee_id: string
          p_incentives: number
          p_notes?: string
          p_payroll_month: string
        }
        Returns: string
      }
      admin_pay_payroll: {
        Args: { p_payment_method: string; p_payroll_id: string }
        Returns: undefined
      }
      admin_post_gift_issue: {
        Args: { p_gift_issue_id: string }
        Returns: undefined
      }
      admin_post_payroll: { Args: { p_payroll_id: string }; Returns: undefined }
      admin_price_and_post_receipt: {
        Args: { p_prices: Json; p_receipt_id: string }
        Returns: undefined
      }
      admin_record_employee_advance: {
        Args: {
          p_advance_date: string
          p_amount: number
          p_employee_id: string
          p_notes?: string
          p_payment_method: string
        }
        Returns: string
      }
      admin_record_expense: {
        Args: {
          p_amount: number
          p_category: string
          p_description: string
          p_expense_date: string
          p_payment_method: string
          p_related_employee_id?: string
        }
        Returns: string
      }
      admin_record_opening_stock: {
        Args: {
          p_condition: string
          p_location_id: string
          p_product_id: string
          p_quantity: number
          p_unit_cost: number
        }
        Returns: string
      }
      admin_record_supplier_payment: {
        Args: {
          p_amount: number
          p_notes?: string
          p_payment_date: string
          p_payment_method: string
          p_supplier_id: string
        }
        Returns: string
      }
      admin_set_store_sale_line_financials: {
        Args: {
          p_discount_amount?: number
          p_sale_unit_price: number
          p_sales_line_id: string
        }
        Returns: undefined
      }
      dispatch_stock_transfer: {
        Args: { p_transfer_id: string }
        Returns: undefined
      }
      post_store_return: { Args: { p_return_id: string }; Returns: undefined }
      post_store_sales_report: {
        Args: { p_report_id: string }
        Returns: undefined
      }
      receive_stock_transfer: {
        Args: { p_transfer_id: string }
        Returns: undefined
      }
      record_consignment_settlement: {
        Args: {
          p_amount: number
          p_notes?: string
          p_payment_method: string
          p_settlement_date: string
          p_store_location_id: string
        }
        Returns: string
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
  private: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
