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
  comunicaciones: {
    Tables: {
      automatizaciones: {
        Row: {
          activa: boolean
          clave: string
          descripcion: string | null
          modo: string
          nombre: string
          parametros: NonNullable<Json>
          plantilla_clave: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          clave: string
          descripcion?: string | null
          modo: string
          nombre: string
          parametros?: NonNullable<Json>
          plantilla_clave: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activa?: boolean
          clave?: string
          descripcion?: string | null
          modo?: string
          nombre?: string
          parametros?: NonNullable<Json>
          plantilla_clave?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automatizaciones_plantilla_clave_fkey"
            columns: ["plantilla_clave"]
            isOneToOne: false
            referencedRelation: "plantillas"
            referencedColumns: ["clave"]
          },
        ]
      }
      config: {
        Row: {
          id: boolean
          ig_limite_24h: number
          limite_por_hora: number
          limite_por_tanda: number
          molde_html: string | null
          pie: string | null
          remitente_email: string
          remitente_nombre: string
          responder_a: string | null
          updated_at: string
          updated_by: string | null
          whatsapp_mensajes: NonNullable<Json>
          whatsapp_tienda: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          ig_limite_24h?: number
          limite_por_hora?: number
          limite_por_tanda?: number
          molde_html?: string | null
          pie?: string | null
          remitente_email?: string
          remitente_nombre?: string
          responder_a?: string | null
          updated_at?: string
          updated_by?: string | null
          whatsapp_mensajes?: NonNullable<Json>
          whatsapp_tienda?: string | null
        }
        Update: {
          id?: boolean
          ig_limite_24h?: number
          limite_por_hora?: number
          limite_por_tanda?: number
          molde_html?: string | null
          pie?: string | null
          remitente_email?: string
          remitente_nombre?: string
          responder_a?: string | null
          updated_at?: string
          updated_by?: string | null
          whatsapp_mensajes?: NonNullable<Json>
          whatsapp_tienda?: string | null
        }
        Relationships: []
      }
      corridas: {
        Row: {
          cantidad: number
          clave: string
          created_at: string
          envio_id: string | null
          id: number
          periodo: string
        }
        ComputedFields: never
        Insert: {
          cantidad?: number
          clave: string
          created_at?: string
          envio_id?: string | null
          id?: never
          periodo: string
        }
        Update: {
          cantidad?: number
          clave?: string
          created_at?: string
          envio_id?: string | null
          id?: never
          periodo?: string
        }
        Relationships: [
          {
            foreignKeyName: "corridas_clave_fkey"
            columns: ["clave"]
            isOneToOne: false
            referencedRelation: "automatizaciones"
            referencedColumns: ["clave"]
          },
          {
            foreignKeyName: "corridas_envio_id_fkey"
            columns: ["envio_id"]
            isOneToOne: false
            referencedRelation: "envios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corridas_envio_id_fkey"
            columns: ["envio_id"]
            isOneToOne: false
            referencedRelation: "envios_resumen"
            referencedColumns: ["id"]
          },
        ]
      }
      envios: {
        Row: {
          aprobado_at: string | null
          aprobado_por: string | null
          asunto: string
          audiencia: Json | null
          categoria: string
          creado_por: string | null
          created_at: string
          cuerpo: string | null
          encabezado: NonNullable<Json>
          estado: string
          formato: string
          id: string
          nombre: string
          origen: string
          plantilla_id: string | null
          programado_para: string
          usa_molde: boolean
        }
        ComputedFields: never
        Insert: {
          aprobado_at?: string | null
          aprobado_por?: string | null
          asunto: string
          audiencia?: Json | null
          categoria: string
          creado_por?: string | null
          created_at?: string
          cuerpo?: string | null
          encabezado?: NonNullable<Json>
          estado?: string
          formato?: string
          id?: string
          nombre: string
          origen?: string
          plantilla_id?: string | null
          programado_para?: string
          usa_molde?: boolean
        }
        Update: {
          aprobado_at?: string | null
          aprobado_por?: string | null
          asunto?: string
          audiencia?: Json | null
          categoria?: string
          creado_por?: string | null
          created_at?: string
          cuerpo?: string | null
          encabezado?: NonNullable<Json>
          estado?: string
          formato?: string
          id?: string
          nombre?: string
          origen?: string
          plantilla_id?: string | null
          programado_para?: string
          usa_molde?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "envios_plantilla_id_fkey"
            columns: ["plantilla_id"]
            isOneToOne: false
            referencedRelation: "plantillas"
            referencedColumns: ["id"]
          },
        ]
      }
      ig_auto_corridas: {
        Row: {
          clave: string
          created_at: string
          cuenta_id: string
          error: string | null
          estado: string
          id: number
          intentos: number
          procesada_at: string | null
          publicacion_id: string | null
          ref_id: string
        }
        ComputedFields: never
        Insert: {
          clave: string
          created_at?: string
          cuenta_id: string
          error?: string | null
          estado?: string
          id?: never
          intentos?: number
          procesada_at?: string | null
          publicacion_id?: string | null
          ref_id: string
        }
        Update: {
          clave?: string
          created_at?: string
          cuenta_id?: string
          error?: string | null
          estado?: string
          id?: never
          intentos?: number
          procesada_at?: string | null
          publicacion_id?: string | null
          ref_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ig_auto_corridas_clave_fkey"
            columns: ["clave"]
            isOneToOne: false
            referencedRelation: "ig_automatizaciones"
            referencedColumns: ["clave"]
          },
          {
            foreignKeyName: "ig_auto_corridas_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "ig_cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ig_auto_corridas_publicacion_id_fkey"
            columns: ["publicacion_id"]
            isOneToOne: false
            referencedRelation: "ig_publicaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      ig_automatizaciones: {
        Row: {
          activa: boolean
          clave: string
          cuenta_id: string | null
          descripcion: string | null
          nombre: string
          parametros: NonNullable<Json>
          plantilla: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          clave: string
          cuenta_id?: string | null
          descripcion?: string | null
          nombre: string
          parametros?: NonNullable<Json>
          plantilla: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activa?: boolean
          clave?: string
          cuenta_id?: string | null
          descripcion?: string | null
          nombre?: string
          parametros?: NonNullable<Json>
          plantilla?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ig_automatizaciones_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "ig_cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      ig_credenciales: {
        Row: {
          access_token: string
          cuenta_id: string
          expira_at: string | null
          permisos: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          cuenta_id: string
          expira_at?: string | null
          permisos?: string[]
          updated_at?: string
        }
        Update: {
          access_token?: string
          cuenta_id?: string
          expira_at?: string | null
          permisos?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ig_credenciales_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: true
            referencedRelation: "ig_cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      ig_cuentas: {
        Row: {
          activa: boolean
          conectada_at: string
          conectada_por: string | null
          foto_url: string | null
          id: string
          ig_user_id: string
          nombre: string | null
          permisos: string[]
          ultimo_error: string | null
          ultimo_sync_at: string | null
          username: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          conectada_at?: string
          conectada_por?: string | null
          foto_url?: string | null
          id?: string
          ig_user_id: string
          nombre?: string | null
          permisos?: string[]
          ultimo_error?: string | null
          ultimo_sync_at?: string | null
          username: string
        }
        Update: {
          activa?: boolean
          conectada_at?: string
          conectada_por?: string | null
          foto_url?: string | null
          id?: string
          ig_user_id?: string
          nombre?: string | null
          permisos?: string[]
          ultimo_error?: string | null
          ultimo_sync_at?: string | null
          username?: string
        }
        Relationships: []
      }
      ig_media: {
        Row: {
          caption: string | null
          cuenta_id: string
          media_id: string
          media_product_type: string | null
          media_type: string | null
          media_url: string | null
          permalink: string | null
          publicacion_id: string | null
          publicado_at: string | null
          thumbnail_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          cuenta_id: string
          media_id: string
          media_product_type?: string | null
          media_type?: string | null
          media_url?: string | null
          permalink?: string | null
          publicacion_id?: string | null
          publicado_at?: string | null
          thumbnail_url?: string | null
          updated_at?: string
        }
        Update: {
          caption?: string | null
          cuenta_id?: string
          media_id?: string
          media_product_type?: string | null
          media_type?: string | null
          media_url?: string | null
          permalink?: string | null
          publicacion_id?: string | null
          publicado_at?: string | null
          thumbnail_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ig_media_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "ig_cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ig_media_publicacion_id_fkey"
            columns: ["publicacion_id"]
            isOneToOne: true
            referencedRelation: "ig_publicaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      ig_metricas_cuenta: {
        Row: {
          accounts_engaged: number | null
          comments: number | null
          cuenta_id: string
          extra: NonNullable<Json>
          fecha: string
          likes: number | null
          profile_links_taps: number | null
          reach: number | null
          saves: number | null
          seguidores: number | null
          shares: number | null
          total_interactions: number | null
          updated_at: string
          views: number | null
        }
        ComputedFields: never
        Insert: {
          accounts_engaged?: number | null
          comments?: number | null
          cuenta_id: string
          extra?: NonNullable<Json>
          fecha: string
          likes?: number | null
          profile_links_taps?: number | null
          reach?: number | null
          saves?: number | null
          seguidores?: number | null
          shares?: number | null
          total_interactions?: number | null
          updated_at?: string
          views?: number | null
        }
        Update: {
          accounts_engaged?: number | null
          comments?: number | null
          cuenta_id?: string
          extra?: NonNullable<Json>
          fecha?: string
          likes?: number | null
          profile_links_taps?: number | null
          reach?: number | null
          saves?: number | null
          seguidores?: number | null
          shares?: number | null
          total_interactions?: number | null
          updated_at?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ig_metricas_cuenta_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "ig_cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      ig_metricas_media: {
        Row: {
          comments: number | null
          extra: NonNullable<Json>
          fecha: string
          follows: number | null
          likes: number | null
          media_id: string
          profile_visits: number | null
          reach: number | null
          saves: number | null
          shares: number | null
          total_interactions: number | null
          updated_at: string
          views: number | null
        }
        ComputedFields: never
        Insert: {
          comments?: number | null
          extra?: NonNullable<Json>
          fecha: string
          follows?: number | null
          likes?: number | null
          media_id: string
          profile_visits?: number | null
          reach?: number | null
          saves?: number | null
          shares?: number | null
          total_interactions?: number | null
          updated_at?: string
          views?: number | null
        }
        Update: {
          comments?: number | null
          extra?: NonNullable<Json>
          fecha?: string
          follows?: number | null
          likes?: number | null
          media_id?: string
          profile_visits?: number | null
          reach?: number | null
          saves?: number | null
          shares?: number | null
          total_interactions?: number | null
          updated_at?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ig_metricas_media_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "ig_media"
            referencedColumns: ["media_id"]
          },
        ]
      }
      ig_publicaciones: {
        Row: {
          alt_text: string | null
          aprobado_at: string | null
          aprobado_por: string | null
          bloqueado_hasta: string | null
          caption: string
          container_ids: string[]
          creado_por: string | null
          created_at: string
          cuenta_id: string
          error: string | null
          estado: string
          id: string
          imagenes: string[]
          intentos: number
          media_id: string | null
          origen: string
          permalink: string | null
          plantilla: string | null
          programada_para: string | null
          proximo_intento: string
          publicada_at: string | null
          ref_id: string | null
          ref_tipo: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          aprobado_at?: string | null
          aprobado_por?: string | null
          bloqueado_hasta?: string | null
          caption?: string
          container_ids?: string[]
          creado_por?: string | null
          created_at?: string
          cuenta_id: string
          error?: string | null
          estado?: string
          id?: string
          imagenes: string[]
          intentos?: number
          media_id?: string | null
          origen?: string
          permalink?: string | null
          plantilla?: string | null
          programada_para?: string | null
          proximo_intento?: string
          publicada_at?: string | null
          ref_id?: string | null
          ref_tipo?: string | null
          tipo: string
        }
        Update: {
          alt_text?: string | null
          aprobado_at?: string | null
          aprobado_por?: string | null
          bloqueado_hasta?: string | null
          caption?: string
          container_ids?: string[]
          creado_por?: string | null
          created_at?: string
          cuenta_id?: string
          error?: string | null
          estado?: string
          id?: string
          imagenes?: string[]
          intentos?: number
          media_id?: string | null
          origen?: string
          permalink?: string | null
          plantilla?: string | null
          programada_para?: string | null
          proximo_intento?: string
          publicada_at?: string | null
          ref_id?: string | null
          ref_tipo?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "ig_publicaciones_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "ig_cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      mensajes: {
        Row: {
          bloqueado_hasta: string | null
          categoria: string
          created_at: string
          dedupe_key: string | null
          email: string
          enviado_at: string | null
          envio_id: string
          error: string | null
          estado: string
          html: string | null
          id: string
          intentos: number
          motivo_omision: string | null
          nombre: string | null
          perfil_id: string | null
          persona_id: number | null
          proximo_intento: string
          ref_id: string | null
          ref_tipo: string | null
          smtp_id: string | null
          variables: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          bloqueado_hasta?: string | null
          categoria: string
          created_at?: string
          dedupe_key?: string | null
          email: string
          enviado_at?: string | null
          envio_id: string
          error?: string | null
          estado?: string
          html?: string | null
          id?: string
          intentos?: number
          motivo_omision?: string | null
          nombre?: string | null
          perfil_id?: string | null
          persona_id?: number | null
          proximo_intento?: string
          ref_id?: string | null
          ref_tipo?: string | null
          smtp_id?: string | null
          variables?: NonNullable<Json>
        }
        Update: {
          bloqueado_hasta?: string | null
          categoria?: string
          created_at?: string
          dedupe_key?: string | null
          email?: string
          enviado_at?: string | null
          envio_id?: string
          error?: string | null
          estado?: string
          html?: string | null
          id?: string
          intentos?: number
          motivo_omision?: string | null
          nombre?: string | null
          perfil_id?: string | null
          persona_id?: number | null
          proximo_intento?: string
          ref_id?: string | null
          ref_tipo?: string | null
          smtp_id?: string | null
          variables?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "mensajes_envio_id_fkey"
            columns: ["envio_id"]
            isOneToOne: false
            referencedRelation: "envios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mensajes_envio_id_fkey"
            columns: ["envio_id"]
            isOneToOne: false
            referencedRelation: "envios_resumen"
            referencedColumns: ["id"]
          },
        ]
      }
      plantillas: {
        Row: {
          activa: boolean
          asunto: string
          asunto_original: string | null
          categoria: string
          clave: string
          created_at: string
          cuerpo: string
          cuerpo_original: string | null
          encabezado: NonNullable<Json>
          encabezado_original: Json | null
          formato: string
          id: string
          nombre: string
          sistema: boolean
          transaccional: boolean
          updated_at: string
          updated_by: string | null
          usa_molde: boolean
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          asunto: string
          asunto_original?: string | null
          categoria: string
          clave: string
          created_at?: string
          cuerpo: string
          cuerpo_original?: string | null
          encabezado?: NonNullable<Json>
          encabezado_original?: Json | null
          formato?: string
          id?: string
          nombre: string
          sistema?: boolean
          transaccional?: boolean
          updated_at?: string
          updated_by?: string | null
          usa_molde?: boolean
        }
        Update: {
          activa?: boolean
          asunto?: string
          asunto_original?: string | null
          categoria?: string
          clave?: string
          created_at?: string
          cuerpo?: string
          cuerpo_original?: string | null
          encabezado?: NonNullable<Json>
          encabezado_original?: Json | null
          formato?: string
          id?: string
          nombre?: string
          sistema?: boolean
          transaccional?: boolean
          updated_at?: string
          updated_by?: string | null
          usa_molde?: boolean
        }
        Relationships: []
      }
      supresiones: {
        Row: {
          alcance: string
          created_at: string
          email: string
          id: number
          mensaje_id: string | null
          motivo: string
          notas: string | null
          origen: string
          registrado_por: string | null
          revocada_at: string | null
          revocada_por: string | null
        }
        ComputedFields: never
        Insert: {
          alcance: string
          created_at?: string
          email: string
          id?: never
          mensaje_id?: string | null
          motivo: string
          notas?: string | null
          origen: string
          registrado_por?: string | null
          revocada_at?: string | null
          revocada_por?: string | null
        }
        Update: {
          alcance?: string
          created_at?: string
          email?: string
          id?: never
          mensaje_id?: string | null
          motivo?: string
          notas?: string | null
          origen?: string
          registrado_por?: string | null
          revocada_at?: string | null
          revocada_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supresiones_mensaje_id_fkey"
            columns: ["mensaje_id"]
            isOneToOne: false
            referencedRelation: "mensajes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      envios_resumen: {
        Row: {
          aprobado_at: string | null
          aprobado_por: string | null
          asunto: string | null
          audiencia: Json | null
          cancelados: number | null
          categoria: string | null
          creado_por: string | null
          created_at: string | null
          cuerpo: string | null
          encabezado: Json | null
          enviados: number | null
          enviando: number | null
          estado: string | null
          fallidos: number | null
          formato: string | null
          id: string | null
          nombre: string | null
          omitidos: number | null
          origen: string | null
          pendientes: number | null
          plantilla_id: string | null
          programado_para: string | null
          total: number | null
          usa_molde: boolean | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "envios_plantilla_id_fkey"
            columns: ["plantilla_id"]
            isOneToOne: false
            referencedRelation: "plantillas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _encolar: {
        Args: {
          p_aprobado: boolean
          p_asunto: string
          p_audiencia?: Json
          p_categoria: string
          p_cuerpo: string
          p_destinatarios: Json
          p_encabezado?: Json
          p_formato?: string
          p_nombre: string
          p_origen: string
          p_plantilla?: string
          p_programado_para?: string
          p_usa_molde?: boolean
        }
        Returns: string
      }
      _exigir_gestion: { Args: Record<PropertyKey, never>; Returns: undefined }
      _exigir_publicacion_ig: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      _exigir_servidor: { Args: Record<PropertyKey, never>; Returns: undefined }
      _hashtags: { Args: { p_texto: string }; Returns: number }
      _urls_publicas: { Args: { p_urls: string[] }; Returns: boolean }
      aprobar_envio: {
        Args: { p_envio: string; p_programado_para?: string }
        Returns: undefined
      }
      aprobar_ig_publicacion: {
        Args: { p_programada_para?: string; p_publicacion: string }
        Returns: undefined
      }
      audiencia_socios: {
        Args: { p_filtro?: Json }
        Returns: {
          email: string
          nombre: string
          perfil_id: string
          persona_id: number
          variables: Json
        }[]
      }
      cancelar_envio: { Args: { p_envio: string }; Returns: number }
      cancelar_ig_publicacion: {
        Args: { p_publicacion: string }
        Returns: undefined
      }
      completar_ig_auto_corrida: {
        Args: {
          p_alt_text?: string
          p_caption: string
          p_corrida: number
          p_imagenes: string[]
        }
        Returns: string
      }
      conectar_ig_cuenta: {
        Args: {
          p_access_token: string
          p_conectada_por: string
          p_expira_at?: string
          p_foto_url?: string
          p_ig_user_id: string
          p_nombre?: string
          p_permisos?: string[]
          p_username: string
        }
        Returns: string
      }
      correr_automatizacion: {
        Args: {
          p_clave: string
          p_dedupe_prefijo: string
          p_filtro: Json
          p_periodo: string
        }
        Returns: string
      }
      crear_envio: {
        Args: {
          p_asunto: string
          p_audiencia?: Json
          p_categoria: string
          p_cuerpo: string
          p_destinatarios: Json
          p_encabezado?: Json
          p_formato?: string
          p_nombre: string
          p_plantilla?: string
          p_usa_molde?: boolean
        }
        Returns: string
      }
      crear_ig_publicacion: {
        Args: {
          p_alt_text?: string
          p_caption: string
          p_cuenta: string
          p_imagenes: string[]
          p_origen?: string
          p_plantilla?: string
          p_ref_id?: string
          p_ref_tipo?: string
          p_tipo: string
        }
        Returns: string
      }
      desconectar_ig_cuenta: { Args: { p_cuenta: string }; Returns: undefined }
      editar_ig_publicacion: {
        Args: {
          p_alt_text?: string
          p_caption: string
          p_imagenes: string[]
          p_publicacion: string
          p_tipo: string
        }
        Returns: undefined
      }
      encolar_transaccional: {
        Args: {
          p_asunto: string
          p_dedupe_key: string
          p_email: string
          p_html: string
          p_nombre: string
          p_perfil?: string
          p_ref_id?: string
          p_ref_tipo?: string
          p_variables?: Json
        }
        Returns: string
      }
      fallar_ig_auto_corrida: {
        Args: { p_corrida: number; p_error: string }
        Returns: undefined
      }
      omitir_mensaje: {
        Args: { p_mensaje: string; p_motivo: string }
        Returns: undefined
      }
      puede_gestionar: { Args: Record<PropertyKey, never>; Returns: boolean }
      puede_publicar_ig: { Args: Record<PropertyKey, never>; Returns: boolean }
      puede_ver: { Args: Record<PropertyKey, never>; Returns: boolean }
      puede_whatsapp: { Args: Record<PropertyKey, never>; Returns: boolean }
      registrar_baja: {
        Args: { p_mensaje: string; p_origen?: string }
        Returns: string
      }
      reintentar_fallidos: { Args: { p_envio: string }; Returns: number }
      reintentar_ig_publicacion: {
        Args: { p_publicacion: string }
        Returns: undefined
      }
      resultado_ig_publicacion: {
        Args: {
          p_container_ids?: string[]
          p_error?: string
          p_media_id?: string
          p_ok: boolean
          p_permalink?: string
          p_permanente?: boolean
          p_publicacion: string
        }
        Returns: undefined
      }
      resultado_mensaje: {
        Args: {
          p_error?: string
          p_mensaje: string
          p_ok: boolean
          p_permanente?: boolean
          p_smtp_id?: string
        }
        Returns: undefined
      }
      revocar_supresion: { Args: { p_supresion: number }; Returns: undefined }
      suprimido: {
        Args: { p_categoria: string; p_email: string }
        Returns: boolean
      }
      suprimir: {
        Args: {
          p_alcance: string
          p_email: string
          p_motivo: string
          p_notas?: string
        }
        Returns: undefined
      }
      tomar_ig_publicaciones: {
        Args: { p_limite?: number }
        Returns: {
          alt_text: string | null
          aprobado_at: string | null
          aprobado_por: string | null
          bloqueado_hasta: string | null
          caption: string
          container_ids: string[]
          creado_por: string | null
          created_at: string
          cuenta_id: string
          error: string | null
          estado: string
          id: string
          imagenes: string[]
          intentos: number
          media_id: string | null
          origen: string
          permalink: string | null
          plantilla: string | null
          programada_para: string | null
          proximo_intento: string
          publicada_at: string | null
          ref_id: string | null
          ref_tipo: string | null
          tipo: string
        }[]
        SetofOptions: {
          from: "*"
          to: "ig_publicaciones"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      tomar_mensajes: {
        Args: Record<PropertyKey, never>
        Returns: {
          bloqueado_hasta: string | null
          categoria: string
          created_at: string
          dedupe_key: string | null
          email: string
          enviado_at: string | null
          envio_id: string
          error: string | null
          estado: string
          html: string | null
          id: string
          intentos: number
          motivo_omision: string | null
          nombre: string | null
          perfil_id: string | null
          persona_id: number | null
          proximo_intento: string
          ref_id: string | null
          ref_tipo: string | null
          smtp_id: string | null
          variables: NonNullable<Json>
        }[]
        SetofOptions: {
          from: "*"
          to: "mensajes"
          isOneToOne: false
          isSetofReturn: true
        }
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
  comunicaciones: {
    Enums: {},
  },
} as const
