import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';
import firebaseConfig from './firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets'
];

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never persisted to storage)
let cachedAccessToken = null;

/**
 * Initialize Firebase Auth state listener.
 * Clears the in-memory access token whenever the user signs out.
 */
export function initWorkspaceAuth(onAuthChange) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthChange?.({ user, hasToken: true });
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthChange?.({ user, hasToken: false });
      }
    } else {
      cachedAccessToken = null;
      onAuthChange?.({ user: null, hasToken: false });
    }
  });
}

/**
 * Trigger Google Sign-In popup and cache the Workspace OAuth access token in memory.
 */
export async function signInWithGoogle() {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('NO_ACCESS_TOKEN');
    }
    cachedAccessToken = credential.accessToken;
    return {
      user: result.user,
      accessToken: cachedAccessToken
    };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogle() {
  cachedAccessToken = null;
  await signOut(auth);
}

export function getAccessToken() {
  return cachedAccessToken;
}

export function getCurrentUser() {
  return auth.currentUser;
}

function escapeSheetTitle(title) {
  return `'${String(title).replace(/'/g, "''")}'`;
}

async function sheetsApiRequest(url, accessToken, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    const err = new Error('AUTH_EXPIRED');
    /** @type {any} */ (err).code = 'AUTH_EXPIRED';
    throw err;
  }

  if (!res.ok) {
    let detail = '';
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || '';
    } catch {
      // ignore JSON parse failure
    }
    const err = new Error(detail || `HTTP ${res.status}`);
    /** @type {any} */ (err).status = res.status;
    throw err;
  }

  return res.json();
}

/**
 * Create a new formatted Google Sheets file directly in the user's Google Drive.
 */
export async function createFarmerGoogleSheet({
  title,
  summaryTabTitle,
  cropsTabTitle,
  summaryRows,
  cropsRows
}) {
  const accessToken = cachedAccessToken;
  if (!accessToken) {
    const err = new Error('AUTH_REQUIRED');
    /** @type {any} */ (err).code = 'AUTH_REQUIRED';
    throw err;
  }

  const safeTitle = String(title || '').trim() || 'Farmer Irrigation Calculation';
  const tab1Title = String(summaryTabTitle || 'Summary').slice(0, 90);
  const tab2Title = String(cropsTabTitle || 'Crops').slice(0, 90);

  // 1. Create the new spreadsheet file in Google Drive with two tabs
  const created = await sheetsApiRequest(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      properties: { title: safeTitle },
      sheets: [
        {
          properties: {
            title: tab1Title,
            gridProperties: { frozenRowCount: 1 }
          }
        },
        {
          properties: {
            title: tab2Title,
            gridProperties: { frozenRowCount: 1 }
          }
        }
      ]
    }
  );

  const spreadsheetId = created.spreadsheetId;
  const spreadsheetUrl =
    created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // Read back actual created sheet names and IDs (never hardcode "Sheet1")
  const sheet1Props = created.sheets?.[0]?.properties;
  const sheet2Props = created.sheets?.[1]?.properties;
  const actualTab1Title = sheet1Props?.title || tab1Title;
  const actualTab2Title = sheet2Props?.title || tab2Title;
  const sheet1Id = sheet1Props?.sheetId ?? 0;
  const sheet2Id = sheet2Props?.sheetId ?? 1;

  // 2. Write calculation data into both tabs
  await sheetsApiRequest(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      valueInputOption: 'USER_ENTERED',
      data: [
        {
          range: `${escapeSheetTitle(actualTab1Title)}!A1`,
          values: summaryRows
        },
        {
          range: `${escapeSheetTitle(actualTab2Title)}!A1`,
          values: cropsRows
        }
      ]
    }
  );

  // 3. Apply clean header styling and auto-resize columns (non-fatal)
  try {
    const headerFormat = {
      backgroundColor: { red: 0.06, green: 0.43, blue: 0.43 },
      textFormat: {
        bold: true,
        foregroundColor: { red: 1, green: 1, blue: 1 }
      }
    };

    const requests = [
      {
        repeatCell: {
          range: {
            sheetId: sheet1Id,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: 4
          },
          cell: { userEnteredFormat: headerFormat },
          fields: 'userEnteredFormat(backgroundColor,textFormat)'
        }
      },
      {
        repeatCell: {
          range: {
            sheetId: sheet2Id,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: 8
          },
          cell: { userEnteredFormat: headerFormat },
          fields: 'userEnteredFormat(backgroundColor,textFormat)'
        }
      },
      {
        autoResizeDimensions: {
          dimensions: {
            sheetId: sheet1Id,
            dimension: 'COLUMNS',
            startIndex: 0,
            endIndex: 4
          }
        }
      },
      {
        autoResizeDimensions: {
          dimensions: {
            sheetId: sheet2Id,
            dimension: 'COLUMNS',
            startIndex: 0,
            endIndex: 8
          }
        }
      }
    ];

    await sheetsApiRequest(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      { requests }
    );
  } catch (formatErr) {
    console.warn('Google Sheets optional formatting skipped:', formatErr);
  }

  return {
    spreadsheetId,
    spreadsheetUrl,
    title: safeTitle
  };
}
