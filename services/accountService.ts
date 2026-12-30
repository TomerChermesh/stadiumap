import { VisitedStadium } from "../shared/visitedStadiums";

export interface Account {
  name: string;
  email: string | null;
  picture: string | null;
}

interface AccountState {
  user: Account | null;
  visited?: VisitedStadium[];
}

const request = async <T>(method: string, path: string, body?: object): Promise<T> => {
  const response = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error ?? `http_${response.status}`);
  }
  return data as T;
};

export interface ServerConfig {
  /** null when accounts aren't configured on the server */
  googleClientId: string | null;
  /** Signed-in users' photos are stored in the cloud too */
  cloudPhotos: boolean;
}

export const fetchServerConfig = async (): Promise<ServerConfig> => {
  try {
    const data = await request<Partial<ServerConfig>>("GET", "/api/config");
    return { googleClientId: data.googleClientId ?? null, cloudPhotos: data.cloudPhotos === true };
  } catch {
    return { googleClientId: null, cloudPhotos: false };
  }
};

export const fetchCurrentAccount = (): Promise<AccountState> => request("GET", "/api/me");

export const signInWithGoogle = (
  credential: string,
  localVisited: VisitedStadium[]
): Promise<AccountState> => request("POST", "/api/auth/google", { credential, localVisited });

export const signOutOfAccount = (): Promise<unknown> => request("POST", "/api/auth/logout", {});

export const saveAccountVisits = (visited: VisitedStadium[]): Promise<{ visited: VisitedStadium[] }> =>
  request("PUT", "/api/visits", { visited });

/** Deletes the signed-in account and its stadiums from the server. */
export const deleteAccount = (): Promise<unknown> => request("DELETE", "/api/account", {});
