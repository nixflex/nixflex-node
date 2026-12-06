/** API wire contract. Server defaults apply only when a field is omitted. */
export type ContactPreviewParams = { "agent_id": string; "recipients": ({ "phone": string; "country"?: string; "timezone"?: string; })[]; "campaign"?: { "allow_wider_hours"?: boolean; "start"?: string; "end"?: string; "days"?: ("sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat")[]; "scheduled_date"?: string; [key: string]: unknown; }; [key: string]: unknown; };
export type ContactPreviewResponse = { "preview_only": true; "mode": "global" | "legacy_recipient_estimate"; "policy_version": string; "runtime_timezone_version": string; "as_of": string; "expires_at": string; "agent_timezone": string; "rows": ({ "index": number; "country": string | null; "possible_zones": (string)[]; "display_reason": string | null; "message": string; "next_allowed": { "at_utc": string; "local": ({ "zone": string; "date": string; "time": string; })[]; } | null; "next_unavailable": string | null; "advisory_only": true; "local_now": ({ "zone": string; "date": string; "time": string; })[]; "hold_reason": string | null; "allowed_now": boolean; "windows": ({ "start_utc": string; "end_utc": string; "recipient": ({ "zone": string; "start": { "date": string; "time": string; }; "end": { "date": string; "time": string; }; })[]; "agent": { "zone": string; "start": { "date": string; "time": string; }; "end": { "date": string; "time": string; }; }; })[]; })[]; };
export type ContactChannel = 'all' | 'voice' | 'sms';
/** All business numbers, or one owned E.164 sender. */
export type ContactBusinessNumber = 'all' | `+${string}`;
export type ContactSource = 'owner' | 'registry' | 'support' | 'sms_optout' | 'ai_optout';
export interface ContactListQuery {
  channel?: ContactChannel;
  /** Pass next_cursor back unchanged, including any + signs. Legacy phone cursors also work. */
  after?: string;
  business_number?: ContactBusinessNumber;
  /** With an owned sender, include its blocks and all-number blocks. Without this, a sender alone filters keyword evidence. */
  scope?: 'effective';
  source?: ContactSource | 'attributed';
}
export interface ContactEntry {
  phone_number: string;
  business_number: ContactBusinessNumber;
  channel: ContactChannel;
  source: ContactSource;
  created_at: string | null;
  removal_locked: boolean;
  opted_out_message?: string | null;
  opted_out_at?: string | null;
  /** Inbound destination recorded as evidence. It can differ from business_number. */
  opted_out_business_number?: string | null;
  detection?: 'ai_detected';
  medium?: 'sms';
  direction?: 'inbound';
  review_version?: string | null;
  can_correct?: boolean;
}
export type ContactListResponse = { entries: ContactEntry[]; next_cursor: string | null };
interface ContactSelection {
  channel?: ContactChannel;
  /** Omission means all business numbers, even after a filtered list. */
  business_number?: ContactBusinessNumber;
}
export interface ContactAddParams extends ContactSelection { phone_numbers: string[] }
export interface ContactRemoveParams extends ContactSelection { phone_number: string }
export type ContactAddResponse = { added: number; submitted: number; channel: ContactChannel; business_number: ContactBusinessNumber };
export type ContactRemoveResponse = { removed: true; phone_number: string; channel: ContactChannel; business_number: ContactBusinessNumber };
