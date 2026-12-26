export type TicketStatus =
  | "waiting"
  | "notified"
  | "seated"
  | "no_show"
  | "left";

export type Database = {
  public: {
    Tables: {
      businesses: {
        Row: {
          id: string;
          name: string;
          slug: string;
          type: string;
          language: string;
          avg_service_minutes: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          type?: string;
          language?: string;
          avg_service_minutes?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          type?: string;
          language?: string;
          avg_service_minutes?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      invites: {
        Row: {
          id: string;
          business_id: string;
          email: string;
          role: "owner" | "host";
          token: string;
          expires_at: string;
          accepted_at: string | null;
        };
        Insert: {
          id?: string;
          business_id: string;
          email: string;
          role?: "owner" | "host";
          token: string;
          expires_at?: string;
          accepted_at?: string | null;
        };
        Update: {
          id?: string;
          business_id?: string;
          email?: string;
          role?: "owner" | "host";
          token?: string;
          expires_at?: string;
          accepted_at?: string | null;
        };
        Relationships: [];
      };
      members: {
        Row: {
          business_id: string;
          user_id: string;
          role: "owner" | "host";
          created_at: string;
        };
        Insert: {
          business_id: string;
          user_id: string;
          role: "owner" | "host";
          created_at?: string;
        };
        Update: {
          business_id?: string;
          user_id?: string;
          role?: "owner" | "host";
          created_at?: string;
        };
        Relationships: [];
      };
      queues: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          is_open: boolean;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          is_open?: boolean;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          is_open?: boolean;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      tickets: {
        Row: {
          id: string;
          queue_id: string;
          guest_user_id: string;
          guest_name: string;
          party_size: number;
          phone: string | null;
          status: TicketStatus;
          secret_token: string;
          created_at: string;
          notified_at: string | null;
          done_at: string | null;
        };
        Insert: {
          id?: string;
          queue_id: string;
          guest_user_id: string;
          guest_name: string;
          party_size?: number;
          phone?: string | null;
          status?: TicketStatus;
          secret_token?: string;
          created_at?: string;
          notified_at?: string | null;
          done_at?: string | null;
        };
        Update: {
          id?: string;
          queue_id?: string;
          guest_user_id?: string;
          guest_name?: string;
          party_size?: number;
          phone?: string | null;
          status?: TicketStatus;
          secret_token?: string;
          created_at?: string;
          notified_at?: string | null;
          done_at?: string | null;
        };
        Relationships: [];
      };
      notify_channels: {
        Row: {
          id: string;
          ticket_id: string;
          kind: "push" | "telegram" | "sms";
          endpoint: unknown;
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          kind: "push" | "telegram" | "sms";
          endpoint: unknown;
          created_at?: string;
        };
        Update: {
          id?: string;
          ticket_id?: string;
          kind?: "push" | "telegram" | "sms";
          endpoint?: unknown;
          created_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          id: number;
          ticket_id: string;
          type: string;
          at: string;
        };
        Insert: {
          id?: number;
          ticket_id: string;
          type: string;
          at?: string;
        };
        Update: {
          id?: number;
          ticket_id?: string;
          type?: string;
          at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_my_position: {
        Args: {
          ticket_id: string;
        };
        Returns: number;
      };
      is_business_staff: {
        Args: {
          p_business_id: string;
        };
        Returns: boolean;
      };
      is_business_owner: {
        Args: {
          p_business_id: string;
        };
        Returns: boolean;
      };
      create_owned_business: {
        Args: {
          p_name: string;
          p_slug: string;
          p_type: string;
          p_language: string;
        };
        Returns: string;
      };
      queue_has_waiting: {
        Args: {
          p_queue_id: string;
        };
        Returns: boolean;
      };
      lookup_invite: {
        Args: {
          p_token: string;
        };
        Returns: {
          email: string;
          role: string;
          business_name: string;
          expires_at: string;
          accepted_at: string | null;
        }[];
      };
      accept_invite: {
        Args: {
          p_token: string;
        };
        Returns: string;
      };
      list_business_staff: {
        Args: {
          p_business_id: string;
        };
        Returns: {
          user_id: string;
          email: string | null;
          role: string;
        }[];
      };
      business_owner_count: {
        Args: {
          p_business_id: string;
        };
        Returns: number;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
