import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  clearStoredToken,
  extractApiErrorMessage,
  getStoredToken,
  setStoredToken,
  UNAUTHORIZED_EVENT,
} from '../services/apiClient';
import { authService } from '../services/authService';
import type { AuthUser } from '../types';

interface AuthResult {
  ok: boolean;
  error?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (name: string, email: string, password: string) => Promise<AuthResult>;
  signOut: () => void;
}

function enrichUserDefaults(user: AuthUser): AuthUser {
  const handleBase = user.email.split('@')[0]?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14).toLowerCase() || 'fan';
  return {
    ...user,
    handle: user.handle ?? `@${handleBase}`,
    favoriteTeam: user.favoriteTeam ?? 'IND',
  };
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(getStoredToken);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  const signOut = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    const existingToken = getStoredToken();
    if (!existingToken) {
      setIsLoading(false);
      return;
    }

    authService
      .getCurrentUser()
      .then((currentUser) => {
        if (!active) return;
        setUser(enrichUserDefaults(currentUser));
      })
      .catch(() => {
        if (!active) return;
        clearStoredToken();
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const response = await authService.login({
        email: email.trim(),
        password,
      });
      setStoredToken(response.token);
      setToken(response.token);
      setUser(enrichUserDefaults(response.user));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: extractApiErrorMessage(error, 'Invalid email or password.'),
      };
    }
  }, []);

  const signUp = useCallback(
    async (name: string, email: string, password: string): Promise<AuthResult> => {
      try {
        const response = await authService.signup({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        setStoredToken(response.token);
        setToken(response.token);
        setUser(enrichUserDefaults(response.user));
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: extractApiErrorMessage(error, 'Unable to create account. Please try again.'),
        };
      }
    },
    [],
  );

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isLoading,
      signIn,
      signUp,
      signOut,
    }),
    [user, token, isLoading, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
