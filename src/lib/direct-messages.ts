/** Private messages between one member and the staff team. Mirrors send_direct_message(): members can never message each other. */
export const DIRECT_MESSAGE_MAX = 2000;

export type DirectMessage = { id: string; sender_name: string; from_staff: boolean; kind: "message" | "warning"; body: string; created_at: string; read_at: string | null; report_code: string | null };
export type DirectThread = { member: { user_id: string; name: string; email: string | null; role: "client" | "worker" | null }; messages: DirectMessage[] };
export type DirectThreadSummary = { member_id: string; name: string; email: string; role: "client" | "worker" | null; last_body: string; last_kind: "message" | "warning"; last_from_staff: boolean; last_at: string; unread: number };

/** Only the team sees the control that starts a chat with a member; clients and workers never get one for each other. */
export const canStartMemberChat = (teamRole: string | null | undefined): boolean => Boolean(teamRole);

export const directMessageError = (body: string): string | null => {
  const text = body.trim();
  if (!text) return "Write a message first.";
  if (text.length > DIRECT_MESSAGE_MAX) return `Keep the message under ${DIRECT_MESSAGE_MAX} characters.`;
  return null;
};

/** Messages the viewer has not read yet: the team's messages for a member, the member's messages for the team. */
export const unreadForViewer = (messages: DirectMessage[], viewerIsStaff: boolean): number =>
  messages.filter(m => !m.read_at && m.from_staff !== viewerIsStaff).length;
