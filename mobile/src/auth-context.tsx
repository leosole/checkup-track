import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import { api, getToken, setToken } from "./api-client";
import type { AuthState } from "./types/auth";
import type { User } from "./types";

const AuthContext = createContext<AuthState | null>(null);

// Native Google Sign-In needs the *web* (server) client ID: the ID token it
// returns has `aud` set to that client, which is what the backend verifies.
// It can be supplied at build time or read from /api/auth/config.
const env_web_client_id = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined;
const ios_client_id = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined;

type GoogleSigninModule = typeof import("@react-native-google-signin/google-signin");

// The package resolves its native module at import time, so it is loaded
// lazily and never on web, where the module does not exist.
async function load_google_signin(): Promise<GoogleSigninModule | null> {
  if (Platform.OS === "web") return null;
  return import("@react-native-google-signin/google-signin");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, set_user] = useState<User | null>(null);
  const [loading, set_loading] = useState(true);
  const [test_user_enabled, set_test_user_enabled] = useState(false);
  const [auth_error, set_auth_error] = useState<string | null>(null);
  const [google_busy, set_google_busy] = useState(false);
  const [web_client_id, set_web_client_id] = useState<string | undefined>(env_web_client_id);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const config = await api.authConfig();
        if (!cancelled) {
          set_test_user_enabled(config.test_user_enabled);
          if (config.google_client_id) {
            set_web_client_id((current) => current ?? config.google_client_id ?? undefined);
          }
        }
      } catch {
        // Offline or unconfigured backend: sign-in options still render.
      }
      const token = await getToken();
      if (token) {
        try {
          const profile = await api.me();
          if (!cancelled) set_user(profile);
        } catch {
          await setToken(null);
          if (!cancelled) set_user(null);
        }
      }
      if (!cancelled) set_loading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sign_in_with_google = useCallback(() => {
    set_auth_error(null);

    if (!web_client_id) {
      set_auth_error("Google sign-in is not configured.");
      return;
    }

    void (async () => {
      set_google_busy(true);
      const google = await load_google_signin();
      if (!google) {
        set_auth_error("Google sign-in is only available in the mobile app.");
        set_google_busy(false);
        return;
      }
      const { GoogleSignin, isErrorWithCode, statusCodes } = google;
      try {
        GoogleSignin.configure({
          webClientId: web_client_id,
          iosClientId: ios_client_id,
          offlineAccess: false,
        });

        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        const response = await GoogleSignin.signIn();
        if (response.type !== "success") return;

        const id_token = response.data.idToken;
        if (!id_token) {
          set_auth_error("Google did not return an ID token. Try again.");
          return;
        }

        const res = await api.googleSignIn(id_token);
        await setToken(res.access_token);
        set_user(res.user);
      } catch (err) {
        if (isErrorWithCode(err)) {
          if (err.code === statusCodes.SIGN_IN_CANCELLED || err.code === statusCodes.IN_PROGRESS) {
            return;
          }
          if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
            set_auth_error("Google Play Services is unavailable or outdated.");
            return;
          }
        }
        set_auth_error(
          err instanceof Error ? err.message : "Google sign-in failed.",
        );
      } finally {
        set_google_busy(false);
      }
    })();
  }, [web_client_id]);

  const sign_in_as_test_user = useCallback(async () => {
    set_auth_error(null);
    const res = await api.testSignIn();
    await setToken(res.access_token);
    set_user(res.user);
  }, []);

  const sign_out = useCallback(async () => {
    await setToken(null);
    set_user(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      google_configured: Boolean(web_client_id) && Platform.OS !== "web",
      google_busy,
      test_user_enabled,
      auth_error,
      sign_in_with_google,
      sign_in_as_test_user,
      sign_out,
    }),
    [
      user,
      loading,
      web_client_id,
      google_busy,
      test_user_enabled,
      auth_error,
      sign_in_with_google,
      sign_in_as_test_user,
      sign_out,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
