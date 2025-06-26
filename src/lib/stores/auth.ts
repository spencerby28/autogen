import { writable, derived, get } from "svelte/store";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  OAuthProvider,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import { auth } from "../firebase.js";

// Role definitions based on your existing system
const SOFTWARE_ENG_USERS = ["stanley", "connor", "bill.wu", "sbyrne", "hamahito", "anthony", "jake", "greg", "ryu"];
const TECHNICIAN_USERS = [
  "leor",
  "oscar",
  "adriana",
  "edgar",
  "marilu",
  "erik",
  "moises",
  "mario",
  "adrian",
  "ojovel",
  "landon",
  "alfonso",
  "william",
  "antonio",
  "deigo",
  "mmacias",
  "gus",
  "arcadio",
];
const ALLOWED_DOMAINS = ["cover.build", "buildcover.com"];

interface AuthState {
  user: User | null;
  loading: boolean;
  error: string | null;
  initialized: boolean;
  customClaims: Record<string, any> | null;
  authToken: string | null;
  authorizing: boolean; // For OAuth popup state
}

interface UserInfo {
  email: string;
  username: string;
  domain: string;
  isSoftwareEng: boolean;
  isTechnician: boolean;
  isAllowedDomain: boolean;
  displayName?: string;
  photoURL?: string;
}

// Create the auth store
function createAuthStore() {
  const { subscribe, set, update } = writable<AuthState>({
    user: null,
    loading: true,
    error: null,
    initialized: false,
    customClaims: null,
    authToken: null,
    authorizing: false,
  });

  // Initialize auth state listener
  let unsubscribe: (() => void) | null = null;

  const init = () => {
    if (unsubscribe) return; // Already initialized

    unsubscribe = onAuthStateChanged(auth, async (user) => {
      try {
        if (user) {
          // Get fresh token with custom claims
          const tokenResult = await user.getIdTokenResult(true);

          update((state) => ({
            ...state,
            user,
            customClaims: tokenResult.claims,
            authToken: tokenResult.token,
            loading: false,
            initialized: true,
            error: null,
            authorizing: false,
          }));
        } else {
          update((state) => ({
            ...state,
            user: null,
            customClaims: null,
            authToken: null,
            loading: false,
            initialized: true,
            error: null,
            authorizing: false,
          }));
        }
      } catch (error) {
        console.error("Auth state change error:", error);
        update((state) => ({
          ...state,
          loading: false,
          initialized: true,
          error:
            error instanceof Error ? error.message : "Authentication error",
          authorizing: false,
        }));
      }
    });
  };

  const signInWithEmail = async (email: string, password: string) => {
    update((state) => ({ ...state, loading: true, error: null }));

    try {
      // Validate email domain before attempting sign in
      const domain = email.split("@")[1];
      if (!ALLOWED_DOMAINS.includes(domain)) {
        throw new Error(
          "Invalid email domain. Must be @cover.build or @buildcover.com"
        );
      }

      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
      const user = userCredential.user;

      // Get token with claims
      const tokenResult = await user.getIdTokenResult(true);

      update((state) => ({
        ...state,
        user,
        customClaims: tokenResult.claims,
        authToken: tokenResult.token,
        loading: false,
        error: null,
      }));

      return user;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Sign in failed";
      update((state) => ({
        ...state,
        loading: false,
        error: errorMessage,
      }));
      throw error;
    }
  };

  const signInWithMicrosoft = async () => {
    update((state) => ({ ...state, authorizing: true, error: null }));

    try {
      const provider = new OAuthProvider("microsoft.com");
      provider.setCustomParameters({
        prompt: "consent",
        tenant: "buildcover.com", // Microsoft tenant
      });

      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Validate email domain
      if (user.email) {
        const domain = user.email.split("@")[1];
        if (!ALLOWED_DOMAINS.includes(domain)) {
          // Sign out the user if domain is not allowed
          await firebaseSignOut(auth);
          throw new Error(
            "Invalid email domain. Must be @cover.build or @buildcover.com"
          );
        }
      } else {
        throw new Error("No email address found in Microsoft account");
      }

      // Get token with claims
      const tokenResult = await user.getIdTokenResult(true);

      update((state) => ({
        ...state,
        user,
        customClaims: tokenResult.claims,
        authToken: tokenResult.token,
        loading: false,
        authorizing: false,
        error: null,
      }));

      return user;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Microsoft sign in failed";
      update((state) => ({
        ...state,
        loading: false,
        authorizing: false,
        error: errorMessage,
      }));
      throw error;
    }
  };

  const signOut = async () => {
    update((state) => ({ ...state, loading: true, error: null }));

    try {
      await firebaseSignOut(auth);
      update((state) => ({
        ...state,
        user: null,
        customClaims: null,
        authToken: null,
        loading: false,
        error: null,
        authorizing: false,
      }));
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Sign out failed";
      update((state) => ({
        ...state,
        loading: false,
        error: errorMessage,
      }));
      throw error;
    }
  };

  const refreshToken = async () => {
    const state = get({ subscribe });
    if (!state.user) return;

    try {
      const tokenResult = await state.user.getIdTokenResult(true);
      update((currentState) => ({
        ...currentState,
        customClaims: tokenResult.claims,
        authToken: tokenResult.token,
      }));
      return tokenResult.token;
    } catch (error) {
      console.error("Token refresh failed:", error);
      throw error;
    }
  };

  const clearError = () => {
    update((state) => ({ ...state, error: null }));
  };

  const destroy = () => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };

  return {
    subscribe,
    init,
    signInWithEmail,
    signInWithMicrosoft,
    signOut,
    refreshToken,
    clearError,
    destroy,
  };
}

export const authStore = createAuthStore();

// Derived stores for user information and permissions
export const userInfo = derived(authStore, ($auth): UserInfo | null => {
  if (!$auth.user?.email) return null;

  const email = $auth.user.email;
  const username = email.split("@")[0];
  const domain = email.split("@")[1];

  return {
    email,
    username,
    domain,
    isSoftwareEng: SOFTWARE_ENG_USERS.includes(username),
    isTechnician: TECHNICIAN_USERS.includes(username),
    isAllowedDomain: ALLOWED_DOMAINS.includes(domain),
    displayName: $auth.user.displayName || undefined,
    photoURL: $auth.user.photoURL || undefined,
  };
});

export const isAuthenticated = derived(
  authStore,
  ($auth) => $auth.initialized && !!$auth.user
);

export const isSoftwareEng = derived(
  userInfo,
  ($userInfo) => $userInfo?.isSoftwareEng || false
);

export const isTechnician = derived(
  userInfo,
  ($userInfo) => $userInfo?.isTechnician || false
);

export const hasProductGroupAccess = derived(
  userInfo,
  ($userInfo) =>
    $userInfo?.isAllowedDomain &&
    ($userInfo?.isSoftwareEng || $userInfo?.isTechnician)
);

export const authToken = derived(authStore, ($auth) => $auth.authToken);

// Helper function to check changespace permissions
export function canAccessChangespace(
  changespaceid: string,
  userInfo: UserInfo | null
): boolean {
  if (!userInfo?.isAllowedDomain) return false;

  // Software engineers can access any changespace
  if (userInfo.isSoftwareEng) return true;

  // Technicians can access changespaces they own or are editors of
  // This would need to be checked against Firestore document
  return userInfo.isTechnician;
}

// Helper function to check if user can edit a changespace
export function canEditChangespace(
  changespaceid: string,
  userInfo: UserInfo | null
): boolean {
  if (!userInfo?.isAllowedDomain) return false;

  // Software engineers can edit any changespace
  if (userInfo.isSoftwareEng) return true;

  // Technicians can edit changespaces they own or are editors of
  // This would need to be checked against Firestore document
  return userInfo.isTechnician;
}
