import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const sessionRevision = useRef(0);
  const currentSession = useRef<Session | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function syncSession(nextSession: Session | null, revision: number) {
      if (!isMounted || revision !== sessionRevision.current) return;

      if (!nextSession) {
        currentSession.current = null;
        setSession(null);
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase.auth.getUser();
        if (!isMounted || revision !== sessionRevision.current) return;

        if (error || !data.user || data.user.id !== nextSession.user.id) {
          const { data: current, error: currentError } = await supabase.auth.getSession();
          if (!isMounted || revision !== sessionRevision.current) return;
          if (currentError) throw currentError;

          if (!current.session) {
            currentSession.current = null;
            setSession(null);
            setUser(null);
            return;
          }

          if (current.session.access_token !== nextSession.access_token) {
            const currentRevision = ++sessionRevision.current;
            if (current.session.user.id !== nextSession.user.id) {
              currentSession.current = null;
              setSession(null);
              setUser(null);
            }
            void syncSession(current.session, currentRevision);
            return;
          }

          let signOutFailed = false;
          let signOutError: unknown;
          try {
            const { error } = await supabase.auth.signOut();
            if (error) {
              signOutFailed = true;
              signOutError = error;
            }
          } catch (error) {
            signOutFailed = true;
            signOutError = error;
          }
          if (!isMounted || revision !== sessionRevision.current) return;
          if (signOutFailed) {
            const { data: recovered, error: recoveryError } = await supabase.auth.getSession();
            if (!isMounted || revision !== sessionRevision.current) return;
            if (recoveryError) throw recoveryError;

            currentSession.current = recovered.session;
            setSession(null);
            setUser(null);
            console.error(signOutError);
            return;
          }

          currentSession.current = null;
          setSession(null);
          setUser(null);
        } else {
          currentSession.current = nextSession;
          setSession(nextSession);
          setUser(data.user);
        }
      } catch (error) {
        if (!isMounted || revision !== sessionRevision.current) return;
        console.error(error);
      } finally {
        if (isMounted && revision === sessionRevision.current) {
          setLoading(false);
        }
      }
    }

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const revision = ++sessionRevision.current;
      if (
        nextSession &&
        currentSession.current &&
        nextSession.user.id !== currentSession.current.user.id
      ) {
        currentSession.current = null;
        setSession(null);
        setUser(null);
        setLoading(true);
      }
      void syncSession(nextSession, revision);
    });

    const requestRevision = sessionRevision.current;
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted || requestRevision !== sessionRevision.current) return;
        if (error) throw error;
        const revision = ++sessionRevision.current;
        void syncSession(data.session, revision);
      })
      .catch((error: unknown) => {
        if (!isMounted || requestRevision !== sessionRevision.current) return;
        console.error(error);
        setLoading(false);
      });

    return () => {
      isMounted = false;
      sessionRevision.current += 1;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      loading,
      signOut: async () => {
        const revision = ++sessionRevision.current;
        setLoading(true);

        try {
          const { error } = await supabase.auth.signOut();
          if (error) throw error;
        } catch (signOutError) {
          if (revision === sessionRevision.current) {
            try {
              const { data, error } = await supabase.auth.getSession();
              if (error) throw error;
              if (revision === sessionRevision.current) {
                currentSession.current = data.session;
                setSession(data.session);
                setUser(data.session?.user ?? null);
                setLoading(false);
              }
            } catch (recoveryError) {
              if (revision === sessionRevision.current) setLoading(false);
              console.error(recoveryError);
            }
          }
          throw signOutError;
        }

        if (revision === sessionRevision.current) {
          currentSession.current = null;
          setSession(null);
          setUser(null);
          setLoading(false);
        }
      },
    }),
    [session, user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
