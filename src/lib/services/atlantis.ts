export async function getPartProperties(
  itemId: string,
  revision: string,
  properties: string[] = ["csys"]
) {
  try {
    const response = await fetch("/api/atlantis/nx/part-properties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        objects: [
          {
            itemId,
            revision,
          },
        ],
        properties: properties,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        data: null,
        error:
          data.errors?.[`${itemId}:${revision}`] ||
          `HTTP error! status: ${response.status}`,
        pending: false,
      };
    }

    // Process successful response
    if (data.success && data.data) {
      const key = `${itemId}:${revision}`;
      const csysData = data.data[key];

      if (csysData && csysData.length > 0) {
        const pgdData = csysData.find((item: any) => item.name === "PGD");

        if (pgdData) {
          // Save to database
          try {
            await fetch("/api/db", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                itemId,
                revision,
                data: {
                  name: "PGD",
                  origin: pgdData.origin,
                  xAxis: pgdData.xAxis,
                  yAxis: pgdData.yAxis,
                  zAxis: pgdData.zAxis,
                },
              }),
            });
          } catch (dbError) {
            console.error("Error saving to database:", dbError);
          }
        }
      }
    }

    return {
      data,
      error: null,
      pending: false,
    };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : "Unknown error",
      pending: false,
    };
  }
}

