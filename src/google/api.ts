const drive = "https://www.googleapis.com";
const files = drive + "/drive/v3/files";
const upload = drive + "/upload/drive/v3/files";
const docs = "https://docs.googleapis.com";
const folderType = "application/vnd.google-apps.folder";
const googleDoc = "application/vnd.google-apps.document";
const docx =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const scope = drive + "/auth/drive.file";
type Folder = { id: string; name: string };
type DriveFile = Folder & { mimeType: string };

function validId(id: string) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]+$/.test(id);
}

async function readDrive<T>(response: Response): Promise<T> {
  try {
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new Error();
    return data as T;
  } catch {
    // JSON parser errors may contain server-provided data. Never show it in the UI.
    throw new Error(
      "Google returned an unreadable response. Check Drive before retrying.",
    );
  }
}

const httpErrors: Record<number, string> = {
  400: "Google rejected the file or formatting. Try a shorter selection or switch equation modes.",
  401: "Google authorization expired. Please sign in again.",
  403: "Check Google API access, test user permissions, quota and destination folder access.",
  404: "Google could not find the selected folder or document. Refresh Drive folders and check access.",
  413: "This upload is too large. Export fewer responses.",
  429: "Google rate limit reached. Wait before trying again.",
};

export function json(data: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(data),
  };
}

// Token remains in this closure for one user-initiated operation. Never replay writes.
export async function authorize() {
  if (!chrome.runtime.getManifest().oauth2?.client_id) {
    throw new Error(
      "Google OAuth is not configured. Set GOOGLE_CLIENT_ID in .env.local, rebuild and reload the extension. See docs/GOOGLE.md.",
    );
  }
  let auth: chrome.identity.GetAuthTokenResult;
  try {
    auth = await chrome.identity.getAuthToken({
      interactive: true,
      scopes: [scope],
    });
  } catch {
    throw new Error(
      "Google sign-in was cancelled or failed. Check the Chrome profile, OAuth client ID, extension ID and test user.",
    );
  }
  const { token, grantedScopes } = auth;
  if (!token || (grantedScopes && !grantedScopes.includes(scope))) {
    throw new Error(
      "Grant access to the files created with this app to use Google Docs.",
    );
  }
  return async function request(url: string, init: RequestInit = {}) {
    if (![drive, docs].includes(new URL(url).origin))
      throw new Error("Unexpected Google API endpoint.");
    const headers = new Headers(init.headers);
    headers.set("Authorization", "Bearer " + token);
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(120000),
      });
    } catch {
      throw new Error(
        "Google did not respond. Check Drive for a partial or completed file before retrying.",
      );
    }
    if (response.status === 401)
      await chrome.identity.removeCachedAuthToken({ token }).catch(() => {});
    if (!response.ok)
      throw new Error(
        "Google " +
          response.status +
          ". " +
          (httpErrors[response.status] ?? "Check Drive before retrying."),
      );
    return response;
  };
}
type RequestGoogle = Awaited<ReturnType<typeof authorize>>;

export async function listFolders(): Promise<Folder[]> {
  const request = await authorize();
  const folders: Folder[] = [];
  const params = new URLSearchParams({
    q: "trashed = false and mimeType = '" + folderType + "'",
    fields: "nextPageToken,files(id,name,capabilities(canAddChildren))",
    orderBy: "name_natural",
    pageSize: "1000",
    spaces: "drive",
  });
  const seen = new Set<string>();
  do {
    const response = await request(files + "?" + params);
    const page: {
      files?: Array<Folder & { capabilities?: { canAddChildren?: boolean } }>;
      nextPageToken?: string;
    } = await readDrive(response);
    if (page.files && !Array.isArray(page.files))
      throw new Error("Google returned an invalid folder list.");
    for (const item of page.files ?? []) {
      if (
        item?.capabilities?.canAddChildren &&
        validId(item.id) &&
        typeof item.name === "string"
      )
        folders.push({ id: item.id, name: item.name });
    }
    if (!page.nextPageToken) break;
    if (seen.has(page.nextPageToken))
      throw new Error(
        "Google returned a repeated folder page. Try again later.",
      );
    seen.add(page.nextPageToken);
    params.set("pageToken", page.nextPageToken);
  } while (true);
  return folders;
}

export async function createFolder(name: string): Promise<Folder> {
  if (!name.trim()) throw new Error("Enter a folder name.");
  const request = await authorize();
  const response = await request(
    files + "?fields=id,name",
    json({ name: name.trim(), mimeType: folderType }),
  );
  const result: Folder = await readDrive(response);
  if (!validId(result.id) || typeof result.name !== "string")
    throw new Error("Check Drive for the new folder before trying again.");
  return result;
}

async function uploadDocx(request: RequestGoogle, meta: object, blob: Blob) {
  if (blob.size > 5_000_000) {
    // A single final PUT keeps large binaries out of the multipart envelope.
    const start = json(meta);
    const headers = new Headers(start.headers);
    headers.set("X-Upload-Content-Type", docx);
    headers.set("X-Upload-Content-Length", String(blob.size));
    const session = await request(
      upload + "?uploadType=resumable&fields=id,mimeType",
      { ...start, headers },
    );
    const endpoint = session.headers.get("Location");
    if (!endpoint || !endpoint.startsWith(upload + "?"))
      throw new Error("Google did not provide a valid upload session.");
    return request(endpoint, {
      method: "PUT",
      headers: { "Content-Type": docx },
      body: blob,
    });
  }
  const boundary = "chat-export-" + crypto.randomUUID();
  const body = new Blob(
    [
      "--" +
        boundary +
        "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n",
      JSON.stringify(meta),
      "\r\n--" + boundary + "\r\nContent-Type: " + docx + "\r\n\r\n",
      blob,
      "\r\n--" + boundary + "--\r\n",
    ],
    { type: "multipart/related; boundary=" + boundary },
  );
  return request(upload + "?uploadType=multipart&fields=id,mimeType", {
    method: "POST",
    body,
  });
}

export async function createDoc(
  request: RequestGoogle,
  name: string,
  folderId?: string,
  blob?: Blob,
) {
  if (folderId && !validId(folderId))
    throw new Error("Choose a valid Drive folder.");
  const meta = {
    name,
    mimeType: googleDoc,
    parents: folderId ? [folderId] : undefined,
  };
  const response = blob
    ? await uploadDocx(request, meta, blob)
    : await request(files + "?fields=id,mimeType", json(meta));
  const result: DriveFile = await readDrive(response);
  if (!validId(result.id) || result.mimeType !== googleDoc)
    throw new Error(
      "Google did not confirm creation of a native Doc. Check Drive before retrying.",
    );
  return {
    api: docs + "/v1/documents/" + result.id,
    url: "https://docs.google.com/document/d/" + result.id + "/edit",
  };
}
