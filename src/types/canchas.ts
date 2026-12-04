// Tipos del schema `canchas` (supabase/migrations/20261204230000_canchas.sql).
// Escritos a mano con la forma de `supabase gen types`: al aplicar la
// migración, regenerarlos (generate_typescript_types, schema canchas).

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  canchas: {
    Tables: {
      bloqueos: {
        Row: {
          cancha_id: string | null
          created_at: string
          creado_por: string | null
          fin: string
          id: string
          inicio: string
          motivo: string
          sede_id: string
          tipo: string
        }
        Insert: {
          cancha_id?: string | null
          created_at?: string
          creado_por?: string | null
          fin: string
          id?: string
          inicio: string
          motivo: string
          sede_id: string
          tipo?: string
        }
        Update: {
          cancha_id?: string | null
          created_at?: string
          creado_por?: string | null
          fin?: string
          id?: string
          inicio?: string
          motivo?: string
          sede_id?: string
          tipo?: string
        }
        Relationships: []
      }
      bloqueos_recurrentes: {
        Row: {
          activo: boolean
          cancha_id: string | null
          created_at: string
          creado_por: string | null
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
        Insert: {
          activo?: boolean
          cancha_id?: string | null
          created_at?: string
          creado_por?: string | null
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
          created_at?: string
          creado_por?: string | null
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
        Relationships: []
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
          updated_at: string
          updated_by: string | null
        }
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
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      reservas: {
        Row: {
          cancha_id: string
          cancelada_at: string | null
          cancelada_por: string | null
          cancelada_por_nombre: string | null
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
        Insert: {
          cancha_id: string
          cancelada_at?: string | null
          cancelada_por?: string | null
          cancelada_por_nombre?: string | null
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
          cancha_id?: string
          cancelada_at?: string | null
          cancelada_por?: string | null
          cancelada_por_nombre?: string | null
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
        Relationships: []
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
          plano: Json
          updated_at: string
          updated_by: string | null
        }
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
          plano?: Json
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
          plano?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      series: {
        Row: {
          cancha_id: string
          cancelada_at: string | null
          cancelada_por: string | null
          created_at: string
          creada_por: string | null
          creada_por_nombre: string | null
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
        Insert: {
          cancha_id: string
          cancelada_at?: string | null
          cancelada_por?: string | null
          created_at?: string
          creada_por?: string | null
          creada_por_nombre?: string | null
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
          cancha_id?: string
          cancelada_at?: string | null
          cancelada_por?: string | null
          created_at?: string
          creada_por?: string | null
          creada_por_nombre?: string | null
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
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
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
          p_cancha: string | null
          p_fin: string
          p_inicio: string
          p_motivo: string
          p_sede: string | null
          p_tipo: string
        }
        Returns: Json
      }
      crear_bloqueo_recurrente: {
        Args: {
          p_cancelar_conflictos?: boolean
          p_cancha: string | null
          p_desde: string
          p_dias: number[]
          p_hasta: string | null
          p_hora_fin: string
          p_hora_inicio: string
          p_motivo: string
          p_sede: string | null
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
          detalle: string | null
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
