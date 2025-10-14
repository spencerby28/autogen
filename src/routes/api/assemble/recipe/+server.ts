import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

interface GenerateHashBatchRequest {
  configHashes: string[];
}

export const POST: RequestHandler = async ({ request, fetch, url }) => {
  try {
    const body: GenerateHashBatchRequest = await request.json();

    // Validate required fields
    if (!Array.isArray(body.configHashes) || body.configHashes.length === 0) {
      return json({ error: "configHashes array is required" }, { status: 400 });
    }

    // Get force parameter from query string
    const force = url.searchParams.get("force") === "true";

    const assemblyApiUrl = getAssemblyApiUrl();
    const apiUrl = `${assemblyApiUrl}/assemble/recipe${
      force ? "?force=true" : ""
    }`;

    console.log(`Sending request to: ${apiUrl}`);
    console.log("Request payload:", JSON.stringify(body, null, 2));

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Assembly API error: ${response.status} - ${errorText}`);

      let errorMessage = `Assembly API error: ${response.status}`;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage =
          errorJson.data ||
          errorJson.message ||
          errorJson.error ||
          errorMessage;
      } catch {
        errorMessage += ` - ${errorText}`;
      }

      return json({ error: errorMessage }, { status: response.status });
    }

    const result = await response.json();
    return json(result);
  } catch (error) {
    console.error("Error queuing assembly builds:", error);
    return json(
      {
        error: `Failed to queue assembly builds: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
      },
      { status: 500 }
    );
  }
};

function getAssemblyApiUrl(): string {
  const env = process.env.PIPE_ENV || "LOCAL";

  switch (env.toUpperCase()) {
    case "LOCAL":
      return "http://localhost:51250";
    case "DEV":
      return "https://api.buildcover.io/pipe";
    case "PROD":
      return "https://api.buildcover.com/pipe";
    default:
      return "http://localhost:51250";
  }
}


