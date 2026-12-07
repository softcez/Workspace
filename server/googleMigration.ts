import { PetalDatabase, makeDbId } from './database.ts';

interface FirestoreValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDoc {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

function decodeValue(val?: FirestoreValue): unknown {
  if (!val) return undefined;
  if (val.stringValue !== undefined) return val.stringValue;
  if (val.booleanValue !== undefined) return val.booleanValue;
  if (val.integerValue !== undefined) return Number(val.integerValue);
  if (val.doubleValue !== undefined) return val.doubleValue;
  if (val.timestampValue !== undefined) return val.timestampValue;
  if (val.nullValue !== undefined) return null;
  if (val.arrayValue) {
    return (val.arrayValue.values ?? []).map((item) => decodeValue(item));
  }
  if (val.mapValue) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeDoc(doc: FirestoreDoc): { id: string; data: Record<string, unknown> } {
  const parts = doc.name.split('/');
  const id = parts[parts.length - 1] || makeDbId('mig');
  const data: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    const parsed = decodeValue(v);
    if (parsed !== undefined) {
      data[k] = parsed;
    }
  }
  return { id, data };
}

async function fetchSingleFirestoreDoc(
  projectId: string,
  databaseId: string,
  docPath: string,
  idToken: string
): Promise<{ id: string; data: Record<string, unknown> } | null> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/${docPath}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${idToken}` } });
    if (!res.ok) return null;
    const json = (await res.json()) as FirestoreDoc;
    return decodeDoc(json);
  } catch {
    return null;
  }
}

async function listFirestoreCollection(
  projectId: string,
  databaseId: string,
  collectionPath: string,
  idToken: string
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const out: Array<{ id: string; data: Record<string, unknown> }> = [];
  let pageToken = '';
  try {
    for (let page = 0; page < 10; page += 1) {
      const url = new URL(
        `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/databases/${encodeURIComponent(databaseId)}/documents/${collectionPath}`
      );
      url.searchParams.set('pageSize', '200');
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) break;
      const json = (await res.json()) as {
        documents?: FirestoreDoc[];
        nextPageToken?: string;
      };
      for (const d of json.documents ?? []) {
        out.push(decodeDoc(d));
      }
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
  } catch {
    // ignore partial fetch issues
  }
  return out;
}

async function queryTopLevelCollection(
  projectId: string,
  databaseId: string,
  collectionId: string,
  fieldPath: string,
  op: 'EQUAL' | 'ARRAY_CONTAINS',
  value: string,
  idToken: string
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op,
              value: { stringValue: value },
            },
          },
          limit: 500,
        },
      }),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as Array<{ document?: FirestoreDoc }>;
    return json.filter((r) => Boolean(r.document)).map((r) => decodeDoc(r.document!));
  } catch {
    return [];
  }
}

export interface MigrationImportStats {
  personalImported: boolean;
  tasks: number;
  routines: number;
  clients: number;
  projects: number;
  onboardingDocs: number;
  invoices: number;
}

export async function findMatchedClientIdFromFirestore(opts: {
  projectId: string;
  databaseId: string;
  emailLower: string;
  idToken: string;
}): Promise<string | null> {
  const workspaces = await queryTopLevelCollection(
    opts.projectId,
    opts.databaseId,
    'clientWorkspaces',
    'assignedEmails',
    'ARRAY_CONTAINS',
    opts.emailLower,
    opts.idToken
  );
  if (workspaces.length > 0) {
    const cid = workspaces[0].data.clientId;
    if (typeof cid === 'string' && cid) return cid;
  }
  const clients = await queryTopLevelCollection(
    opts.projectId,
    opts.databaseId,
    'clients',
    'assignedEmails',
    'ARRAY_CONTAINS',
    opts.emailLower,
    opts.idToken
  );
  if (clients.length > 0) {
    return clients[0].id;
  }
  return null;
}

export async function importFirestoreUserAndWorkspaceData(opts: {
  petalDb: PetalDatabase;
  projectId: string;
  databaseId: string;
  googleUid: string;
  emailLower: string;
  idToken: string;
  targetUserId: string;
  isOwner: boolean;
  ownerUserIdForClientData?: string;
}): Promise<MigrationImportStats> {
  const { petalDb, projectId, databaseId, googleUid, emailLower, idToken, targetUserId, isOwner } =
    opts;
  const now = new Date().toISOString();
  const stats: MigrationImportStats = {
    personalImported: false,
    tasks: 0,
    routines: 0,
    clients: 0,
    projects: 0,
    onboardingDocs: 0,
    invoices: 0,
  };

  // 1. Personal data under users/{googleUid}
  const [
    profileDoc,
    taskDocs,
    routineDocs,
    dailyLogDocs,
    briefDocs,
    reminderDocs,
    noteDocs,
    focusDoc,
    gardenDoc,
    rewardDocs,
  ] = await Promise.all([
    fetchSingleFirestoreDoc(projectId, databaseId, `users/${encodeURIComponent(googleUid)}`, idToken),
    listFirestoreCollection(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/tasks`,
      idToken
    ),
    listFirestoreCollection(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/routines`,
      idToken
    ),
    listFirestoreCollection(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/dailyLogs`,
      idToken
    ),
    listFirestoreCollection(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/briefs`,
      idToken
    ),
    listFirestoreCollection(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/reminders`,
      idToken
    ),
    listFirestoreCollection(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/notes`,
      idToken
    ),
    fetchSingleFirestoreDoc(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/focus/timer`,
      idToken
    ),
    fetchSingleFirestoreDoc(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/garden/state`,
      idToken
    ),
    listFirestoreCollection(
      projectId,
      databaseId,
      `users/${encodeURIComponent(googleUid)}/rewardHistory`,
      idToken
    ),
  ]);

  // 2. Shared workspace collections if Owner (or matching client member)
  let fsClients: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsWorkspaces: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsProjects: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsProjectTasks: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsDeliverables: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsUpdates: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsMeetings: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsReports: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsOnboardingDocs: Array<{ id: string; data: Record<string, unknown> }> = [];
  let fsInvoices: Array<{ id: string; data: Record<string, unknown> }> = [];

  if (isOwner) {
    [
      fsClients,
      fsWorkspaces,
      fsProjects,
      fsProjectTasks,
      fsDeliverables,
      fsUpdates,
      fsMeetings,
      fsReports,
      fsOnboardingDocs,
      fsInvoices,
    ] = await Promise.all([
      queryTopLevelCollection(projectId, databaseId, 'clients', 'ownerUid', 'EQUAL', googleUid, idToken),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'clientWorkspaces',
        'ownerUid',
        'EQUAL',
        googleUid,
        idToken
      ),
      queryTopLevelCollection(projectId, databaseId, 'projects', 'ownerUid', 'EQUAL', googleUid, idToken),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectTasks',
        'ownerUid',
        'EQUAL',
        googleUid,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectDeliverables',
        'ownerUid',
        'EQUAL',
        googleUid,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectUpdates',
        'ownerUid',
        'EQUAL',
        googleUid,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectMeetings',
        'ownerUid',
        'EQUAL',
        googleUid,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectReports',
        'ownerUid',
        'EQUAL',
        googleUid,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'onboardingDocs',
        'ownerUid',
        'EQUAL',
        googleUid,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'clientInvoices',
        'ownerUid',
        'EQUAL',
        googleUid,
        idToken
      ),
    ]);
  } else if (emailLower) {
    [
      fsWorkspaces,
      fsProjects,
      fsProjectTasks,
      fsDeliverables,
      fsUpdates,
      fsMeetings,
      fsReports,
      fsOnboardingDocs,
      fsInvoices,
    ] = await Promise.all([
      queryTopLevelCollection(
        projectId,
        databaseId,
        'clientWorkspaces',
        'assignedEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projects',
        'assignedEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectTasks',
        'clientViewerEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectDeliverables',
        'clientViewerEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectUpdates',
        'clientViewerEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectMeetings',
        'clientViewerEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'projectReports',
        'clientViewerEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'onboardingDocs',
        'clientViewerEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
      queryTopLevelCollection(
        projectId,
        databaseId,
        'clientInvoices',
        'clientViewerEmails',
        'ARRAY_CONTAINS',
        emailLower,
        idToken
      ),
    ]);
  }

  const db = petalDb.db;
  const ownerRow = petalDb.getOwnerUser();
  const resolvedOwnerUserId = isOwner
    ? targetUserId
    : opts.ownerUserIdForClientData || ownerRow?.id || targetUserId;

  petalDb.runTransaction(() => {
    if (profileDoc) {
      const pData = { ...profileDoc.data, uid: targetUserId };
      db.prepare(
        'INSERT OR IGNORE INTO profiles (user_id, data_json, updated_at) VALUES (?, ?, ?)'
      ).run(targetUserId, JSON.stringify(pData), now);
      stats.personalImported = true;
    }

    const insTask = db.prepare(
      'INSERT OR IGNORE INTO planner_tasks (id, user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const t of taskDocs) {
      insTask.run(t.id, targetUserId, JSON.stringify({ ...t.data, id: t.id, uid: targetUserId }), now, now);
      stats.tasks += 1;
    }

    const insRoutine = db.prepare(
      'INSERT OR IGNORE INTO routines (id, user_id, sort_order, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const r of routineDocs) {
      const sortOrder = typeof r.data.sortOrder === 'number' ? r.data.sortOrder : 0;
      insRoutine.run(
        r.id,
        targetUserId,
        sortOrder,
        JSON.stringify({ ...r.data, id: r.id, uid: targetUserId }),
        now,
        now
      );
      stats.routines += 1;
    }

    const insLog = db.prepare(
      'INSERT OR IGNORE INTO daily_logs (user_id, date_key, data_json, updated_at) VALUES (?, ?, ?, ?)'
    );
    for (const l of dailyLogDocs) {
      const dateKey = typeof l.data.dateKey === 'string' ? l.data.dateKey : l.id;
      insLog.run(targetUserId, dateKey, JSON.stringify({ ...l.data, uid: targetUserId, dateKey }), now);
    }

    const insBrief = db.prepare(
      'INSERT OR IGNORE INTO morning_briefs (user_id, date_key, data_json, updated_at) VALUES (?, ?, ?, ?)'
    );
    for (const b of briefDocs) {
      const dateKey = typeof b.data.dateKey === 'string' ? b.data.dateKey : b.id;
      insBrief.run(
        targetUserId,
        dateKey,
        JSON.stringify({ ...b.data, uid: targetUserId, dateKey }),
        now
      );
    }

    const insRem = db.prepare(
      'INSERT OR IGNORE INTO reminders (id, user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const r of reminderDocs) {
      insRem.run(r.id, targetUserId, JSON.stringify({ ...r.data, id: r.id, uid: targetUserId }), now, now);
    }

    const insNote = db.prepare(
      'INSERT OR IGNORE INTO brain_notes (id, user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const n of noteDocs) {
      insNote.run(n.id, targetUserId, JSON.stringify({ ...n.data, id: n.id, uid: targetUserId }), now, now);
    }

    if (focusDoc) {
      db.prepare(
        'INSERT OR IGNORE INTO focus_timers (user_id, data_json, updated_at) VALUES (?, ?, ?)'
      ).run(targetUserId, JSON.stringify({ ...focusDoc.data, uid: targetUserId }), now);
    }

    if (gardenDoc) {
      db.prepare(
        'INSERT OR IGNORE INTO gardens (user_id, data_json, updated_at) VALUES (?, ?, ?)'
      ).run(targetUserId, JSON.stringify({ ...gardenDoc.data, uid: targetUserId }), now);
      stats.personalImported = true;
    }

    const insHistory = db.prepare(
      'INSERT OR IGNORE INTO reward_history (id, user_id, date_key, data_json, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const h of rewardDocs) {
      const dk = typeof h.data.dateKey === 'string' ? h.data.dateKey : now.slice(0, 10);
      insHistory.run(
        h.id,
        targetUserId,
        dk,
        JSON.stringify({ ...h.data, id: h.id, uid: targetUserId }),
        now
      );
    }

    const insClient = db.prepare(
      'INSERT OR IGNORE INTO clients (id, owner_user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const c of fsClients) {
      insClient.run(
        c.id,
        resolvedOwnerUserId,
        JSON.stringify({ ...c.data, id: c.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
      stats.clients += 1;
    }

    const insWs = db.prepare(
      'INSERT OR IGNORE INTO client_workspaces (id, owner_user_id, client_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const ws of fsWorkspaces) {
      const clientId = typeof ws.data.clientId === 'string' ? ws.data.clientId : ws.id;
      insWs.run(
        ws.id,
        resolvedOwnerUserId,
        clientId,
        JSON.stringify({ ...ws.data, id: ws.id, clientId, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
      if (!isOwner) {
        // Also ensure client row exists if client migrated first
        insClient.run(
          clientId,
          resolvedOwnerUserId,
          JSON.stringify({
            id: clientId,
            ownerUid: resolvedOwnerUserId,
            name: typeof ws.data.name === 'string' ? ws.data.name : 'Client Workspace',
            company: '',
            contactName: '',
            contactEmail: emailLower,
            notes: '',
            status: 'active',
            assignedEmails: ws.data.assignedEmails ?? [emailLower],
            onboardingIntro: ws.data.onboardingIntro ?? '',
            onboardingActive: ws.data.onboardingActive ?? true,
            contentHubUrl: ws.data.contentHubUrl ?? '',
            billingEnabled: ws.data.billingEnabled ?? true,
            paymentLink: ws.data.paymentLink ?? '',
          }),
          now,
          now
        );
      }
    }

    const insProj = db.prepare(
      'INSERT OR IGNORE INTO projects (id, owner_user_id, client_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const p of fsProjects) {
      const clientId = typeof p.data.clientId === 'string' ? p.data.clientId : '';
      insProj.run(
        p.id,
        resolvedOwnerUserId,
        clientId,
        JSON.stringify({ ...p.data, id: p.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
      stats.projects += 1;
    }

    const insPTask = db.prepare(
      'INSERT OR IGNORE INTO project_tasks (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const pt of fsProjectTasks) {
      insPTask.run(
        pt.id,
        resolvedOwnerUserId,
        typeof pt.data.clientId === 'string' ? pt.data.clientId : '',
        typeof pt.data.projectId === 'string' ? pt.data.projectId : '',
        JSON.stringify({ ...pt.data, id: pt.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
    }

    const insDel = db.prepare(
      'INSERT OR IGNORE INTO project_deliverables (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const d of fsDeliverables) {
      insDel.run(
        d.id,
        resolvedOwnerUserId,
        typeof d.data.clientId === 'string' ? d.data.clientId : '',
        typeof d.data.projectId === 'string' ? d.data.projectId : '',
        JSON.stringify({ ...d.data, id: d.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
    }

    const insUpd = db.prepare(
      'INSERT OR IGNORE INTO project_updates (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const u of fsUpdates) {
      insUpd.run(
        u.id,
        resolvedOwnerUserId,
        typeof u.data.clientId === 'string' ? u.data.clientId : '',
        typeof u.data.projectId === 'string' ? u.data.projectId : '',
        JSON.stringify({ ...u.data, id: u.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
    }

    const insMeet = db.prepare(
      'INSERT OR IGNORE INTO project_meetings (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const m of fsMeetings) {
      insMeet.run(
        m.id,
        resolvedOwnerUserId,
        typeof m.data.clientId === 'string' ? m.data.clientId : '',
        typeof m.data.projectId === 'string' ? m.data.projectId : '',
        JSON.stringify({ ...m.data, id: m.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
    }

    const insRep = db.prepare(
      'INSERT OR IGNORE INTO project_reports (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const r of fsReports) {
      insRep.run(
        r.id,
        resolvedOwnerUserId,
        typeof r.data.clientId === 'string' ? r.data.clientId : '',
        typeof r.data.projectId === 'string' ? r.data.projectId : '',
        JSON.stringify({ ...r.data, id: r.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
    }

    const insOb = db.prepare(
      'INSERT OR IGNORE INTO onboarding_docs (id, owner_user_id, client_id, sort_order, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const ob of fsOnboardingDocs) {
      const sortOrder = typeof ob.data.sortOrder === 'number' ? ob.data.sortOrder : 0;
      insOb.run(
        ob.id,
        resolvedOwnerUserId,
        typeof ob.data.clientId === 'string' ? ob.data.clientId : '',
        sortOrder,
        JSON.stringify({ ...ob.data, id: ob.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
      stats.onboardingDocs += 1;
    }

    const insInv = db.prepare(
      'INSERT OR IGNORE INTO client_invoices (id, owner_user_id, client_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const inv of fsInvoices) {
      insInv.run(
        inv.id,
        resolvedOwnerUserId,
        typeof inv.data.clientId === 'string' ? inv.data.clientId : '',
        JSON.stringify({ ...inv.data, id: inv.id, ownerUid: resolvedOwnerUserId }),
        now,
        now
      );
      stats.invoices += 1;
    }
  });

  return stats;
}
