import { getApps, initializeApp, FirebaseApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

export const DEFAULT_ACCOUNTS_DRIVE_FOLDER_ID = '1FgQkj3EBxT3KkghQRF6Vg5NRWCKS4jkK';
export const DEFAULT_ACCOUNTS_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1FgQkj3EBxT3KkghQRF6Vg5NRWCKS4jkK?usp=sharing';
export const DEFAULT_ACCOUNTS_SHEET_TITLE = 'Tài khoản sổ liên lạc điện tử';

export interface AccountSheetExportRow {
  createdAt: string;
  classId: string;
  roleLabel: string;
  fullName: string;
  loginId: string;
  password: string;
  status: string;
  createdBy: string;
}

export interface LinkedSpreadsheetInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetTitle: string;
  folderId: string;
  createdNew: boolean;
  placedInTargetFolder?: boolean;
}

export const LINKED_SHEET_META_KEY = 'msphung_linked_accounts_sheet_meta_v1';

export function loadSavedLinkedSpreadsheet(): LinkedSpreadsheetInfo | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LINKED_SHEET_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LinkedSpreadsheetInfo>;
    if (parsed.spreadsheetId && parsed.spreadsheetUrl && parsed.title) {
      return {
        spreadsheetId: String(parsed.spreadsheetId),
        spreadsheetUrl: String(parsed.spreadsheetUrl),
        title: String(parsed.title),
        sheetTitle: String(parsed.sheetTitle || 'Sheet1'),
        folderId: String(parsed.folderId || DEFAULT_ACCOUNTS_DRIVE_FOLDER_ID),
        createdNew: false,
        placedInTargetFolder:
          typeof parsed.placedInTargetFolder === 'boolean' ? parsed.placedInTargetFolder : true,
      };
    }
  } catch {
    // ignore corrupted local metadata
  }
  return null;
}

export function saveLinkedSpreadsheetMeta(info: LinkedSpreadsheetInfo | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!info) {
      window.localStorage.removeItem(LINKED_SHEET_META_KEY);
    } else {
      window.localStorage.setItem(LINKED_SHEET_META_KEY, JSON.stringify(info));
    }
  } catch {
    // ignore storage quota errors
  }
}

export interface WorkspaceUserProfile {
  uid: string;
  email: string;
  displayName: string;
}

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let googleProvider: GoogleAuthProvider | null = null;

// Lưu access token CHỈ trong RAM (tuyệt đối không lưu vào localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

function ensureFirebaseAuth(): { auth: Auth; provider: GoogleAuthProvider } {
  if (!firebaseApp) {
    const existing = getApps();
    firebaseApp = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
  }
  if (!firebaseAuth) {
    firebaseAuth = getAuth(firebaseApp);
  }
  if (!googleProvider) {
    googleProvider = new GoogleAuthProvider();
    for (const scope of WORKSPACE_SCOPES) {
      googleProvider.addScope(scope);
    }
    googleProvider.setCustomParameters({ prompt: 'select_account' });
  }
  return { auth: firebaseAuth, provider: googleProvider };
}

export function initGoogleWorkspaceAuth(
  onAuthSuccess?: (user: WorkspaceUserProfile, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const { auth } = ensureFirebaseAuth();
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(
        {
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || user.email || 'Google Account',
        },
        cachedAccessToken
      );
    } else if (!user) {
      cachedAccessToken = null;
      onAuthFailure?.();
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInGoogleWorkspace(): Promise<{
  user: WorkspaceUserProfile;
  accessToken: string;
}> {
  const { auth, provider } = ensureFirebaseAuth();
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Không lấy được mã truy cập Google Drive & Sheets. Vui lòng thử đăng nhập lại.');
    }
    cachedAccessToken = credential.accessToken;
    const profile: WorkspaceUserProfile = {
      uid: result.user.uid,
      email: result.user.email || '',
      displayName: result.user.displayName || result.user.email || 'Tài khoản Google',
    };
    return { user: profile, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleWorkspace(): Promise<void> {
  cachedAccessToken = null;
  if (typeof window === 'undefined') return;
  try {
    const { auth } = ensureFirebaseAuth();
    await auth.signOut();
  } catch {
    // Ignore sign-out errors if auth was never initialized
  }
}

const VALID_GOOGLE_ID_RE = /^[A-Za-z0-9_-]{10,120}$/;

export function extractDriveFolderId(input: string): string {
  const trimmed = String(input || '').trim();
  if (!trimmed) return DEFAULT_ACCOUNTS_DRIVE_FOLDER_ID;
  const folderMatch = trimmed.match(/\/folders\/([A-Za-z0-9_-]{10,120})/);
  if (folderMatch) return folderMatch[1];
  const idMatch = trimmed.match(/[?&]id=([A-Za-z0-9_-]{10,120})/);
  if (idMatch) return idMatch[1];
  if (VALID_GOOGLE_ID_RE.test(trimmed)) return trimmed;
  return '';
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = String(input || '').trim();
  if (!trimmed) return '';
  const sheetMatch = trimmed.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{10,120})/);
  if (sheetMatch) return sheetMatch[1];
  if (VALID_GOOGLE_ID_RE.test(trimmed)) return trimmed;
  return '';
}

export const ACCOUNTS_SHEET_HEADERS: string[] = [
  'Thời gian tạo',
  'Lớp',
  'Phân quyền',
  'Họ và tên',
  'Tài khoản đăng nhập',
  'Mật khẩu',
  'Trạng thái',
  'Người tạo',
];

export function formatAccountsForSheetValues(rows: AccountSheetExportRow[]): string[][] {
  return rows.map((r) => [
    r.createdAt,
    r.classId,
    r.roleLabel,
    r.fullName,
    r.loginId,
    r.password,
    r.status,
    r.createdBy,
  ]);
}

function escapeDriveQueryLiteral(value: string): string {
  return String(value || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function quoteSheetTabName(sheetTitle: string): string {
  const safe = String(sheetTitle || 'Sheet1').replace(/'/g, "''");
  return `'${safe}'`;
}

async function parseGoogleError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: { message?: string; status?: string } };
    if (data?.error?.message) {
      return `${fallback}: ${data.error.message}`;
    }
  } catch {
    // ignore JSON parse failure
  }
  return `${fallback} (HTTP ${res.status})`;
}

async function fetchFirstSheetMeta(
  accessToken: string,
  spreadsheetId: string
): Promise<{ title: string; sheetId: number; firstTabTitle: string }> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets(properties(sheetId,title))`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(await parseGoogleError(res, 'Không đọc được cấu trúc file Google Sheets'));
  }
  const meta = (await res.json()) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };
  const firstSheet = meta.sheets?.[0]?.properties;
  return {
    title: meta.properties?.title || DEFAULT_ACCOUNTS_SHEET_TITLE,
    sheetId: firstSheet?.sheetId ?? 0,
    firstTabTitle: firstSheet?.title || 'Sheet1',
  };
}

async function ensureSheetHeaders(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  sheetId: number
): Promise<void> {
  const range = `${quoteSheetTabName(sheetTitle)}!A1:H1`;
  const checkRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  let hasHeaders = false;
  if (checkRes.ok) {
    const data = (await checkRes.json()) as { values?: string[][] };
    if (data.values && data.values.length > 0 && data.values[0].some((c) => String(c || '').trim() !== '')) {
      hasHeaders = true;
    }
  }
  if (hasHeaders) return;

  const putRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values: [ACCOUNTS_SHEET_HEADERS],
      }),
    }
  );
  if (!putRes.ok) {
    throw new Error(await parseGoogleError(putRes, 'Không ghi được dòng tiêu đề vào Google Sheets'));
  }

  // Định dạng dòng tiêu đề đậm + màu hồng pastel nhẹ cho dễ đọc
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: ACCOUNTS_SHEET_HEADERS.length,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.99, green: 0.91, blue: 0.95 },
                  textFormat: {
                    bold: true,
                    foregroundColor: { red: 0.61, green: 0.09, blue: 0.3 },
                  },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
          {
            updateSheetProperties: {
              properties: {
                sheetId,
                gridProperties: { frozenRowCount: 1 },
              },
              fields: 'gridProperties.frozenRowCount',
            },
          },
        ],
      }),
    }
  ).catch(() => {
    // Non-critical styling failure
  });
}

export async function findOrCreateAccountsSpreadsheet(
  accessToken: string,
  options?: {
    folderId?: string;
    title?: string;
    existingSpreadsheetId?: string;
  }
): Promise<LinkedSpreadsheetInfo> {
  const folderId = extractDriveFolderId(options?.folderId || DEFAULT_ACCOUNTS_DRIVE_FOLDER_ID);
  if (!folderId) {
    throw new Error('Link hoặc ID thư mục Google Drive không hợp lệ.');
  }
  const title = String(options?.title || DEFAULT_ACCOUNTS_SHEET_TITLE).trim() || DEFAULT_ACCOUNTS_SHEET_TITLE;

  // Nếu người dùng đã cung cấp sẵn ID/link spreadsheet, kiểm tra và dùng trực tiếp
  const explicitSheetId = extractSpreadsheetId(options?.existingSpreadsheetId || '');
  if (explicitSheetId) {
    const meta = await fetchFirstSheetMeta(accessToken, explicitSheetId);
    await ensureSheetHeaders(accessToken, explicitSheetId, meta.firstTabTitle, meta.sheetId);
    return {
      spreadsheetId: explicitSheetId,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${explicitSheetId}/edit`,
      title: meta.title,
      sheetTitle: meta.firstTabTitle,
      folderId,
      createdNew: false,
      placedInTargetFolder: true,
    };
  }

  // 1. Tìm xem trong thư mục đích đã có file "Tài khoản sổ liên lạc điện tử" do ứng dụng tạo chưa
  const q = [
    `'${escapeDriveQueryLiteral(folderId)}' in parents`,
    `mimeType = 'application/vnd.google-apps.spreadsheet'`,
    `name = '${escapeDriveQueryLiteral(title)}'`,
    `trashed = false`,
  ].join(' and ');

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (searchRes.ok) {
    const searchData = (await searchRes.json()) as {
      files?: Array<{ id: string; name: string; webViewLink?: string }>;
    };
    const existing = searchData.files?.[0];
    if (existing?.id) {
      const meta = await fetchFirstSheetMeta(accessToken, existing.id);
      await ensureSheetHeaders(accessToken, existing.id, meta.firstTabTitle, meta.sheetId);
      return {
        spreadsheetId: existing.id,
        spreadsheetUrl:
          existing.webViewLink || `https://docs.google.com/spreadsheets/d/${existing.id}/edit`,
        title: existing.name || meta.title,
        sheetTitle: meta.firstTabTitle,
        folderId,
        createdNew: false,
        placedInTargetFolder: true,
      };
    }
  }

  // 2. Tạo mới file Google Sheet trực tiếp trong thư mục Drive đích
  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: title,
        mimeType: 'application/vnd.google-apps.spreadsheet',
        parents: [folderId],
      }),
    }
  );

  if (createRes.ok) {
    const created = (await createRes.json()) as { id: string; name: string; webViewLink?: string };
    const meta = await fetchFirstSheetMeta(accessToken, created.id);
    await ensureSheetHeaders(accessToken, created.id, meta.firstTabTitle, meta.sheetId);

    return {
      spreadsheetId: created.id,
      spreadsheetUrl:
        created.webViewLink || `https://docs.google.com/spreadsheets/d/${created.id}/edit`,
      title: created.name || title,
      sheetTitle: meta.firstTabTitle,
      folderId,
      createdNew: true,
      placedInTargetFolder: true,
    };
  }

  // 3. Fallback an toàn: với phạm vi quyền bảo mật drive.file, một số thư mục tạo sẵn ngoài app
  // có thể trả 403/404 khi gán trực tiếp parents. Khi đó tạo qua Sheets API rồi thử gắn vào thư mục đích.
  if (createRes.status === 403 || createRes.status === 404) {
    const fallbackSheetRes = await fetch(
      'https://sheets.googleapis.com/v4/spreadsheets?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets(properties(sheetId,title))',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          properties: { title },
          sheets: [{ properties: { title: 'TaiKhoan' } }],
        }),
      }
    );

    if (fallbackSheetRes.ok) {
      const sheetCreated = (await fallbackSheetRes.json()) as {
        spreadsheetId: string;
        spreadsheetUrl?: string;
        properties?: { title?: string };
        sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
      };
      const firstSheet = sheetCreated.sheets?.[0]?.properties;
      const firstTabTitle = firstSheet?.title || 'TaiKhoan';
      const sheetId = firstSheet?.sheetId ?? 0;

      await ensureSheetHeaders(accessToken, sheetCreated.spreadsheetId, firstTabTitle, sheetId);

      // Thử chuyển file vừa tạo vào đúng thư mục đích (best-effort)
      let placedInTargetFolder = false;
      try {
        const moveRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(sheetCreated.spreadsheetId)}?addParents=${encodeURIComponent(folderId)}&supportsAllDrives=true&fields=id,parents`,
          {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (moveRes.ok) {
          placedInTargetFolder = true;
        }
      } catch {
        placedInTargetFolder = false;
      }

      return {
        spreadsheetId: sheetCreated.spreadsheetId,
        spreadsheetUrl:
          sheetCreated.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${sheetCreated.spreadsheetId}/edit`,
        title: sheetCreated.properties?.title || title,
        sheetTitle: firstTabTitle,
        folderId,
        createdNew: true,
        placedInTargetFolder,
      };
    }
  }

  throw new Error(
    await parseGoogleError(
      createRes,
      'Không thể tạo Google Sheet trong thư mục Drive này (vui lòng kiểm tra tài khoản Google đã đăng nhập và có quyền truy cập Drive)'
    )
  );
}

export async function appendAccountsToSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rows: AccountSheetExportRow[]
): Promise<{ updatedRows: number; spreadsheetUrl: string }> {
  if (rows.length === 0) {
    return {
      updatedRows: 0,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    };
  }
  const range = `${quoteSheetTabName(sheetTitle)}!A:H`;
  const values = formatAccountsForSheetValues(rows);

  // Dùng valueInputOption=RAW để chặn hoàn toàn formula injection trong tên hoặc mật khẩu
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values,
      }),
    }
  );

  if (!res.ok) {
    throw new Error(await parseGoogleError(res, 'Không thể ghi danh sách tài khoản vào Google Sheets'));
  }

  return {
    updatedRows: values.length,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}
