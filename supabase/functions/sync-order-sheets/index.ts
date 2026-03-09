import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Google Sheets API helpers
function base64url(input: string): string {
  return btoa(input).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function arrayBufferToBase64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function getAccessToken(serviceAccount: any): Promise<string> {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const claimSet = base64url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    })
  );

  const inputStr = `${header}.${claimSet}`;

  // Handle private key - replace literal \n with actual newlines
  let pemKey = serviceAccount.private_key;
  if (typeof pemKey === "string") {
    pemKey = pemKey.replace(/\\n/g, "\n");
  }
  
  console.log("Private key starts with:", pemKey.substring(0, 40));
  console.log("Private key length:", pemKey.length);

  const pemContent = pemKey
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/[\r\n\s]/g, "");

  console.log("PEM content length after cleanup:", pemContent.length);

  const binaryKey = Uint8Array.from(atob(pemContent), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    binaryKey,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(inputStr)
  );

  const signatureB64 = arrayBufferToBase64url(signature);

  const jwt = `${header}.${claimSet}.${signatureB64}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
  });

  const tokenData = await tokenRes.json();
  console.log("Token response status:", tokenRes.status, "has access_token:", !!tokenData.access_token);
  if (!tokenData.access_token) {
    console.error("Token error details:", JSON.stringify(tokenData));
    throw new Error(`Failed to get access token: ${JSON.stringify(tokenData)}`);
  }
  return tokenData.access_token;
}

async function createSpreadsheet(
  accessToken: string,
  title: string
): Promise<string> {
  // First, create a blank spreadsheet using Drive API (more permissive)
  console.log("Creating spreadsheet via Drive API...");
  const driveRes = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: title,
      mimeType: "application/vnd.google-apps.spreadsheet",
    }),
  });

  const driveData = await driveRes.json();
  console.log("Drive API response status:", driveRes.status, "response:", JSON.stringify(driveData).substring(0, 500));

  if (!driveData.id) {
    // Fallback: try Sheets API directly
    console.log("Drive API failed, trying Sheets API...");
    const res = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        properties: { title },
        sheets: [{ properties: { title: "Orders" } }],
      }),
    });

    const data = await res.json();
    console.log("Sheets API response status:", res.status, "response:", JSON.stringify(data).substring(0, 500));
    if (!data.spreadsheetId) {
      throw new Error(`Failed to create spreadsheet: ${JSON.stringify(data)}`);
    }
    return data.spreadsheetId;
  }

  const spreadsheetId = driveData.id;

  // Now add the header row using Sheets API
  try {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A1:F1?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          values: [["Date", "Time", "Product", "Full Name", "Phone", "Address"]],
        }),
      }
    );
    
    // Rename sheet to "Orders"
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          requests: [{
            updateSheetProperties: {
              properties: { sheetId: 0, title: "Orders" },
              fields: "title",
            },
          }],
        }),
      }
    );
  } catch (e) {
    console.log("Warning: Could not set headers/rename sheet:", e);
  }

  return spreadsheetId;
}

async function appendRow(
  accessToken: string,
  spreadsheetId: string,
  values: string[]
): Promise<void> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Orders!A:F:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: [values] }),
    }
  );

  if (!res.ok) {
    const errData = await res.json();
    throw new Error(`Failed to append row: ${JSON.stringify(errData)}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const saJson = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
    if (!saJson) {
      throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON secret not configured");
    }

    const serviceAccount = JSON.parse(saJson);
    console.log("Service account email:", serviceAccount.client_email, "project_id:", serviceAccount.project_id);
    const {
      project_id,
      product_name,
      full_name,
      phone,
      address,
      project_name,
    } = await req.json();

    if (!project_id || !full_name || !phone || !address) {
      throw new Error("Missing required fields");
    }

    // Get access token
    const accessToken = await getAccessToken(serviceAccount);

    // Get Supabase client to check/update sheet_id
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Check if project already has a sheet
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("sheet_id, name")
      .eq("id", project_id)
      .single();

    if (projectError) {
      throw new Error(`Project not found: ${projectError.message}`);
    }

    let sheetId = project.sheet_id;

    // Create a new spreadsheet if none exists
    if (!sheetId) {
      const sheetTitle = `Orders - ${project.name || project_name || "Project"}`;
      sheetId = await createSpreadsheet(accessToken, sheetTitle);

      // Save sheet_id to project
      await supabase
        .from("projects")
        .update({ sheet_id: sheetId })
        .eq("id", project_id);
    }

    // Append the order row
    const now = new Date();
    const date = now.toLocaleDateString("en-GB");
    const time = now.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });

    await appendRow(accessToken, sheetId, [
      date,
      time,
      product_name || "",
      full_name,
      phone,
      address,
    ]);

    return new Response(
      JSON.stringify({ success: true, sheet_id: sheetId }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Sync order to sheets error:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
