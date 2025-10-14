import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ url, fetch }) => {
  const runId = url.searchParams.get("runId");
  const wrap = url.searchParams.get("wrap") === "true";

  if (!runId) {
    return json({ error: "runId parameter is required" }, { status: 400 });
  }

  try {
    // Determine the Bob API URL based on environment
    const bobBaseUrl = getBobApiUrl();
    const usecase = wrap ? "wrap" : "unwrapped";
    const bobUrl = `${bobBaseUrl}/run?id=${encodeURIComponent(
      runId
    )}&usecase=${usecase}`;

    console.log(`Fetching Bob data from: ${bobUrl}`);

    const response = await fetch(bobUrl, {
      headers: {
        "Content-Type": "application/json",
        // Add API key if needed for non-local environments
        ...(bobBaseUrl.includes("localhost")
          ? {}
          : {
              Authorization: `Bearer ${process.env.BOB_API_KEY || ""}`,
            }),
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Bob API error: ${response.status} - ${errorText}`);
      return json(
        { error: `Bob API error: ${response.status} - ${errorText}` },
        { status: response.status }
      );
    }

    const bobData = await response.json();

    // Validate the response structure
    if (!bobData.data || !bobData.data.comboAssemblies) {
      return json(
        { error: "Invalid response structure from Bob API" },
        { status: 500 }
      );
    }

    return json({
      success: true,
      data: bobData.data,
      metadata: {
        runId,
        usecase,
        comboAssemblyCount: Object.keys(bobData.data.comboAssemblies).length,
        fetchedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Error fetching Bob data:", error);
    return json(
      {
        error: `Failed to fetch Bob data: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
      },
      { status: 500 }
    );
  }
};

function getBobApiUrl(): string {
  const env = process.env.PIPE_ENV || "LOCAL";

  switch (env.toUpperCase()) {
    case "LOCAL":
      return "http://localhost:21520";
    case "DEV":
      return "https://api.buildcover.io/bob";
    case "PROD":
      return "https://api.buildcover.com/bob";
    default:
      return "http://localhost:21520";
  }
}

