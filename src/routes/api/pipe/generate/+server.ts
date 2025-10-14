import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

interface GenerateRequest {
  runId: string;
  tcId?: string | null;
  wrap: boolean;
  clear: boolean;
  productGroups: string[];
}

export const POST: RequestHandler = async ({ request, fetch }) => {
  try {
    const body: GenerateRequest = await request.json();

    // Validate required fields
    if (
      !body.runId ||
      !Array.isArray(body.productGroups) ||
      body.productGroups.length === 0
    ) {
      return json(
        { error: "runId and productGroups are required" },
        { status: 400 }
      );
    }

    // Get the assembly processing API URL
    const assemblyApiUrl = getAssemblyApiUrl();
    const generateUrl = `${assemblyApiUrl}/assembly-v3/generate`;

    console.log(`Sending generate request to: ${generateUrl}`);
    console.log("Request payload:", JSON.stringify(body, null, 2));

    const response = await fetch(generateUrl, {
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
      let errorDetails = null;

      try {
        const errorJson = JSON.parse(errorText);
        errorDetails = errorJson;
        // Try to extract the most relevant error message
        errorMessage =
          errorJson.data ||
          errorJson.message ||
          errorJson.error ||
          errorMessage;
        console.error("Parsed error details:", errorJson);
      } catch {
        errorMessage += ` - ${errorText}`;
        console.error("Raw error text:", errorText);
      }

      return json(
        {
          error: errorMessage,
          details: errorDetails,
          status: response.status,
        },
        { status: response.status }
      );
    }

    const result = await response.json();

    return json({
      success: true,
      ...result,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error generating assembly:", error);
    return json(
      {
        error: `Failed to generate assembly: ${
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
