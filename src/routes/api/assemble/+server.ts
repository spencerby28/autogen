import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

interface AssembleTreeRequest {
  runId: string;
  comboAssembly: any;
  includeHash: boolean;
  name: string;
  projectPlanId?: string;
  buildingId?: string;
  gridTemplateId?: string;
}

export const POST: RequestHandler = async ({ request, fetch }) => {
  try {
    const body: AssembleTreeRequest = await request.json();

    // Validate required fields
    if (
      !body.runId ||
      !body.comboAssembly ||
      body.includeHash === undefined ||
      !body.name
    ) {
      return json(
        { error: "runId, comboAssembly, includeHash, and name are required" },
        { status: 400 }
      );
    }

    const assemblyApiUrl = getAssemblyApiUrl();
    const url = `${assemblyApiUrl}/assemble`;

    console.log(`Sending request to: ${url}`);
    console.log("Request payload:", JSON.stringify(body, null, 2));

    const response = await fetch(url, {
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
    console.error("Error fetching assembly tree:", error);
    return json(
      {
        error: `Failed to fetch assembly tree: ${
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


