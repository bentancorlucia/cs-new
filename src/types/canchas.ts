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
    PostgrestVersion: "14.18"
  }
  canchas: {
    Tables: {
      bloqueos: {
        Row: {
          cancha_id: string | null
          creado_por: string | null
          created_at: string
          fin: string
          id: string
          inicio: string
          motivo: string
          sede_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          cancha_id?: string | null
          creado_por?: string | null
          created_at?: string
          fin: string
          id?: string
          inicio: string
          motivo: string
          sede_id: string
          tipo?: string
        }
        Update: {
          cancha_id?: string | null
          creado_por?: string | null
          created_at?: string
          fin?: string
          id?: string
          inicio?: string
          motivo?: string
          sede_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "bloqueos_cancha_id_fkey"
            columns: ["cancha_id"]
            isOneToOne: false
            referencedRelation: "canchas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bloqueos_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      bloqueos_recurrentes: {
        Row: {
          activo: boolean
          cancha_id: string | null
          creado_por: string | null
          created_at: string
          desde: string
          dias: number[]
          hasta: string | null
          hora_fin: string
          hora_inicio: string
          id: string
          motivo: string
          sede_id: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          cancha_id?: string | null
          creado_por?: string | null
          created_at?: string
          desde: string
          dias: number[]
          hasta?: string | null
          hora_fin: string
          hora_inicio: string
          id?: string
          motivo: string
          sede_id: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          cancha_id?: string | null
          creado_por?: string | null
          created_at?: string
          desde?: string
          dias?: number[]
          hasta?: string | null
          hora_fin?: string
          hora_inicio?: string
          id?: string
          motivo?: string
          sede_id?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bloqueos_recurrentes_cancha_id_fkey"
            columns: ["cancha_id"]
            isOneToOne: false
            referencedRelation: "canchas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bloqueos_recurrentes_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      canchas: {
        Row: {
          activa: boolean
          codigo: string
          created_at: string
          cubierta: boolean
          deportes: string[]
          equipamiento: string[]
          id: string
          nombre: string
          notas: string | null
          orden: number
          sede_id: string
          superficie: string
          tipo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          codigo: string
          created_at?: string
          cubierta?: boolean
          deportes?: string[]
          equipamiento?: string[]
          id?: string
          nombre: string
          notas?: string | null
          orden?: number
          sede_id: string
          superficie: string
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activa?: boolean
          codigo?: string
          created_at?: string
          cubierta?: boolean
          deportes?: string[]
          equipamiento?: string[]
          id?: string
          nombre?: string
          notas?: string | null
          orden?: number
          sede_id?: string
          superficie?: string
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "canchas_sede_id_fkey"
            columns: ["sede_id"]
            isOneToOne: false
            referencedRelation: "sedes"
            referencedColumns: ["id"]
          },
        ]
      }
      reservas: {
        Row: {
          cancelada_at: string | null
          cancelada_por: string | null
          cancelada_por_nombre: string | null
          cancha_id: string
          created_at: string
          disciplina_id: number | null
          estado: string
          fin: string
          id: string
          inicio: string
          motivo: string | null
          motivo_cancelacion: string | null
          notas: string | null
          reservado_por: string | null
          reservado_por_nombre: string | null
          serie_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelada_at?: string | null
          cancelada_por?: string | null
          cancelada_por_nombre?: string | null
          cancha_id: string
          created_at?: string
          disciplina_id?: number | null
          estado?: string
          fin: string
          id?: string
          inicio: string
          motivo?: string | null
          motivo_cancelacion?: string | null
          notas?: string | null
          reservado_por?: string | null
          reservado_por_nombre?: string | null
          serie_id?: string | null
          updated_at?: string
        }
        Update: {
          cancelada_at?: string | null
          cancelada_por?: string | null
          cancelada_por_nombre?: string | null
          cancha_id?: string
          created_at?: string
          disciplina_id?: number | null
          estado?: string
          fin?: string
          id?: string
          inicio?: string
          motivo?: string | null
          motivo_cancelacion?: string | null
          notas?: string | null
          reservado_por?: string | null
          reservado_por_nombre?: string | null
          serie_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservas_cancha_id_fkey"
            columns: ["cancha_id"]
            isOneToOne: false
            referencedRelation: "canchas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_serie_id_fkey"
            columns: ["serie_id"]
            isOneToOne: false
            referencedRelation: "series"
            referencedColumns: ["id"]
          },
        ]
      }
      sedes: {
        Row: {
          activa: boolean
          created_at: string
          dias_habiles: number[]
          direccion: string | null
          duracion_turno_min: number
          hora_apertura: string
          hora_cierre: string
          id: string
          nombre: string
          orden: number
          plano: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          created_at?: string
          dias_habiles?: number[]
          direccion?: string | null
          duracion_turno_min?: number
          hora_apertura?: string
          hora_cierre?: string
          id?: string
          nombre: string
          orden?: number
          plano?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activa?: boolean
          created_at?: string
          dias_habiles?: number[]
          direccion?: string | null
          duracion_turno_min?: number
          hora_apertura?: string
          hora_cierre?: string
          id?: string
          nombre?: string
          orden?: number
          plano?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      series: {
        Row: {
          cancelada_at: string | null
          cancelada_por: string | null
          cancha_id: string
          creada_por: string | null
          creada_por_nombre: string | null
          created_at: string
          desde: string
          dias: number[]
          disciplina_id: number | null
          estado: string
          hasta: string
          hora_fin: string
          hora_inicio: string
          id: string
          motivo: string | null
          notas: string | null
        }
        ComputedFields: never
        Insert: {
          cancelada_at?: string | null
          cancelada_por?: string | null
          cancha_id: string
          creada_por?: string | null
          creada_por_nombre?: string | null
          created_at?: string
          desde: string
          dias: number[]
          disciplina_id?: number | null
          estado?: string
          hasta: string
          hora_fin: string
          hora_inicio: string
          id?: string
          motivo?: string | null
          notas?: string | null
        }
        Update: {
          cancelada_at?: string | null
          cancelada_por?: string | null
          cancha_id?: string
          creada_por?: string | null
          creada_por_nombre?: string | null
          created_at?: string
          desde?: string
          dias?: number[]
          disciplina_id?: number | null
          estado?: string
          hasta?: string
          hora_fin?: string
          hora_inicio?: string
          id?: string
          motivo?: string | null
          notas?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "series_cancha_id_fkey"
            columns: ["cancha_id"]
            isOneToOne: false
            referencedRelation: "canchas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _bloquear_sede: { Args: { p_sede: string }; Returns: undefined }
      _bloqueos_en: {
        Args: { p_desde: string; p_hasta: string; p_sede: string }
        Returns: {
          bloqueo_id: string
          cancha_id: string
          fin: string
          inicio: string
          motivo: string
          recurrente: boolean
          tipo: string
        }[]
      }
      _cancelar: {
        Args: { p_motivo: string; p_reserva: string }
        Returns: undefined
      }
      _describir: {
        Args: { p_cancha: string; p_fin: string; p_inicio: string }
        Returns: string
      }
      _dias_validos: { Args: { p: number[] }; Returns: boolean }
      _es_servidor: { Args: Record<PropertyKey, never>; Returns: boolean }
      _exigir_gestion: { Args: Record<PropertyKey, never>; Returns: undefined }
      _exigir_reserva: { Args: { p_disciplina: number }; Returns: undefined }
      _exigir_ver: { Args: Record<PropertyKey, never>; Returns: undefined }
      _fechas_serie: {
        Args: {
          p_cancha: string
          p_desde: string
          p_dias: number[]
          p_hasta: string
          p_hora_fin: string
          p_hora_inicio: string
        }
        Returns: {
          detalle: string
          estado: string
          fecha: string
          fin: string
          inicio: string
        }[]
      }
      _instante: { Args: { p_fecha: string; p_hora: string }; Returns: string }
      _local: { Args: { p: string }; Returns: string }
      _ocurrencias: {
        Args: {
          p_desde: string
          p_dias: number[]
          p_hasta: string
          p_hora_fin: string
          p_hora_inicio: string
        }
        Returns: {
          fecha: string
          fin: string
          inicio: string
        }[]
      }
      _plano_valido: { Args: { p: Json }; Returns: boolean }
      _problema_horario: {
        Args: {
          p_fin: string
          p_inicio: string
          s: Omit<
            Database["canchas"]["Tables"]["sedes"]["Row"],
            Database["canchas"]["Tables"]["sedes"]["ComputedFields"]
          >
        }
        Returns: string
      }
      _problema_turno: {
        Args: { p_cancha: string; p_fin: string; p_inicio: string }
        Returns: Record<string, unknown>
      }
      _puede_reservar: { Args: { p_disciplina: number }; Returns: boolean }
      _quien: {
        Args: { p_disciplina: number; p_motivo: string }
        Returns: string
      }
      _resolver_conflictos: {
        Args: { p_cancelar: boolean; p_ids: string[]; p_motivo: string }
        Returns: number
      }
      agenda: {
        Args: { p_desde: string; p_hasta: string; p_sede: string }
        Returns: Json
      }
      cancelar_reserva: {
        Args: { p_motivo?: string; p_reserva: string }
        Returns: undefined
      }
      cancelar_serie: {
        Args: { p_desde?: string; p_motivo?: string; p_serie: string }
        Returns: number
      }
      contexto: { Args: Record<PropertyKey, never>; Returns: Json }
      crear_bloqueo: {
        Args: {
          p_cancelar_conflictos?: boolean
          p_cancha: string
          p_fin: string
          p_inicio: string
          p_motivo: string
          p_sede: string
          p_tipo: string
        }
        Returns: Json
      }
      crear_bloqueo_recurrente: {
        Args: {
          p_cancelar_conflictos?: boolean
          p_cancha: string
          p_desde: string
          p_dias: number[]
          p_hasta: string
          p_hora_fin: string
          p_hora_inicio: string
          p_motivo: string
          p_sede: string
          p_tipo: string
        }
        Returns: Json
      }
      crear_serie: {
        Args: {
          p_cancha: string
          p_desde: string
          p_dias: number[]
          p_disciplina?: number
          p_hasta: string
          p_hora_fin: string
          p_hora_inicio: string
          p_motivo?: string
          p_notas?: string
          p_omitir_conflictos?: boolean
        }
        Returns: Json
      }
      eliminar_bloqueo: { Args: { p_bloqueo: string }; Returns: undefined }
      eliminar_bloqueo_recurrente: {
        Args: { p_bloqueo: string }
        Returns: undefined
      }
      previsualizar_serie: {
        Args: {
          p_cancha: string
          p_desde: string
          p_dias: number[]
          p_hasta: string
          p_hora_fin: string
          p_hora_inicio: string
        }
        Returns: {
          detalle: string
          estado: string
          fecha: string
          fin: string
          inicio: string
        }[]
      }
      puede_gestionar: { Args: Record<PropertyKey, never>; Returns: boolean }
      puede_ver: { Args: Record<PropertyKey, never>; Returns: boolean }
      reservar: {
        Args: {
          p_cancha: string
          p_disciplina?: number
          p_fin: string
          p_inicio: string
          p_motivo?: string
          p_notas?: string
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
  canchas: {
    Enums: {},
  },
} as const
