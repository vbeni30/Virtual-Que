export type SmsProvider = {
  send(to: string, text: string): Promise<void>;
};