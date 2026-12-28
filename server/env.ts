export interface Env {
  API_KEY?: string;
  DATABASE_URL?: string;
  SESSION_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  /** Email for each feedback note (all four needed): a token that can send email, its account and the two addresses */
  EMAIL_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  FEEDBACK_TO?: string;
  FEEDBACK_FROM?: string;
}
