import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { PROD_API_KEY, DEV_API_KEY } from "$env/static/private";

// Determine if we're in local development
function isLocalDevelopment(): boolean {
  return process.env.NODE_ENV === "development" && !process.env.VERCEL_ENV;
}

// Determine which API key to use based on target environment
function getApiKey(targetEnv?: string): string | null {
  // If in local development, use the client's environment choice
  if (isLocalDevelopment() && targetEnv) {
    return targetEnv === "production" ? PROD_API_KEY : DEV_API_KEY;
  }

  // For deployed environments, use the deployment environment
  const isProduction =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production";

  return isProduction ? PROD_API_KEY : DEV_API_KEY;
}

// Build headers with authentication
function buildHeaders(
  request: Request,
  targetEnv?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  // Always forward these headers from the client
  const headersToForward = ["content-type", "accept", "authorization"];
  headersToForward.forEach((headerName) => {
    const value = request.headers.get(headerName);
    if (value) {
      headers[headerName] = value;
    }
  });

  // For non-local environments, ensure we have both Firebase token and API key
  if (targetEnv && targetEnv !== "local") {
    const apiKey = getApiKey(targetEnv);
    if (apiKey) {
      headers["X-API-KEY"] = apiKey;
    }

    // If we don't have an authorization header, that's a problem for remote APIs
    if (!headers.authorization) {
      // console.warn(
      //   `[DEBUG] Missing authorization header for ${targetEnv} environment`
      // );
    }
  }

  // For local development, we might not need authentication
  if (targetEnv === "local") {
    // Remove authentication headers for local development
    delete headers.authorization;
    delete headers["X-API-KEY"];
  }

  return headers;
}

// Get the target API URL
function getTargetUrl(targetEnv?: string): string {
  // In local development, respect the client's environment choice
  if (isLocalDevelopment()) {
    if (targetEnv === "local") {
      return "http://localhost:5600";
    }
    // For remote environments selected in local development
    const useProduction = targetEnv === "production";
    if (useProduction) {
      // Use production URL from client config
      return process.env.PROD_POSTGRES_API || "https://api.buildcover.com";
    } else {
      // Use development URL from client config - this should match your environmentConfigs
      return process.env.DEV_POSTGRES_API || "https://api.buildcover.io";
    }
  }

  // For deployed environments, use the deployment environment
  const isProduction =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production";

  if (isProduction) {
    return process.env.PROD_POSTGRES_API || "https://api.buildcover.com";
  } else {
    return process.env.DEV_POSTGRES_API || "https://api.buildcover.io";
  }
}

async function handleRequest(method: string, { params, url, request }: any) {
  // Extract target environment from query parameter
  const targetEnv = url.searchParams.get("_env");

  // Debug logging
  // console.log(`[DEBUG] isLocalDevelopment: ${isLocalDevelopment()}`);
  // console.log(`[DEBUG] targetEnv from query: ${targetEnv}`);

  const targetUrl = getTargetUrl(targetEnv);
  // console.log(`[DEBUG] Resolved target URL: ${targetUrl}`);

  const path = params.path || "";

  // Remove our internal _env parameter before forwarding
  const cleanUrl = new URL(url);
  cleanUrl.searchParams.delete("_env");
  const queryString = cleanUrl.search;

  const fullUrl = `${targetUrl}/postgres/${path}${queryString}`;

  console.log(
    `Proxying to Postgres API: ${method} ${fullUrl} (env: ${
      targetEnv || "auto"
    })`
  );

  try {
    const fetchOptions: RequestInit = {
      method,
      headers: buildHeaders(request, targetEnv),
    };

    // Add body for POST/PUT requests
    if (["POST", "PUT", "PATCH"].includes(method)) {
      const body = await request.text();
      if (body) {
        fetchOptions.body = body;
      }
    }

    // console.log(`[DEBUG] Making request to: ${fullUrl}`);
    // console.log(`[DEBUG] Request headers:`, fetchOptions.headers);

    const response = await fetch(fullUrl, fetchOptions);

    if (!response.ok) {
      // console.error(
      //   `[DEBUG] Response not OK: ${response.status} ${response.statusText}`
      // );
      throw error(response.status, `API Error: ${response.statusText}`);
    }

    const data = await response.json();
    return new Response(JSON.stringify(data), {
      status: response.status,
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch (err) {
    console.error("Postgres API proxy error:", err);
    // console.error(`[DEBUG] Failed URL: ${fullUrl}`);
    throw error(500, "Internal server error");
  }
}

export const GET: RequestHandler = async (params) => {
  return handleRequest("GET", params);
};

export const POST: RequestHandler = async (params) => {
  return handleRequest("POST", params);
};

export const PUT: RequestHandler = async (params) => {
  return handleRequest("PUT", params);
};

export const DELETE: RequestHandler = async (params) => {
  return handleRequest("DELETE", params);
};
