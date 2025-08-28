import { writable } from "svelte/store";
import { browser } from "$app/environment";

export type Environment = "local" | "dev" | "prod";

export interface EnvironmentConfig {
  name: string;
  postgresApi: string;
  atlantisApi?: string;
  hyperApi?: string;
  bobApi?: string;
  description: string;
  available: boolean;
}
export const environmentConfigs: Record<Environment, EnvironmentConfig> = {
  local: {
    name: "Local Development",
    //Note need to set these correctly for local development
    postgresApi: "http://localhost:5600",
    atlantisApi: "http://localhost:5601",
    hyperApi: "http://localhost:5602",
    bobApi: "http://localhost:21520",
    description: "Local development servers",
    available: false, // Will be checked dynamically
  },
  dev: {
    name: "Development",
    postgresApi: "https://api.buildcover.io",
    atlantisApi: "https://atlantis-dev.cover-api.com",
    hyperApi: "https://coveros.buildcover.dev",
    bobApi: "https://api.buildcover.dev",
    description: "Development environment",
    available: true,
  },
  prod: {
    name: "Production",
    postgresApi: "https://api.buildcover.com",
    atlantisApi: "https://atlantis-prod.cover-api.com",
    hyperApi: "https://coveros.buildcover.com",
    bobApi: "https://api.buildcover.com",
    description: "Production environment",
    available: true,
  },
};

// Get initial environment from localStorage or default to prod
function getInitialEnvironment(): Environment {
  if (browser) {
    const saved = localStorage.getItem("selected-environment") as Environment;
    if (saved && saved in environmentConfigs) {
      return saved;
    }
  }
  return "prod";
}

export const selectedEnvironment = writable<Environment>(
  getInitialEnvironment()
);

// Save to localStorage when environment changes
selectedEnvironment.subscribe((env) => {
  if (browser) {
    localStorage.setItem("selected-environment", env);
  }
});

// Get current environment config
export const currentEnvironmentConfig = writable<EnvironmentConfig>(
  environmentConfigs[getInitialEnvironment()]
);

// Update config when environment changes
selectedEnvironment.subscribe((env) => {
  currentEnvironmentConfig.set(environmentConfigs[env]);
});

// === PER-SERVICE ENVIRONMENT OVERRIDES ===

export type ServiceName =
  | "atlantis"
  | "bob"
  | "hyper"
  | "postgres"
  | "poseidon";

interface ServiceEnvironmentOverrides {
  [key in ServiceName]?: Environment;
}

function getInitialServiceOverrides(): ServiceEnvironmentOverrides {
  if (browser) {
    const stored = localStorage.getItem("service-env-overrides");
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        /* ignore parsing errors */
      }
    }
  }
  return {};
}

// Map of service -> environment override (optional). If undefined, fall back to global selectedEnvironment.
export const serviceEnvironmentOverrides =
  writable<ServiceEnvironmentOverrides>(getInitialServiceOverrides());

// Persist overrides to localStorage for browser sessions
serviceEnvironmentOverrides.subscribe((value) => {
  if (browser) {
    localStorage.setItem("service-env-overrides", JSON.stringify(value));
  }
});

// Function to check if an environment is available
export async function checkEnvironmentAvailability(
  env: Environment
): Promise<boolean> {
  const config = environmentConfigs[env];

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout

    const response = await fetch(`${config.postgresApi}/health`, {
      method: "GET",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    return response.ok;
  } catch (error) {
    return false;
  }
}

// Update availability for all environments
export async function updateEnvironmentAvailability() {
  for (const [envKey, config] of Object.entries(environmentConfigs)) {
    const available = await checkEnvironmentAvailability(envKey as Environment);
    environmentConfigs[envKey as Environment].available = available;
  }

  // Trigger reactivity
  const current = getInitialEnvironment();
  currentEnvironmentConfig.set(environmentConfigs[current]);
}
